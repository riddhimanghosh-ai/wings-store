import { generateObject, transcribe } from "ai";
import { z } from "zod";
import { groq } from "@ai-sdk/groq";
import { startObservation } from "@langfuse/tracing";
import { vertex } from "./vertex";
import { buildSttKeytermPrompt, type loadCatalog } from "./catalog";

/** Every transcription model failed or is over its limit. */
export class SttUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Voice transcription is temporarily busy. Please try again in a few minutes.", { cause });
    this.name = "SttUnavailableError";
  }
}

/**
 * Tried in order, then Whisper: the next one runs when a model errors, is over
 * its limit, or takes too long. The second Gemini has its own quota, and
 * Whisper is on a different provider, so it still works when Google does not.
 *
 * Measured on 13 real voice notes (29 items), scored on quantity and product
 * name: Whisper got 23 and 13 right; 3.5 at "low" got all of them in about 2s.
 * 3.6 at "medium" is close behind but takes about 4s. A reply can occasionally
 * run on without stopping, hence the output cap and timeouts.
 */
const GEMINI_STT_MODELS = [
  { id: "gemini-3.5-flash", thinkingLevel: "low", timeoutMs: 12_000 },
  { id: "gemini-3.6-flash", thinkingLevel: "medium", timeoutMs: 25_000 },
] as const;
const MAX_TRANSCRIPT_TOKENS = 3_000;
const WHISPER_MODEL_ID = "whisper-large-v3";
const WHISPER_TIMEOUT_MS = 30_000;

type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
export type Transcript = { text: string; model: string; tokens: number };

/**
 * Browsers report types like "audio/webm;codecs=opus" or nothing at all, and
 * Gemini rejects a type it doesn't recognise, so go by the bytes.
 */
function audioMediaType(audio: Buffer) {
  const ascii = (start: number, end: number) => audio.toString("latin1", start, end);
  if (audio.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "audio/webm";
  if (ascii(0, 4) === "RIFF") return "audio/wav";
  if (ascii(4, 8) === "ftyp") return "audio/mp4";
  if (ascii(0, 4) === "OggS") return "audio/ogg";
  if (ascii(0, 4) === "fLaC") return "audio/flac";
  if (ascii(0, 3) === "ID3" || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  return "audio/webm";
}

/**
 * Brand names, plus nicknames that share no word with the product they stand for
 * ("full o milk" for Choco Drink), since those can't be guessed from the brand.
 *
 * Not the product names: given the full list, Gemini fills unclear audio with
 * products nobody said. Matching to a product is the extraction step's job.
 */
function spellingHints(catalog: Catalog) {
  const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const brands = catalog.map((p) => p.brand);
  const known = new Set(catalog.flatMap((p) => words(`${p.brand} ${p.name}`)));
  const nicknames = catalog.flatMap((p) =>
    p.aliases.filter((a) => words(a).length > 1 && !words(a).some((w) => known.has(w)))
  );
  return [...new Set([...brands, ...nicknames])].join(", ");
}

function buildGeminiSttPrompt(catalog: Catalog) {
  return `Transcribe this voice note word for word, from the first word to the last. It comes from a shop in Indonesia. People mix Bahasa Indonesia and English freely, even inside one phrase, and more than one person may be talking.

First decide whether anyone is actually speaking. If the recording is silent or only noise, set hasSpeech to false and leave the transcript empty.

Write down everything that is said, by every speaker, including questions, repeats and filler. Do not summarise or leave out anything. Put a comma wherever one item ends and the next begins.

Numbers matter most. Write each number as the word that was spoken, in the language it was spoken in: "sepuluh", "ten", "tujuh puluh". Never convert it to digits. English numbers are often followed by an Indonesian unit: "ten dus" is ten, not "tiga dus". Write a number every time it is said, even if it repeats the one before.

Brand names you may hear, for spelling only: ${spellingHints(catalog)}. Use one only when the word really sounds like it.

If a word is not one you know, write what you hear. Use the Latin alphabet only. Do not translate.`;
}

async function geminiStt(
  { id, thinkingLevel, timeoutMs }: (typeof GEMINI_STT_MODELS)[number],
  audio: Buffer,
  prompt: string
): Promise<Transcript> {
  const { object, usage } = await generateObject({
    model: vertex(id),
    // An object rather than plain text: 3.6 sometimes writes its reasoning into
    // a plain-text reply.
    schema: z.object({ hasSpeech: z.boolean(), transcript: z.string() }),
    temperature: 0,
    maxRetries: 0,
    maxOutputTokens: MAX_TRANSCRIPT_TOKENS,
    abortSignal: AbortSignal.timeout(timeoutMs),
    providerOptions: { vertex: { thinkingConfig: { thinkingLevel } } },
    messages: [
      {
        role: "user",
        content: [
          { type: "file", data: audio, mediaType: audioMediaType(audio) },
          { type: "text", text: prompt },
        ],
      },
    ],
    // Inputs stay out of Langfuse: they would copy every recording there.
    telemetry: { functionId: "stt-gemini", recordInputs: false },
  });

  return { text: object.hasSpeech ? object.transcript.trim() : "", model: id, tokens: usage?.totalTokens ?? 0 };
}

async function whisperStt(audio: Buffer, keytermPrompt: string): Promise<Transcript> {
  // `transcribe()` takes no telemetry option in AI SDK v7, so this stage is
  // traced by hand. No token usage is recorded: Whisper bills by duration,
  // which the response does not return.
  const observation = startObservation(
    "stt-whisper",
    {
      model: WHISPER_MODEL_ID,
      input: { keytermPrompt },
      metadata: { provider: "groq", audioBytes: audio.byteLength },
    },
    { asType: "generation" }
  );

  try {
    const { text } = await transcribe({
      model: groq.transcription(WHISPER_MODEL_ID),
      audio,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(WHISPER_TIMEOUT_MS),
      providerOptions: {
        groq: {
          // Deliberately NO `language` hint: pinning it to "id" makes Whisper
          // translate English orders into Indonesian ("Deliver by Friday" ->
          // "Dilihat pada hari Jumat").
          prompt: keytermPrompt,
          temperature: 0,
        },
      },
    });
    observation.update({ output: text }).end();
    return { text, model: WHISPER_MODEL_ID, tokens: 0 };
  } catch (err) {
    observation.update({ level: "ERROR", statusMessage: String(err) }).end();
    throw err;
  }
}

export async function transcribeVoice(
  audio: Buffer,
  catalog: Catalog,
  knownUnits: string[]
): Promise<Transcript> {
  const prompt = buildGeminiSttPrompt(catalog);
  const attempts = [
    ...GEMINI_STT_MODELS.map((m) => ({ id: m.id as string, run: () => geminiStt(m, audio, prompt) })),
    { id: WHISPER_MODEL_ID, run: () => whisperStt(audio, buildSttKeytermPrompt(catalog, knownUnits)) },
  ];

  let lastError: unknown;
  for (const { id, run } of attempts) {
    try {
      return await run();
    } catch (err) {
      lastError = err;
      console.warn(`[stt] ${id} failed, trying the next model:`, err instanceof Error ? err.message : err);
    }
  }
  throw new SttUnavailableError(lastError);
}
