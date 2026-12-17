"use client";

import { useMemo, useState } from "react";
import { BarList } from "@/components/admin/charts";
import { OrderPanel } from "@/components/admin/OrderPanel";
import { Button, Empty, FilterTabs, Icon, inputClass, Metrics, PageHeader, Pending, Search, Section, sourceIcon, StagePill } from "@/components/admin/ui";
import {
  formatDayTime, hadProblem, isAiRead, LANGUAGE_LABEL, median, percent, plural, readMs, seconds, sendJson, stageOf, storeOf, useOrders, useProducts, type Order, type Product,
} from "@/lib/admin-data";

export default function AiQualityPage() {
  const { data, error, reload } = useOrders();
  const catalogue = useProducts();
  const [tab, setTab] = useState<"all" | "problem" | "voice" | "photo">("all");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const v = useMemo(() => {
    const ai = (data ?? []).filter(isAiRead);
    const items = ai.flatMap((o) => o.items.map((i) => ({ ...i, order: o })));
    const unmatched = new Map<string, { phrase: string; count: number; order: Order }>();
    for (const i of items.filter((x) => !x.productId)) {
      const key = i.rawProductName.trim().toLowerCase();
      const row = unmatched.get(key);
      if (row) row.count++;
      else unmatched.set(key, { phrase: i.rawProductName.trim(), count: 1, order: i.order });
    }
    const langs = new Map<string, number>();
    for (const o of ai) if (o.detectedLanguage) langs.set(o.detectedLanguage, (langs.get(o.detectedLanguage) ?? 0) + 1);
    const times = ai.map(readMs).filter((x): x is number => x != null);
    return {
      ai, items, unmatched: [...unmatched.values()].sort((a, b) => b.count - a.count),
      matched: items.filter((i) => i.productId).length,
      clean: ai.filter((o) => !hadProblem(o)).length,
      time: median(times), slow: times.length ? Math.max(...times) : null,
      tokens: median(ai.map((o) => o.extractionTokens).filter((x): x is number => x != null)),
      langs: [...langs.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [data]);

  const head = <PageHeader title="AI quality">How well voice notes and photos are turned into orders.</PageHeader>;
  if (!data) return <>{head}<Pending error={error} onRetry={reload} what="messages" /></>;
  if (!v.ai.length) return <>{head}<Section title="Messages"><Empty title="Nothing to measure yet">Voice and photo orders from the store app will show up here.</Empty></Section></>;

  const term = search.trim().toLowerCase();
  const found = v.ai.filter((o) => !term || `${o.rawText} ${storeOf(o)} ${o.items.map((i) => `${i.productName} ${i.rawProductName}`).join(" ")}`.toLowerCase().includes(term));
  const inTab = (t: typeof tab) => found.filter((o) => (t === "all" ? true : t === "problem" ? hadProblem(o) : o.sourceType === t));
  const shown = inTab(tab);
  const open = data.find((o) => o.id === openId);
  // A phrase already taught stays in old orders, so drop it from the list once the catalogue knows it.
  const known = new Set((catalogue.data ?? []).flatMap((p) => [p.name, ...p.aliases].map((a) => a.toLowerCase())));
  const toTeach = v.unmatched.filter((u) => !known.has(u.phrase.toLowerCase()));

  return (
    <>
      {head}
      <div className="space-y-5">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Section title={`Across ${plural(v.ai.length, "message")}`}>
            <Metrics items={[
              { label: "Items matched", value: percent(v.matched, v.items.length), note: `${v.matched} of ${v.items.length} to a product` },
              { label: "Read cleanly", value: percent(v.clean, v.ai.length), note: `${v.clean} of ${v.ai.length} messages` },
              { label: "Typical time to read", value: v.time == null ? "–" : seconds(v.time), note: v.slow == null ? undefined : `Slowest took ${seconds(v.slow)}` },
              { label: "Typical tokens", value: v.tokens == null ? "–" : Math.round(v.tokens).toLocaleString("en-US"), note: "Per message" },
            ]} />
            <p className="border-t border-brand-border px-5 py-3 text-sm text-brand-muted">
              &ldquo;Matched&rdquo; means the AI found a product, not that a person checked it was the right one.
            </p>
          </Section>
          <Section title="Languages heard">
            <BarList rows={v.langs.map(([l, n]) => ({ key: l, label: LANGUAGE_LABEL[l] ?? l, value: n, text: String(n) }))} />
          </Section>
        </div>

        <Section title="Words to teach the AI" note="Customers said these, but they don't match a product. Pick the product they meant and the AI will know it next time.">
          {toTeach.length ? (
            <ul className="mt-4 divide-y divide-brand-border border-t border-brand-border">
              {toTeach.map((u) => (
                <TeachRow key={u.phrase} phrase={u.phrase} count={u.count} products={catalogue.data} onSeen={() => setOpenId(u.order.id)} onSaved={catalogue.reload} />
              ))}
            </ul>
          ) : <p className="px-5 pb-6 pt-4 text-sm text-brand-muted">Nothing to teach. Every word has a product.</p>}
        </Section>

        <section className="rounded-lg border border-brand-border bg-brand-surface">
          <h2 className="px-5 pb-1 pt-4 text-base font-semibold">Messages</h2>
          <FilterTabs label="Message type" value={tab} onChange={setTab} options={[
            { value: "all", label: "All", count: inTab("all").length },
            { value: "problem", label: "Needed a check", count: inTab("problem").length, urgent: true },
            { value: "voice", label: "Voice notes", count: inTab("voice").length },
            { value: "photo", label: "Photos", count: inTab("photo").length },
          ]} />
          <div className="flex border-b border-brand-border px-4 py-3"><Search label="Search messages" value={search} onChange={setSearch} /></div>
          {shown.length === 0 && <Empty title="No messages match"><Button className="mt-3" onClick={() => { setSearch(""); setTab("all"); }}>Clear filters</Button></Empty>}
          <ul className="divide-y divide-brand-border">
            {shown.map((o) => {
              const ms = readMs(o);
              const matched = o.items.filter((i) => i.productId).length;
              return (
                <li key={o.id}>
                  <button type="button" onClick={() => setOpenId(o.id)} className="flex w-full items-start gap-3 px-5 py-3.5 text-left -outline-offset-2 hover:bg-background">
                    <Icon name={sourceIcon(o.sourceType)} className="mt-0.5 h-5 w-5 text-brand-muted" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span dir="auto" className="line-clamp-2 font-medium">{o.rawText.trim() || "No text was read"}</span>
                      <span className="mt-1 block text-brand-muted">
                        {[storeOf(o), formatDayTime(o.createdAt), `${matched} of ${plural(o.items.length, "item")} matched`, ms != null && `read in ${seconds(ms)}`].filter(Boolean).join(", ")}
                      </span>
                    </span>
                    <span className="max-sm:hidden"><StagePill stage={stageOf(o)} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      {open && <OrderPanel key={open.id} order={open} onClose={() => setOpenId(null)} onChanged={reload} />}
    </>
  );
}

function TeachRow({ phrase, count, products, onSeen, onSaved }: {
  phrase: string; count: number; products: Product[] | null; onSeen: () => void; onSaved: () => Promise<void>;
}) {
  const [productId, setProductId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const p = products?.find((x) => x.id === productId);
    if (!p) return;
    setBusy(true);
    setError(null);
    try {
      const { sku, name, brand, category, unit, priceIdr, discountMinQty, discountPercent, aliases } = p;
      await sendJson(`/api/admin/products/${p.id}`, "PATCH", {
        sku, name, brand, category, unit, priceIdr, discountMinQty, discountPercent, aliases: [...aliases, phrase.toLowerCase()],
      });
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Please try again.");
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm">
      <span className="min-w-40 flex-1">
        <span dir="auto" className="font-medium">&ldquo;{phrase}&rdquo;</span>
        <button type="button" onClick={onSeen} className="ml-2 text-brand-blue hover:underline">{count > 1 ? `heard ${count} times` : "see message"}</button>
        {error && <span role="alert" className="block text-bad">{error}</span>}
      </span>
      <select aria-label={`Product meant by ${phrase}`} value={productId} onChange={(e) => setProductId(e.target.value)} disabled={!products || busy} className={`${inputClass} w-auto min-w-0 max-w-64 flex-1`}>
        <option value="">Choose a product</option>
        {products?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <Button disabled={!productId || busy} onClick={save}>{busy ? "Saving…" : "Teach"}</Button>
    </li>
  );
}
