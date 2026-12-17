"use client";

import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { stageLabel, type Stage } from "@/lib/admin-data";

/* ---------- Icons: one 20px stroke set ---------- */

const PATHS = {
  overview: "M3 10.5 10 4l7 6.5M5 9v7.5h10V9",
  orders: "M5 3h10v14l-2.5-1.5L10 17l-2.5-1.5L5 17zM8 7h4M8 10.5h4",
  ai: "M3.5 10h2l2-5 4 10 2-5h3",
  customers: "M3 8.5 4.5 4h11L17 8.5M3 8.5h14M4.5 8.5V16h11V8.5M8 16v-4h4v4",
  products: "m10 3 6.5 3.5v7L10 17l-6.5-3.5v-7zM3.5 6.5 10 10l6.5-3.5M10 10v7",
  external: "M8 5H5v10h10v-3M11 4h5v5M16 4l-7 7",
  logout: "M8 4H4v12h4M12 7l3 3-3 3M15 10H8",
  voice: "M10 3a2 2 0 0 0-2 2v5a2 2 0 0 0 4 0V5a2 2 0 0 0-2-2zM5 9.5a5 5 0 0 0 10 0M10 14.5V17",
  photo: "M3 6.5h3L7.5 4.5h5L14 6.5h3v9H3zM10 13.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  manual: "M3 4h2l1.5 8.5h8L16 7H5.7M8 16h.01M13.5 16h.01",
  search: "M9 14A5 5 0 1 0 9 4a5 5 0 0 0 0 10zM12.7 12.7 16.5 16.5",
  close: "M5 5l10 10M15 5 5 15",
  check: "M4.5 10.5 8 14l7.5-8",
  alert: "M10 4 17 16H3zM10 8.5v3.5M10 14h.01",
  plus: "M10 4v12M4 10h12",
  arrow: "M4 10h12M11.5 5.5 16 10l-4.5 4.5",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

export const sourceIcon = (s: string): IconName => (s === "voice" || s === "photo" ? s : "manual");

/* ---------- Controls ---------- */

const BUTTONS = {
  primary: "bg-brand-navy text-white hover:bg-brand-navy-light",
  quiet: "border border-brand-border bg-brand-surface text-foreground hover:bg-background",
  danger: "text-bad hover:bg-bad-soft",
  dangerSolid: "bg-brand-red text-white hover:bg-brand-red-dark",
} as const;

export function Button({ kind = "quiet", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof BUTTONS }) {
  return (
    <button
      type="button"
      className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors disabled:cursor-default disabled:opacity-50 ${BUTTONS[kind]} ${className}`}
      {...rest}
    />
  );
}

export const inputClass =
  "h-9 w-full rounded-md border border-brand-border bg-brand-surface px-3 text-sm text-foreground placeholder:text-brand-muted";

export function Search({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative min-w-0 flex-1 basis-56 max-sm:basis-full">
      <Icon name="search" className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-muted" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} pl-8`} />
    </div>
  );
}

export function Select({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: [string, string][];
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} w-auto max-w-48 max-sm:min-w-0 max-sm:flex-1`}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: [T, string][];
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md border border-brand-border bg-brand-surface p-0.5">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`h-8 whitespace-nowrap rounded px-3 text-sm ${v === value ? "bg-brand-navy font-medium text-white" : "text-brand-muted hover:text-foreground"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Tabs that filter a list, each with its count. */
export function FilterTabs<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string; count: number; urgent?: boolean }[];
}) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar flex gap-1 overflow-x-auto border-b border-brand-border px-2">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" aria-pressed={active} onClick={() => onChange(o.value)}
            className={`-mb-px flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-sm -outline-offset-2 ${active ? "border-brand-red font-semibold" : "border-transparent text-brand-muted hover:text-foreground"}`}>
            {o.label}
            <span className={`rounded px-1.5 py-0.5 text-xs font-medium tabular-nums ${o.urgent && o.count ? "bg-warn-soft text-warn" : "bg-background text-brand-muted"}`}>{o.count}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Status ---------- */

const STAGE_TONE: Record<Stage, string> = {
  review: "bg-warn-soft text-warn",
  placed: "bg-background text-foreground",
  packed: "bg-brand-blue-soft text-brand-navy",
  out_for_delivery: "bg-brand-blue-soft text-brand-navy",
  delivered: "bg-ok-soft text-ok",
  cancelled: "bg-bad-soft text-bad",
};
export function StagePill({ stage }: { stage: Stage }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${STAGE_TONE[stage]}`}>
      {stage === "review" && <Icon name="alert" className="h-3.5 w-3.5" />}
      {stage === "delivered" && <Icon name="check" className="h-3.5 w-3.5" />}
      {stageLabel(stage)}
    </span>
  );
}

/* ---------- Page furniture ---------- */

export function PageHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {children && <p className="mt-1 text-sm text-brand-muted">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Section({ title, note, action, children, className = "" }: {
  title: string; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-lg border border-brand-border bg-brand-surface ${className}`}>
      <div className="flex items-start justify-between gap-4 px-5 pt-4">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {note && <p className="mt-0.5 text-sm text-brand-muted">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Metrics({ items }: { items: { label: string; value: string; note?: ReactNode; title?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 px-5 py-4 lg:grid-cols-4">
      {items.map((m) => (
        <div key={m.label} className="min-w-0">
          <dt className="text-sm text-brand-muted">{m.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight" title={m.title}>{m.value}</dd>
          {m.note && <dd className="mt-0.5 text-xs text-brand-muted">{m.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-brand-muted">{children}</div>}
    </div>
  );
}

/** Loading rows, or a retry when the data could not be fetched. */
export function Pending({ error, onRetry, what }: { error: boolean; onRetry: () => void; what: string }) {
  if (error)
    return (
      <div role="alert" className="rounded-lg border border-brand-border bg-brand-surface px-5 py-12 text-center">
        <p className="font-medium">Couldn&apos;t load {what}</p>
        <p className="mb-4 mt-1 text-sm text-brand-muted">Check your connection, then try again.</p>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    );
  return (
    <div role="status" className="rounded-lg border border-brand-border bg-brand-surface p-5">
      <span className="sr-only">Loading {what}</span>
      {[72, 90, 64, 84, 58].map((w) => (
        <div key={w} className="mb-4 h-4 rounded bg-background last:mb-0 motion-safe:animate-pulse" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

export function Notice({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-md bg-bad-soft px-4 py-2.5 text-sm text-bad">
      <span>{children}</span>
      <button type="button" aria-label="Dismiss" onClick={onClose}><Icon name="close" className="h-4 w-4" /></button>
    </div>
  );
}

/* ---------- Dialogs ---------- */

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);
  return {
    ref,
    onCancel: (e: React.SyntheticEvent) => {
      e.preventDefault();
      onClose();
    },
    onClick: (e: React.MouseEvent) => e.target === ref.current && onClose(),
  };
}

export function SidePanel({ title, subtitle, onClose, children, footer }: {
  title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const modal = useModal(onClose);
  return (
    <dialog {...modal} aria-labelledby="panel-title" className="panel fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-2xl bg-brand-surface text-foreground shadow-2xl">
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-brand-border px-5 py-4">
          <div className="min-w-0">
            <h2 id="panel-title" className="text-lg font-semibold">{title}</h2>
            {subtitle && <div className="mt-0.5 text-sm text-brand-muted">{subtitle}</div>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-md hover:bg-background">
            <Icon name="close" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="flex flex-wrap items-center gap-2 border-t border-brand-border px-5 py-3">{footer}</footer>}
      </div>
    </dialog>
  );
}

export type Confirm = { title: string; body: string; action: string; run: () => void };
export function ConfirmBox({ confirm, onClose }: { confirm: Confirm; onClose: () => void }) {
  const modal = useModal(onClose);
  return (
    <dialog {...modal} aria-labelledby="confirm-title" className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-lg bg-brand-surface text-foreground shadow-2xl">
      <div className="p-5">
        <h2 id="confirm-title" className="text-lg font-semibold">{confirm.title}</h2>
        <p className="mt-1.5 text-sm text-brand-muted">{confirm.body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button autoFocus onClick={onClose}>Keep</Button>
          <Button kind="dangerSolid" onClick={() => { onClose(); confirm.run(); }}>{confirm.action}</Button>
        </div>
      </div>
    </dialog>
  );
}
