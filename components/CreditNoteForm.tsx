"use client";

import { useState } from "react";
import { Btn, Field, Modal, inputCls } from "./ui";
import { Combobox } from "./Combobox";
import { toast } from "./dialogs";
import { useStore } from "@/lib/store";
import { cls, daysBetween, money, round2 } from "@/lib/format";

const REASONS = [
  "Customer Return (Unused in Box)",
  "Damaged Goods on Arrival",
  "Price Correction / Discount Adjustment",
  "Goodwill Gesture",
  "Other Reason",
];

export function CreditNoteForm({ invoiceId: initial, onClose, onSaved }: { invoiceId?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const { db, me, today, saveCreditNote } = useStore();
  const [invoiceId, setInvoiceId] = useState(initial ?? "");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState(REASONS[0]);
  const [fee, setFee] = useState(0);
  const [notes, setNotes] = useState("");
  const [override, setOverride] = useState(false);
  const [error, setError] = useState("");

  const inv = db.invoices.find((i) => i.id === invoiceId);
  const issued = db.invoices.filter((i) => !i.voided);
  const age = inv ? daysBetween(inv.date, today) : 0;

  const alreadyReturned = (lineId: string) =>
    db.creditNotes.filter((c) => c.invoiceId === invoiceId).reduce((s, c) => s + (c.items.find((i) => i.id === lineId)?.quantity ?? 0), 0);

  const rules = (lineId: string) => {
    const line = inv?.items.find((i) => i.id === lineId);
    const prod = line?.productId ? db.products.find((p) => p.id === line.productId) : undefined;
    if (!prod) return { ok: true, note: "Custom line" };
    if (!prod.returnable) return { ok: false, note: "Custom / Non-returnable" };
    if (age > 7) return { ok: false, note: `Return window passed (${age}d > 7d)` };
    return { ok: true, note: "Returnable (7 days)" };
  };

  const lines = inv
    ? inv.items
        .map((l) => {
          const r = rules(l.id);
          const q = Math.min(qty[l.id] ?? 0, l.quantity - alreadyReturned(l.id));
          const effectiveRate = l.quantity ? (l.quantity * l.unitPrice - (l.lineDiscount || 0)) / l.quantity : l.unitPrice;
          return { l, r, q, rate: round2(effectiveRate) };
        })
    : [];
  const gross = round2(lines.reduce((s, x) => s + x.q * x.rate, 0));
  const total = round2(gross - (gross * fee) / 100);
  const canOverride = me.role === "OWNER" || me.role === "MANAGER";

  const save = () => {
    setError("");
    if (!inv) return setError("Please select the invoice the goods were sold on.");
    const chosen = lines.filter((x) => x.q > 0);
    if (!chosen.length) return setError("Enter a return quantity for at least one item.");
    const blocked = chosen.filter((x) => !x.r.ok);
    if (blocked.length && !(override && canOverride)) return setError(`Blocked by return policy: ${blocked.map((b) => b.l.description).join(", ")}. An Owner/Manager can tick “Manager Override”.`);
    const cn = saveCreditNote({
      date: today,
      invoiceId: inv.id,
      customerId: inv.customerId,
      items: chosen.map((x) => ({ id: x.l.id, productId: x.l.productId, description: x.l.description, quantity: x.q, unit: x.l.unit, unitPrice: x.rate, lineDiscount: 0 })),
      restockingFeePercent: fee,
      reason,
      notes,
    });
    toast(`Credit note ${cn.number} issued — ${money(total)}`, "success");
    onSaved?.(cn.id);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Create Credit Note (After-Sales Return)"
      subtitle="Issues CN-XXXX-XXXXX, checks return rules & calculates restocking fee"
      icon="undo"
      width="max-w-3xl"
      error={error}
      footer={
        <>
          <span className="mr-auto text-xs text-slate-400">
            Credit Total: <b className="text-white font-mono">{money(total)}</b>
          </span>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="indigo" icon="check" onClick={save}>
            Issue Credit Note
          </Btn>
        </>
      }
    >
      <Field label="Select Issued Invoice">
        <Combobox
          ariaLabel="Invoice"
          value={invoiceId}
          onChange={(v) => {
            setInvoiceId(v);
            setQty({});
          }}
          options={issued.map((i) => ({ value: i.id, label: i.number, sub: db.customers.find((x) => x.id === i.customerId)?.name }))}
          placeholder="— choose invoice —"
          searchPlaceholder="Search invoice number or customer…"
        />
      </Field>
      {inv && (
        <div className="rounded-xl border border-slate-800 divide-y divide-slate-800">
          <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/60 rounded-t-xl">Invoice Items Available for Return • invoice age {age} day(s)</div>
          {lines.map(({ l, r, rate }) => {
            const left = l.quantity - alreadyReturned(l.id);
            return (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="text-slate-200 font-semibold">{l.description}</p>
                  <p className="text-slate-500">
                    Sold {l.quantity} {l.unit.toLowerCase()} @ {money(rate)} • left {left} •{" "}
                    <span className={r.ok ? "text-emerald-400" : "text-red-400"}>{r.note}</span>
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={left}
                  step="any"
                  placeholder="Return Qty"
                  className={cls(inputCls, "w-28 py-1 font-mono text-xs")}
                  value={qty[l.id] ?? ""}
                  onChange={(e) => setQty((q) => ({ ...q, [l.id]: Math.max(0, Math.min(left, Number(e.target.value))) }))}
                />
              </div>
            );
          })}
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Reason for Credit">
          <select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="Restocking Fee (% of return subtotal)">
          <input type="number" min={0} max={100} className={inputCls} value={fee} onChange={(e) => setFee(Number(e.target.value))} />
        </Field>
        <Field label="Notes / Reason Details" className="sm:col-span-2">
          <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
      {canOverride && (
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} className="accent-amber-500" />
          Manager Override (Return Window / Policy)
        </label>
      )}
    </Modal>
  );
}
