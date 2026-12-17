"use client";

import { useState, type ReactNode } from "react";
import MediaPreview from "@/components/MediaPreview";
import { formatIdr } from "@/lib/format";
import { DELIVERY_STAGES, deliveryStageIndex, nextDeliveryStatus } from "@/lib/delivery";
import {
  api, sendJson, canCancel, formatFull, isAiRead, isCancelled, LANGUAGE_LABEL, needsReview,
  orderValue, pricedAsSingle, reviewReason, seconds, SOURCE_LABEL, stageOf, storeOf, type Order,
} from "@/lib/admin-data";
import { Button, ConfirmBox, Icon, Notice, SidePanel, StagePill, type Confirm } from "./ui";

export const NEXT_LABEL: Record<string, string> = {
  packed: "Mark as packed",
  out_for_delivery: "Send out for delivery",
  delivered: "Mark as delivered",
};

/** The single next step for an order, or null when there is nothing left to do. */
export function nextStep(order: Order): { label: string; run: () => Promise<unknown> } | null {
  if (needsReview(order))
    return { label: "Approve order", run: () => sendJson(`/api/orders/${order.id}/approve`, "POST") };
  if (isCancelled(order)) return null;
  const next = nextDeliveryStatus(order.deliveryStatus);
  return next
    ? { label: NEXT_LABEL[next], run: () => sendJson(`/api/admin/orders/${order.id}/delivery-status`, "PATCH", { deliveryStatus: next }) }
    : null;
}

export function OrderPanel({ order, onClose, onChanged }: { order: Order; onClose: () => void; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  async function act(run: () => Promise<unknown>, thenClose = false) {
    setBusy(true);
    setError(null);
    try {
      await run();
      if (thenClose) onClose();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const step = nextStep(order);
  const review = needsReview(order);
  const ai = isAiRead(order);

  return (
    <SidePanel
      title={storeOf(order)}
      subtitle={[SOURCE_LABEL[order.sourceType] ?? order.sourceType, formatFull(order.createdAt)].join(", ")}
      onClose={onClose}
      footer={
        <>
          {step && <Button kind="primary" disabled={busy} onClick={() => act(step.run)}>{busy ? "Saving…" : step.label}</Button>}
          {canCancel(order) && (
            <Button disabled={busy} onClick={() => setConfirm({
              title: "Cancel this order?", body: `${storeOf(order)} will see it as cancelled in the store app.`, action: "Cancel order",
              run: () => act(() => sendJson(`/api/orders/${order.id}/cancel`, "POST")),
            })}>Cancel order</Button>
          )}
          <Button kind="danger" className="ml-auto" disabled={busy} onClick={() => setConfirm({
            title: "Delete this order?", body: "It will be removed for good, including what the customer sent. This can't be undone.", action: "Delete order",
            run: () => act(() => api(`/api/admin/orders/${order.id}`, { method: "DELETE" }), true),
          })}>Delete</Button>
        </>
      }
    >
      <div className="space-y-6 px-5 py-5">
        {error && <Notice onClose={() => setError(null)}>{error}</Notice>}

        {review ? (
          <div className="flex gap-2.5 rounded-md bg-warn-soft px-4 py-3 text-sm text-warn">
            <Icon name="alert" />
            <p><span className="font-semibold">Check before approving.</span> {reviewReason(order)}. Compare what they sent with the items below.</p>
          </div>
        ) : isCancelled(order) ? (
          <StagePill stage={stageOf(order)} />
        ) : (
          <DeliverySteps order={order} busy={busy} onPick={(value) =>
            act(() => sendJson(`/api/admin/orders/${order.id}/delivery-status`, "PATCH", { deliveryStatus: value }))} />
        )}

        {ai && (
          <Block title="What they sent" aside={order.detectedLanguage ? LANGUAGE_LABEL[order.detectedLanguage] ?? order.detectedLanguage : undefined}>
            {order.mediaUrl && <MediaPreview sourceType={order.sourceType} mediaUrl={order.mediaUrl} />}
            <p dir="auto" className="mt-3 whitespace-pre-wrap break-words rounded-md bg-background px-4 py-3 text-[15px] leading-relaxed">
              {order.rawText.trim() || "No text was read from this message."}
            </p>
          </Block>
        )}

        <Block title={ai ? "What the AI understood" : "Items"}>
          <ItemsTable order={order} />
          {order.notes && <p className="mt-3 text-sm"><span className="text-brand-muted">Note: </span>{order.notes}</p>}
        </Block>

        <Block title="Store">
          {order.storeName ? (
            <p className="text-sm">
              {order.contactName}{order.customerCity && `, ${order.customerCity}`}
              {order.customerPhone && <><br /><a className="text-brand-blue hover:underline" href={`tel:${order.customerPhone.replace(/[^+\d]/g, "")}`}>{order.customerPhone}</a></>}
            </p>
          ) : <p className="text-sm text-brand-muted">No store profile is attached to this order.</p>}
        </Block>

        {ai && (
          <details className="border-t border-brand-border pt-4 text-sm">
            <summary className="font-medium">Processing details</summary>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-brand-muted">
              <Detail label={order.sourceType === "voice" ? "Speech to text" : "Photo reading"}>
                {[order.sourceModel, order.sourceMs != null && seconds(order.sourceMs), order.sourceConfidence != null && `${Math.round(order.sourceConfidence * 100)}% confident`].filter(Boolean).join(", ") || "Not recorded"}
              </Detail>
              <Detail label="Turning it into items">
                {[order.extractionModel, order.extractionMs != null && seconds(order.extractionMs), order.extractionTokens != null && `${order.extractionTokens.toLocaleString("en-US")} tokens`].filter(Boolean).join(", ") || "Not recorded"}
              </Detail>
              <Detail label="Order ID"><span className="break-all font-mono text-xs">{order.id}</span></Detail>
            </dl>
          </details>
        )}
      </div>
      {confirm && <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />}
    </SidePanel>
  );
}

function Block({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {aside && <span className="text-sm text-brand-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return <><dt>{label}</dt><dd className="min-w-0 text-foreground">{children}</dd></>;
}

function DeliverySteps({ order, busy, onPick }: { order: Order; busy: boolean; onPick: (v: string) => void }) {
  const at = deliveryStageIndex(order.deliveryStatus);
  return (
    <div role="group" aria-label="Delivery stage" className="grid grid-cols-4 items-start gap-1.5">
      {DELIVERY_STAGES.map((s, i) => (
        <button key={s.value} type="button" disabled={busy || i === at} aria-current={i === at ? "step" : undefined} title={i === at ? undefined : `Set to ${s.label.toLowerCase()}`}
          onClick={() => onPick(s.value)} className="group flex flex-col rounded text-left">
          <span className={`block h-1.5 w-full rounded-full ${i <= at ? "bg-brand-blue" : "bg-brand-border group-hover:bg-brand-muted"}`} />
          <span className={`mt-1.5 block text-xs leading-tight ${i === at ? "font-semibold" : "text-brand-muted"}`}>{s.label}</span>
        </button>
      ))}
    </div>
  );
}

function ItemsTable({ order }: { order: Order }) {
  if (!order.items.length) return <p className="text-sm text-brand-muted">No products were found in this message.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-brand-muted">
        <tr><th className="pb-2 font-medium">Product</th><th className="pb-2 pl-3 text-right font-medium">Quantity</th><th className="pb-2 pl-3 text-right font-medium">Amount</th></tr>
      </thead>
      <tbody>
        {order.items.map((i) => {
          const name = i.productName ?? i.rawProductName;
          return (
            <tr key={i.id} className={`border-t border-brand-border align-top ${i.productId ? "" : "bg-warn-soft"}`}>
              <td className={`py-2.5 ${i.productId ? "" : "pl-2"}`}>
                <span className="font-medium">{name}</span>
                {!i.productId && <span className="block text-xs text-warn">Not in the catalogue</span>}
                {i.productId && i.rawProductName.toLowerCase() !== name.toLowerCase() && <span dir="auto" className="block text-xs text-brand-muted">Read from &ldquo;{i.rawProductName}&rdquo;</span>}
                {pricedAsSingle(i) && <span className="block text-xs text-warn">Ordered by the {i.unit}, priced per {i.productUnit}</span>}
                {!!i.appliedDiscountPercent && <span className="block text-xs text-ok">{i.appliedDiscountPercent}% bulk discount</span>}
              </td>
              <td className="whitespace-nowrap py-2.5 pl-3 text-right tabular-nums">{i.quantity == null ? <span className="text-warn">Unclear</span> : `${i.quantity} ${i.unit}`}</td>
              <td className="whitespace-nowrap py-2.5 pl-3 pr-2 text-right tabular-nums">{i.unitPriceIdr != null && i.quantity != null ? formatIdr(i.unitPriceIdr * i.quantity) : "No price"}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-foreground/30 font-semibold"><td className="py-2.5" colSpan={2}>Total</td><td className="whitespace-nowrap py-2.5 pr-2 text-right tabular-nums">{formatIdr(orderValue(order))}</td></tr>
      </tfoot>
    </table>
  );
}
