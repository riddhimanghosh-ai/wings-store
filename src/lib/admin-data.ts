"use client";

import { useCallback, useEffect, useState } from "react";

export type OrderItem = {
  id: string;
  productId: string | null;
  rawProductName: string;
  productName: string | null;
  productBrand: string | null;
  productUnit: string | null;
  quantity: number | null;
  unit: string;
  unitPriceIdr: number | null;
  appliedDiscountPercent: number | null;
};

export type Order = {
  id: string;
  sourceType: string;
  status: string;
  deliveryStatus: string;
  customerId: string | null;
  customerName: string | null;
  storeName: string | null;
  contactName: string | null;
  customerPhone: string | null;
  customerCity: string | null;
  mediaUrl: string | null;
  rawText: string;
  detectedLanguage: string | null;
  orderDate: string | null;
  notes: string | null;
  sourceModel: string | null;
  sourceConfidence: number | null;
  sourceMs: number | null;
  extractionModel: string | null;
  extractionTokens: number | null;
  extractionMs: number | null;
  createdAt: string;
  items: OrderItem[];
};

export type Customer = {
  id: string;
  storeName: string;
  contactName: string;
  phone: string | null;
  city: string | null;
  address: string | null;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  unit: string;
  priceIdr: number;
  discountMinQty: number | null;
  discountPercent: number | null;
  aliases: string[];
};

/** Fetch JSON from an admin API. An expired session goes back to sign-in. */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    window.location.assign(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`);
    throw new Error("Your session has ended. Please sign in again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Please try again.");
  return body as T;
}

export function sendJson<T>(url: string, method: string, body?: unknown) {
  return api<T>(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function useList<T>(url: string, key: string, pollMs = 0) {
  const [data, setData] = useState<T[] | null>(null);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    try {
      const body = await api<Record<string, T[]>>(url);
      setData(body[key]);
      setError(false);
    } catch {
      setError(true);
    }
  }, [url, key]);

  useEffect(() => {
    const first = setTimeout(reload, 0);
    const timer = pollMs
      ? setInterval(() => document.visibilityState === "visible" && reload(), pollMs)
      : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [reload, pollMs]);

  return { data, error, reload };
}

/** Orders refresh by themselves, so one placed in the store app shows up here. */
export const useOrders = () => useList<Order>("/api/orders", "orders", 30_000);
export const useCustomers = () => useList<Customer>("/api/customers", "customers");
export const useProducts = () => useList<Product>("/api/admin/products", "products");

/* ---------- What an order means ---------- */

export const orderValue = (o: Order) =>
  o.items.reduce((sum, i) => sum + (i.unitPriceIdr ?? 0) * (i.quantity ?? 0), 0);

/**
 * Ordered by the carton or box, but the catalogue price is for a single piece,
 * so the amount saved by the store app is too low.
 */
const CARTON = /^(dus|box|boxes|karton|carton|cartons)$/i;
export const pricedAsSingle = (i: OrderItem) =>
  i.unitPriceIdr != null && !!i.productUnit && CARTON.test(i.unit) && !CARTON.test(i.productUnit);

export const storeOf = (o: Order) => o.storeName ?? o.customerName ?? "No store attached";
export const isCancelled = (o: Order) => o.deliveryStatus === "cancelled";
export const needsReview = (o: Order) => o.status === "needs_review" && !isCancelled(o);
export const isAiRead = (o: Order) => o.sourceType !== "manual";
export const canCancel = (o: Order) => ["placed", "packed"].includes(o.deliveryStatus);

/** One place an order can be, combining review state and delivery state. */
export const STAGES = [
  { value: "review", label: "Needs review" },
  { value: "placed", label: "To pack" },
  { value: "packed", label: "Packed" },
  { value: "out_for_delivery", label: "On the way" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
] as const;
export type Stage = (typeof STAGES)[number]["value"];

export const stageOf = (o: Order): Stage => (needsReview(o) ? "review" : (o.deliveryStatus as Stage));
export const stageLabel = (s: Stage) => STAGES.find((x) => x.value === s)?.label ?? s;

/** Why a person has to look at this order, in plain words. */
export function reviewReason(o: Order): string {
  const unmatched = o.items.filter((i) => !i.productId);
  const noQty = o.items.filter((i) => i.quantity == null);
  if (o.items.length === 0) return "No products found in the message";
  const parts: string[] = [];
  if (unmatched.length) parts.push(`"${unmatched[0].rawProductName}" isn't in the catalogue`);
  if (noQty.length) parts.push(`quantity of ${noQty[0].productName ?? noQty[0].rawProductName} is unclear`);
  if (!parts.length) return o.notes ? "The AI left a note about this one" : "Flagged for a check";
  const more = unmatched.length + noQty.length - parts.length;
  return parts.join(", ") + (more > 0 ? `, and ${more} more` : "");
}

/** The AI missed something in this message, or wasn't sure and asked for a check. */
export const hadProblem = (o: Order) =>
  o.status === "needs_review" || !o.items.length || o.items.some((i) => !i.productId || i.quantity == null);

export function itemSummary(o: Order): string {
  if (!o.items.length) return "No products";
  const [first, ...rest] = o.items;
  return `${first.quantity ?? "?"} × ${first.productName ?? first.rawProductName}${rest.length ? ` + ${rest.length} more` : ""}`;
}

export const SOURCE_LABEL: Record<string, string> = { voice: "Voice note", photo: "Photo", manual: "Typed in app" };
export const LANGUAGE_LABEL: Record<string, string> = { id: "Indonesian", en: "English", mixed: "Mixed" };

/* ---------- Dates, always shown in Jakarta time (WIB) ---------- */

const TZ = "Asia/Jakarta";
const WIB_MS = 7 * 3600_000;
export const DAY = 86_400_000;

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o });
const shortDay = fmt({ day: "numeric", month: "short" });
const dayTime = fmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const full = fmt({ day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const monthOnly = fmt({ month: "short" });
export const formatDay = (d: string | number) => shortDay.format(new Date(d));
export const formatDayTime = (d: string | number) => dayTime.format(new Date(d));
export const formatFull = (d: string | number) => `${full.format(new Date(d))} WIB`;

/** Days since the epoch in Jakarta. */
const wibDay = (t: number) => Math.floor((t + WIB_MS) / DAY);
const wibStart = (day: number) => day * DAY - WIB_MS;

export type Bucket = { key: string; label: string; title: string; orders: Order[]; value: number };
export type Period = "30" | "90" | "365";

/** Orders grouped by day, week (from Monday) or month, with empty buckets kept. */
export function bucketOrders(orders: Order[], period: Period, now: number): Bucket[] {
  const today = wibDay(now);
  const buckets: (Bucket & { from: number; to: number })[] = [];
  const add = (from: number, to: number, label: string, title: string) =>
    buckets.push({ key: String(from), from, to, label, title, orders: [], value: 0 });

  if (period === "30") {
    for (let d = today - 29; d <= today; d++)
      add(wibStart(d), wibStart(d + 1), formatDay(wibStart(d)), formatDay(wibStart(d)));
  } else if (period === "90") {
    const thisMonday = Math.floor((today + 3) / 7) * 7 - 3;
    for (let d = thisMonday - 12 * 7; d <= thisMonday; d += 7)
      add(wibStart(d), wibStart(d + 7), formatDay(wibStart(d)), `${formatDay(wibStart(d))} to ${formatDay(wibStart(d + 6))}`);
  } else {
    const n = new Date(now + WIB_MS);
    for (let i = 11; i >= 0; i--) {
      const from = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - i, 1) - WIB_MS;
      const to = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - i + 1, 1) - WIB_MS;
      const year = new Date(from + WIB_MS).getUTCFullYear();
      add(from, to, monthOnly.format(new Date(from)), `${monthOnly.format(new Date(from))} ${year}`);
    }
  }
  for (const o of orders) {
    const t = new Date(o.createdAt).getTime();
    const b = buckets.find((x) => t >= x.from && t < x.to);
    if (b) {
      b.orders.push(o);
      b.value += orderValue(o);
    }
  }
  return buckets;
}

/* ---------- Numbers ---------- */

export function compactIdr(n: number) {
  if (n >= 1e9) return `Rp ${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `Rp ${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `Rp ${Math.round(n / 1e3)}K`;
  return `Rp ${Math.round(n)}`;
}
export const seconds = (ms: number) => (ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`);
export const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function median(values: number[]) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Time from receiving the message to having an order, when both stages were logged. */
export const readMs = (o: Order) =>
  o.sourceMs != null && o.extractionMs != null ? o.sourceMs + o.extractionMs : null;
