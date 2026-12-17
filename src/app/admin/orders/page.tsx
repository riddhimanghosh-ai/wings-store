"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { NEXT_LABEL, nextStep, OrderPanel } from "@/components/admin/OrderPanel";
import { Button, ConfirmBox, Empty, FilterTabs, Icon, Notice, PageHeader, Pending, Search, Select, sourceIcon, StagePill, type Confirm } from "@/components/admin/ui";
import { formatIdr } from "@/lib/format";
import {
  formatDayTime, isCancelled, itemSummary, orderValue, plural, sendJson, SOURCE_LABEL, STAGES, stageOf, storeOf, useOrders, type Order, type Stage,
} from "@/lib/admin-data";

type Tab = Stage | "all";
const isStage = (s: string | null): s is Stage => STAGES.some((x) => x.value === s);

function Orders() {
  const params = useSearchParams();
  const { data: orders, error, reload } = useOrders();
  const stageParam = params.get("stage");
  const [tab, setTab] = useState<Tab>(isStage(stageParam) ? stageParam : "all");
  const [source, setSource] = useState("all");
  const [customer, setCustomer] = useState(params.get("customer") ?? "all");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const stores = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of orders ?? []) if (o.customerId) map.set(o.customerId, storeOf(o));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [orders]);

  // Everything except the tab, so the tab counts match what each tab will show.
  const matching = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (orders ?? []).filter((o) => {
      if (source !== "all" && o.sourceType !== source) return false;
      if (customer === "unassigned" ? o.customerId : customer !== "all" && o.customerId !== customer) return false;
      if (!term) return true;
      return [o.storeName, o.contactName, o.customerName, o.customerPhone, o.rawText, ...o.items.flatMap((i) => [i.productName, i.rawProductName, i.productBrand])]
        .filter(Boolean).join(" ").toLowerCase().includes(term);
    });
  }, [orders, source, customer, search]);
  const shown = tab === "all" ? matching : matching.filter((o) => stageOf(o) === tab);

  if (!orders) return <><PageHeader title="Orders" /><Pending error={error} onRetry={reload} what="orders" /></>;

  const open = orders.find((o) => o.id === openId);
  const picked = shown.filter((o) => selected.has(o.id));
  const value = shown.filter((o) => !isCancelled(o)).reduce((s, o) => s + orderValue(o), 0);
  const pickedStages = new Set(picked.map(stageOf));
  const bulkNext = pickedStages.size === 1 ? { review: "approve", placed: "packed", packed: "out_for_delivery", out_for_delivery: "delivered", delivered: null, cancelled: null }[[...pickedStages][0]] : null;
  const filtered = tab !== "all" || source !== "all" || customer !== "all" || search !== "";

  function reset() {
    setTab("all"); setSource("all"); setCustomer("all"); setSearch("");
  }
  function toggle(ids: string[], on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) if (on) next.add(id); else next.delete(id);
      return next;
    });
  }
  async function act(run: () => Promise<unknown>) {
    setBusy(true);
    setProblem(null);
    try {
      await run();
      setSelected(new Set());
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
    await reload();
    setBusy(false);
  }
  const advance = (list: Order[]) => act(() => Promise.all(list.map((o) => nextStep(o)?.run())));

  return (
    <>
      <PageHeader title="Orders">{plural(shown.length, "order")} worth {formatIdr(value)}</PageHeader>
      {problem && <Notice onClose={() => setProblem(null)}>{problem}</Notice>}

      <div className="rounded-lg border border-brand-border bg-brand-surface">
        <FilterTabs<Tab> label="Order stage" value={tab} onChange={setTab} options={[
          { value: "all", label: "All", count: matching.length },
          ...STAGES.map((s) => ({ ...s, count: matching.filter((o) => stageOf(o) === s.value).length, urgent: s.value === "review" })),
        ]} />

        <div className="flex flex-wrap items-center gap-2 border-b border-brand-border px-4 py-3">
          {picked.length ? (
            <>
              <span className="mr-2 text-sm font-medium">{picked.length} selected</span>
              {bulkNext && <Button kind="primary" disabled={busy} onClick={() => advance(picked)}>{busy ? "Saving…" : bulkNext === "approve" ? "Approve" : NEXT_LABEL[bulkNext]}</Button>}
              <Button disabled={busy} onClick={() => setSelected(new Set())}>Clear</Button>
              <Button kind="danger" disabled={busy} className="ml-auto" onClick={() => setConfirm({
                title: `Delete ${plural(picked.length, "order")}?`, body: "They will be removed for good, including what the customers sent. This can't be undone.", action: `Delete ${plural(picked.length, "order")}`,
                run: () => act(() => sendJson("/api/admin/orders", "DELETE", { ids: picked.map((o) => o.id) })),
              })}>Delete</Button>
            </>
          ) : (
            <>
              <Search label="Search store, product or message" value={search} onChange={setSearch} />
              <Select label="Customer" value={customer} onChange={setCustomer} options={[["all", "All customers"], ...stores, ["unassigned", "No store attached"]]} />
              <Select label="Source" value={source} onChange={setSource} options={[["all", "All sources"], ...Object.entries(SOURCE_LABEL)]} />
            </>
          )}
        </div>

        {shown.length === 0 ? (
          <Empty title={filtered ? "No orders match" : "No orders yet"}>
            {filtered ? <Button className="mt-3" onClick={reset}>Clear filters</Button> : "Orders placed in the store app will show up here."}
          </Empty>
        ) : (
          <table className="w-full table-fixed text-sm">
            <thead className="text-left text-xs text-brand-muted">
              <tr className="border-b border-brand-border">
                <th className="w-11 py-2.5 pl-4"><input type="checkbox" aria-label="Select all shown" className="h-4 w-4 align-middle accent-brand-navy" checked={picked.length === shown.length} onChange={(e) => toggle(shown.map((o) => o.id), e.target.checked)} /></th>
                <th className="px-2 font-medium">Order</th>
                <th className="hidden w-36 px-2 font-medium lg:table-cell">Received (WIB)</th>
                <th className="w-32 px-2 font-medium max-sm:hidden">Stage</th>
                <th className="w-28 px-2 pr-4 text-right font-medium">Value</th>
                <th className="hidden w-48 px-4 md:table-cell"><span className="sr-only">Next step</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => {
                const step = nextStep(o);
                const total = orderValue(o);
                return (
                  <tr key={o.id} onClick={() => setOpenId(o.id)} className={`cursor-pointer border-b border-brand-border last:border-0 hover:bg-background ${selected.has(o.id) ? "bg-brand-blue-soft" : ""}`}>
                    <td className="py-3 pl-4" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select order from ${storeOf(o)}`} className="h-4 w-4 align-middle accent-brand-navy" checked={selected.has(o.id)} onChange={(e) => toggle([o.id], e.target.checked)} /></td>
                    <td className="px-2 py-3">
                      <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(o.id); }} className="flex w-full items-start gap-2.5 text-left">
                        <span title={SOURCE_LABEL[o.sourceType]}><Icon name={sourceIcon(o.sourceType)} className="mt-0.5 h-5 w-5 text-brand-muted" /></span>
                        <span className="min-w-0">
                          <span className="block font-medium sm:truncate">{itemSummary(o)}</span>
                          <span className="block text-brand-muted sm:truncate">{storeOf(o)}{o.customerCity && `, ${o.customerCity}`}<span className="lg:hidden">, {formatDayTime(o.createdAt)}</span></span>
                          <span className="mt-1.5 block sm:hidden"><StagePill stage={stageOf(o)} /></span>
                        </span>
                      </button>
                    </td>
                    <td className="hidden whitespace-nowrap px-2 tabular-nums text-brand-muted lg:table-cell">{formatDayTime(o.createdAt)}</td>
                    <td className="px-2 max-sm:hidden"><StagePill stage={stageOf(o)} /></td>
                    <td className="whitespace-nowrap px-2 pr-4 text-right font-medium tabular-nums max-sm:align-top max-sm:pt-3">{total ? formatIdr(total) : <span className="font-normal text-brand-muted">No price</span>}</td>
                    <td className="hidden px-4 text-right md:table-cell" onClick={(e) => e.stopPropagation()}>
                      {step && (stageOf(o) === "review"
                        ? <Button kind="primary" onClick={() => setOpenId(o.id)}>Review</Button>
                        : <Button disabled={busy} onClick={() => advance([o])}>{step.label}</Button>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {open && <OrderPanel key={open.id} order={open} onClose={() => setOpenId(null)} onChanged={reload} />}
      {confirm && <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}

export default function AdminOrdersPage() {
  return <Suspense><Orders /></Suspense>;
}
