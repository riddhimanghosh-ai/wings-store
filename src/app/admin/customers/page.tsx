"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, Empty, PageHeader, Pending, Search, Select } from "@/components/admin/ui";
import { formatIdr } from "@/lib/format";
import { formatDay, isCancelled, needsReview, orderValue, plural, useCustomers, useOrders } from "@/lib/admin-data";

type Sort = "value" | "orders" | "recent" | "name";

export default function AdminCustomersPage() {
  const customers = useCustomers();
  const orders = useOrders();
  const [search, setSearch] = useState("");
  const [city, setCity] = useState("all");
  const [sort, setSort] = useState<Sort>("value");

  const all = useMemo(() => (customers.data ?? []).map((c) => {
    const theirs = (orders.data ?? []).filter((o) => o.customerId === c.id);
    return {
      ...c,
      count: theirs.length,
      review: theirs.filter(needsReview).length,
      open: theirs.filter((o) => o.deliveryStatus !== "delivered" && !isCancelled(o)).length,
      value: theirs.filter((o) => !isCancelled(o)).reduce((s, o) => s + orderValue(o), 0),
      last: theirs.map((o) => o.createdAt).sort().at(-1) ?? "",
    };
  }), [customers.data, orders.data]);

  if (!customers.data || !orders.data)
    return <><PageHeader title="Customers" /><Pending error={customers.error || orders.error} onRetry={() => { customers.reload(); orders.reload(); }} what="customers" /></>;

  const term = search.trim().toLowerCase();
  const rows = all
    .filter((c) => (city === "all" || c.city === city) && (!term || `${c.storeName} ${c.contactName} ${c.phone ?? ""} ${c.city ?? ""}`.toLowerCase().includes(term)))
    .sort((a, b) => (sort === "name" ? 0 : sort === "orders" ? b.count - a.count : sort === "recent" ? b.last.localeCompare(a.last) : b.value - a.value) || a.storeName.localeCompare(b.storeName));
  const cities = [...new Set(all.map((c) => c.city).filter((c): c is string => !!c))].sort();
  const ordering = all.filter((c) => c.count > 0).length;

  return (
    <>
      <PageHeader title="Customers">{ordering} of {plural(all.length, "store")} {ordering === 1 ? "has" : "have"} ordered so far.</PageHeader>
      <div className="rounded-lg border border-brand-border bg-brand-surface">
        <div className="flex flex-wrap gap-2 border-b border-brand-border px-4 py-3">
          <Search label="Search store, contact or phone" value={search} onChange={setSearch} />
          <Select label="City" value={city} onChange={setCity} options={[["all", "All cities"], ...cities.map((c) => [c, c] as [string, string])]} />
          <Select label="Sort by" value={sort} onChange={(v) => setSort(v as Sort)} options={[["value", "Highest value"], ["orders", "Most orders"], ["recent", "Latest order"], ["name", "Store name"]]} />
        </div>
        {rows.length === 0 ? (
          <Empty title="No stores match"><Button className="mt-3" onClick={() => { setSearch(""); setCity("all"); }}>Clear filters</Button></Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-brand-muted">
              <tr className="border-b border-brand-border">
                <th className="py-2.5 pl-5 pr-3 font-medium">Store</th>
                <th className="hidden px-3 font-medium md:table-cell">Contact</th>
                <th className="hidden px-3 text-right font-medium sm:table-cell">Orders</th>
                <th className="hidden px-3 text-right font-medium lg:table-cell">Still open</th>
                <th className="hidden px-3 font-medium lg:table-cell">Last order</th>
                <th className="px-3 pr-5 text-right font-medium">Order value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-brand-border last:border-0">
                  <td className="py-3 pl-5 pr-3">
                    {c.count ? <Link href={`/admin/orders?customer=${c.id}`} className="font-medium text-brand-blue hover:underline">{c.storeName}</Link> : <span className="font-medium">{c.storeName}</span>}
                    <span className="block text-brand-muted">{c.city ?? "No city"}</span>
                  </td>
                  <td className="hidden px-3 md:table-cell">{c.contactName}{c.phone && <a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`} className="block text-brand-muted hover:underline">{c.phone}</a>}</td>
                  <td className="hidden px-3 text-right tabular-nums sm:table-cell">{c.count}{c.review > 0 && <Link href={`/admin/orders?customer=${c.id}&stage=review`} className="block text-xs text-warn hover:underline">{c.review} to review</Link>}</td>
                  <td className="hidden px-3 text-right tabular-nums lg:table-cell">{c.open}</td>
                  <td className="hidden px-3 text-brand-muted lg:table-cell">{c.last ? formatDay(c.last) : "None yet"}</td>
                  <td className="whitespace-nowrap px-3 pr-5 text-right font-medium tabular-nums">{c.count ? formatIdr(c.value) : <span className="font-normal text-brand-muted">No orders yet</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
