"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarList, ValueColumns } from "@/components/admin/charts";
import { Icon, Metrics, PageHeader, Pending, Section, Segmented, sourceIcon } from "@/components/admin/ui";
import { formatIdr } from "@/lib/format";
import {
  bucketOrders, compactIdr, DAY, formatDay, hadProblem, isAiRead, isCancelled, median, needsReview, orderValue, percent, pricedAsSingle,
  plural, readMs, reviewReason, seconds, SOURCE_LABEL, STAGES, stageOf, storeOf, useOrders, type Order, type Period,
} from "@/lib/admin-data";

const PERIODS: [Period, string][] = [["30", "30 days"], ["90", "90 days"], ["365", "12 months"]];
const linkClass = "shrink-0 text-sm font-medium text-brand-blue hover:underline";

export default function OverviewPage() {
  const { data, error, reload } = useOrders();
  const [period, setPeriod] = useState<Period>("90");

  return (
    <>
      <PageHeader title="Overview" action={<Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />}>
        Orders coming in from the Wings store app, and what needs doing next.
      </PageHeader>
      {data ? <Dashboard orders={data} period={period} /> : <Pending error={error} onRetry={reload} what="orders" />}
    </>
  );
}

function Dashboard({ orders, period }: { orders: Order[]; period: Period }) {
  const [now] = useState(() => Date.now());
  const v = useMemo(() => {
    // Read "now" from the newest order too, so one that arrives while this page is open is counted.
    const end = Math.max(now, ...orders.map((o) => new Date(o.createdAt).getTime()));
    const buckets = bucketOrders(orders.filter((o) => !isCancelled(o)), period, end);
    const inPeriod = buckets.flatMap((b) => b.orders);
    const ai = inPeriod.filter(isAiRead);
    const items = ai.flatMap((o) => o.items);

    const products = new Map<string, { label: string; value: number; orders: Set<string> }>();
    for (const o of inPeriod)
      for (const i of o.items) {
        if (!i.productId) continue;
        const p = products.get(i.productId) ?? { label: i.productName ?? i.rawProductName, value: 0, orders: new Set() };
        p.value += (i.unitPriceIdr ?? 0) * (i.quantity ?? 0);
        p.orders.add(o.id);
        products.set(i.productId, p);
      }

    const value = inPeriod.reduce((s, o) => s + orderValue(o), 0);
    return {
      end, buckets, inPeriod, value,
      cartons: inPeriod.flatMap((o) => o.items).filter(pricedAsSingle).length,
      clean: ai.filter((o) => !hadProblem(o)).length,
      aiCount: ai.length,
      matched: items.filter((i) => i.productId).length,
      items: items.length,
      read: median(ai.map(readMs).filter((x): x is number => x != null)),
      products: [...products.entries()].sort((a, b) => b[1].value - a[1].value).slice(0, 6),
      review: orders.filter(needsReview),
      waiting: orders.filter((o) => stageOf(o) === "placed" && end - new Date(o.createdAt).getTime() > 2 * DAY),
    };
  }, [orders, period, now]);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Section title="Order value" note="Cancelled orders are left out">
          <Metrics items={[
            { label: "Total", value: compactIdr(v.value), title: formatIdr(v.value) },
            { label: "Orders", value: String(v.inPeriod.length) },
            { label: "Average order", value: v.inPeriod.length ? compactIdr(v.value / v.inPeriod.length) : "–" },
            { label: "Read cleanly", value: percent(v.clean, v.aiCount), note: `${v.clean} of ${plural(v.aiCount, "message")}` },
          ]} />
          {v.cartons > 0 && (
            <p className="mx-5 flex gap-2 rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
              <Icon name="alert" className="mt-0.5 h-4 w-4" />
              {plural(v.cartons, "item")} ordered by the carton or box {v.cartons === 1 ? "is" : "are"} priced as single pieces, so the real value is higher.
            </p>
          )}
          {v.inPeriod.length ? <ValueColumns buckets={v.buckets} /> : <p className="px-5 pb-10 pt-6 text-center text-sm text-brand-muted">No orders in this period. Try a longer one.</p>}
        </Section>

        <Section title="To do now" note="All open orders, whatever the period">
          <ul className="mt-3 divide-y divide-brand-border border-t border-brand-border">
            {v.review.slice(0, 4).map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders?open=${o.id}`} className="flex items-start gap-3 px-5 py-3 -outline-offset-2 hover:bg-background">
                  <Icon name={sourceIcon(o.sourceType)} className="mt-0.5 h-5 w-5 text-warn" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-medium">{storeOf(o)}</span>
                    <span className="block text-brand-muted">{reviewReason(o)}</span>
                  </span>
                  <span className="shrink-0 text-xs leading-5 text-brand-muted">{formatDay(o.createdAt)}</span>
                </Link>
              </li>
            ))}
            {v.waiting.length > 0 && (
              <li>
                <Link href="/admin/orders?stage=placed" className="flex items-center gap-3 px-5 py-3 text-sm -outline-offset-2 hover:bg-background">
                  <Icon name="products" className="h-5 w-5 text-brand-muted" />
                  <span className="flex-1"><span className="font-medium">{plural(v.waiting.length, "order")}</span> waiting more than 2 days to be packed</span>
                  <Icon name="arrow" className="h-4 w-4 text-brand-muted" />
                </Link>
              </li>
            )}
          </ul>
          {!v.review.length && !v.waiting.length && <p className="px-5 py-10 text-center text-sm text-brand-muted">You&apos;re all caught up.</p>}
          {v.review.length > 0 && (
            <div className="border-t border-brand-border px-5 py-3"><Link href="/admin/orders?stage=review" className={linkClass}>Review {plural(v.review.length, "order")}</Link></div>
          )}
        </Section>
      </div>

      <Section title="Where every order is">
        <ul className="grid grid-cols-2 gap-2 px-5 pb-5 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          {STAGES.map((s) => {
            const n = orders.filter((o) => stageOf(o) === s.value).length;
            return (
              <li key={s.value}>
                <Link href={`/admin/orders?stage=${s.value}`} className={`block rounded-md border px-3 py-2.5 hover:border-brand-blue ${s.value === "review" && n ? "border-transparent bg-warn-soft text-warn" : "border-brand-border"}`}>
                  <span className="block text-xl font-semibold">{n}</span>
                  <span className={`text-sm ${s.value === "review" && n ? "" : "text-brand-muted"}`}>{s.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      {v.inPeriod.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Section title="Best-selling products" note="By order value in this period">
            <BarList rows={v.products.map(([id, p]) => ({ key: id, label: p.label, value: p.value, text: compactIdr(p.value), note: plural(p.orders.size, "order") }))} />
          </Section>
          <div className="space-y-5">
            <Section title="How orders arrive">
              <BarList rows={["voice", "photo", "manual"].map((s) => {
                const n = v.inPeriod.filter((o) => o.sourceType === s).length;
                return { key: s, label: SOURCE_LABEL[s], value: n, text: String(n) };
              })} />
            </Section>
            <Section title="How the AI is doing" action={<Link href="/admin/transcripts" className={linkClass}>See details</Link>}>
              <dl className="space-y-2 px-5 pb-5 pt-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-brand-muted">Items matched to a product</dt><dd className="font-medium">{percent(v.matched, v.items)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-brand-muted">Typical time to read an order</dt><dd className="font-medium">{v.read == null ? "–" : seconds(v.read)}</dd></div>
              </dl>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
