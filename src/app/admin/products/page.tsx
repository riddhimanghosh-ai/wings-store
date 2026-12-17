"use client";

import { Fragment, useState, type ReactNode } from "react";
import { Button, ConfirmBox, Empty, Icon, inputClass, Notice, PageHeader, Pending, Search, Select, SidePanel, type Confirm } from "@/components/admin/ui";
import { api, plural, sendJson, useProducts, type Product } from "@/lib/admin-data";
import { CATEGORY_LABELS, categoryLabel, formatIdr } from "@/lib/format";

export default function AdminProductsPage() {
  const { data, error, reload } = useProducts();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (!data) return <><PageHeader title="Products" /><Pending error={error} onRetry={reload} what="products" /></>;

  const term = search.trim().toLowerCase();
  const rows = data.filter((p) => (category === "all" || p.category === category) && (!term || `${p.name} ${p.brand} ${p.sku} ${p.aliases.join(" ")}`.toLowerCase().includes(term)));
  const categories = [...new Set(data.map((p) => p.category))].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b)));

  function askDelete(p: Product) {
    setConfirm({
      title: `Delete ${p.name}?`, body: "Stores will no longer be able to order it. This can't be undone.", action: "Delete product",
      run: async () => {
        setProblem(null);
        try {
          await api(`/api/admin/products/${p.id}`, { method: "DELETE" });
          setEditing(null);
        } catch {
          setEditing(null);
          setProblem(`Couldn't delete ${p.name}. Products that appear in past orders have to stay.`);
        }
        await reload();
      },
    });
  }

  return (
    <>
      <PageHeader title="Products" action={<Button kind="primary" onClick={() => setEditing("new")}><Icon name="plus" className="h-4 w-4" /> Add product</Button>}>
        {plural(data.length, "product")} in {categories.length} categories
      </PageHeader>
      {problem && <Notice onClose={() => setProblem(null)}>{problem}</Notice>}

      <div className="rounded-lg border border-brand-border bg-brand-surface">
        <div className="flex flex-wrap gap-2 border-b border-brand-border px-4 py-3">
          <Search label="Search name, brand, SKU or nickname" value={search} onChange={setSearch} />
          <Select label="Category" value={category} onChange={setCategory} options={[["all", "All categories"], ...categories.map((c) => [c, categoryLabel(c)] as [string, string])]} />
        </div>
        {rows.length === 0 ? (
          <Empty title="No products match"><Button className="mt-3" onClick={() => { setSearch(""); setCategory("all"); }}>Clear filters</Button></Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-brand-muted">
              <tr className="border-b border-brand-border">
                <th className="py-2.5 pl-5 pr-3 font-medium">Product</th>
                <th className="hidden px-3 font-medium lg:table-cell">Also known as</th>
                <th className="hidden px-3 font-medium sm:table-cell">Bulk discount</th>
                <th className="px-3 text-right font-medium">Price</th>
                <th className="w-20 pr-4"><span className="sr-only">Edit</span></th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => {
                const group = rows.filter((p) => p.category === c);
                if (!group.length) return null;
                return (
                  <Fragment key={c}>
                    <tr className="border-b border-brand-border bg-background"><th colSpan={5} scope="colgroup" className="px-5 py-2 text-left text-sm font-semibold">{categoryLabel(c)} <span className="font-normal text-brand-muted">{group.length}</span></th></tr>
                    {group.map((p) => (
                      <tr key={p.id} className="border-b border-brand-border last:border-0">
                        <td className="py-3 pl-5 pr-3"><span className="font-medium">{p.name}</span><span className="block text-brand-muted">{p.brand}, {p.sku}</span></td>
                        <td className="hidden max-w-xs px-3 text-brand-muted lg:table-cell"><span className="line-clamp-2">{p.aliases.join(", ") || "None"}</span></td>
                        <td className="hidden px-3 sm:table-cell">{p.discountMinQty && p.discountPercent ? `${p.discountPercent}% off from ${p.discountMinQty}` : <span className="text-brand-muted">None</span>}</td>
                        <td className="whitespace-nowrap px-3 text-right tabular-nums"><span className="font-medium">{formatIdr(p.priceIdr)}</span><span className="block text-brand-muted">per {p.unit}</span></td>
                        <td className="pr-4 text-right"><Button aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>Edit</Button></td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {editing && <ProductForm product={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={reload} onDelete={askDelete} />}
      {confirm && <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}

function ProductForm({ product, onClose, onSaved, onDelete }: {
  product: Product | null; onClose: () => void; onSaved: () => Promise<void>; onDelete: (p: Product) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const number = (k: string) => (text(k) ? Number(text(k)) : null);
    if (!number("discountMinQty") !== !number("discountPercent")) {
      setError("A bulk discount needs both a quantity and a percentage.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendJson(product ? `/api/admin/products/${product.id}` : "/api/admin/products", product ? "PATCH" : "POST", {
        sku: text("sku"), name: text("name"), brand: text("brand"), category: text("category"), unit: text("unit"),
        priceIdr: number("priceIdr") ?? 0, discountMinQty: number("discountMinQty"), discountPercent: number("discountPercent"),
        aliases: text("aliases").split(",").map((a) => a.trim()).filter(Boolean),
      });
      await onSaved();
      onClose();
    } catch {
      setError("Couldn't save. Check that the name and SKU aren't already used by another product.");
      setBusy(false);
    }
  }

  return (
    <SidePanel title={product ? "Edit product" : "Add product"} subtitle={product?.name} onClose={onClose} footer={
      <>
        <Button kind="primary" type="submit" form="product-form" disabled={busy}>{busy ? "Saving…" : "Save product"}</Button>
        <Button onClick={onClose}>Close</Button>
        {product && <Button kind="danger" className="ml-auto" disabled={busy} onClick={() => onDelete(product)}>Delete</Button>}
      </>
    }>
      <form id="product-form" onSubmit={save} className="grid gap-4 p-5 sm:grid-cols-2">
        {error && <div className="sm:col-span-2"><Notice onClose={() => setError(null)}>{error}</Notice></div>}
        <Field label="Name" wide><input name="name" required defaultValue={product?.name} className={inputClass} /></Field>
        <Field label="Brand"><input name="brand" required defaultValue={product?.brand} className={inputClass} /></Field>
        <Field label="SKU"><input name="sku" required defaultValue={product?.sku} className={inputClass} /></Field>
        <Field label="Category">
          <select name="category" defaultValue={product?.category ?? "household"} className={inputClass}>
            {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Sold by"><input name="unit" required defaultValue={product?.unit ?? "pcs"} className={inputClass} /></Field>
        <Field label="Price (Rp)" wide><input name="priceIdr" type="number" min={0} step={1} required defaultValue={product?.priceIdr} className={inputClass} /></Field>
        <Field label="Bulk discount from (quantity)"><input name="discountMinQty" type="number" min={1} step={1} defaultValue={product?.discountMinQty ?? ""} className={inputClass} /></Field>
        <Field label="Bulk discount (%)"><input name="discountPercent" type="number" min={1} max={100} step={1} defaultValue={product?.discountPercent ?? ""} className={inputClass} /></Field>
        <Field label="Also known as" hint="Nicknames and common misspellings, separated by commas. The AI uses these to recognise the product." wide>
          <textarea name="aliases" rows={4} defaultValue={product?.aliases.join(", ")} className={`${inputClass} h-auto py-2`} />
        </Field>
      </form>
    </SidePanel>
  );
}

function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block text-sm ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1.5 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-brand-muted">{hint}</span>}
    </label>
  );
}
