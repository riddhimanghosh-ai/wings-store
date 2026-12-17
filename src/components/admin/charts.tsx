"use client";

import { useState } from "react";
import { compactIdr, plural, type Bucket } from "@/lib/admin-data";

/** Round up to 1, 2, 2.5 or 5 times a power of ten, so axis labels read cleanly. */
function niceStep(max: number, ticks: number) {
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
}

/** Order value over time. Each column is a button so it works by hover, touch and keyboard. */
export function ValueColumns({ buckets }: { buckets: Bucket[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...buckets.map((b) => b.value));
  const step = niceStep(Math.max(max, 1000), 3);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const every = Math.ceil(buckets.length / 7);
  const b = active == null ? null : buckets[active];

  return (
    <div className="px-5 pb-4 pt-5">
      <div className="relative ml-14 h-48">
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-brand-border" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="absolute -left-14 -top-2 w-12 text-right text-xs tabular-nums text-brand-muted">{t ? compactIdr(t) : "0"}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {buckets.map((x, i) => (
            <button
              key={x.key}
              type="button"
              aria-label={`${x.title}: ${compactIdr(x.value)}, ${plural(x.orders.length, "order")}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(i)}
              className={`flex h-full min-w-0 flex-1 cursor-default items-end justify-center px-px ${active === i ? "bg-brand-navy/5" : ""}`}
            >
              <span className={`w-full max-w-6 rounded-t ${active === i ? "bg-brand-navy" : "bg-brand-blue"}`} style={{ height: `${(x.value / top) * 100}%`, minHeight: x.orders.length ? 3 : 0 }} />
            </button>
          ))}
        </div>
        {b && active != null && (
          <div
            className="pointer-events-none absolute -top-3 z-10 whitespace-nowrap rounded-md bg-brand-navy px-3 py-2 text-xs text-white shadow-lg"
            style={active < buckets.length / 2 ? { left: `calc(${((active + 1) / buckets.length) * 100}% + 4px)` } : { right: `calc(${(1 - active / buckets.length) * 100}% + 4px)` }}
          >
            <div className="text-sm font-semibold">{compactIdr(b.value)}</div>
            <div>{plural(b.orders.length, "order")}</div>
            <div className="text-white/75">{b.title}</div>
          </div>
        )}
      </div>
      <div className="ml-14 mt-2 flex" aria-hidden>
        {buckets.map((x, i) => (
          <span key={x.key} className="relative h-4 min-w-0 flex-1">
            {(buckets.length - 1 - i) % every === 0 && (
              <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-xs text-brand-muted ${((buckets.length - 1 - i) / every) % 2 ? "max-sm:hidden" : ""}`}>{x.label}</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Ranked bars: name above, value at the end. */
export function BarList({ rows }: { rows: { key: string; label: string; value: number; text: string; note?: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3 px-5 pb-5 pt-4">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate" title={r.label}>{r.label}</span>
            <span className="shrink-0 tabular-nums">
              {r.note && <span className="mr-2 text-xs text-brand-muted">{r.note}</span>}
              <span className="font-medium">{r.text}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-r bg-background">
            <div className="h-full rounded-r bg-brand-blue" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
