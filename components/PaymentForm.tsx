"use client";

import { useMemo, useState } from "react";
import { Btn, Field, Modal, inputCls } from "./ui";
import { Combobox } from "./Combobox";
import { confirmDialog, toast } from "./dialogs";
import { customerAdvance, fifoAllocate, invoiceInfo, useStore } from "@/lib/store";
import { cls, money, prettyDate, round2 } from "@/lib/format";
import type { PaymentMethod } from "@/lib/types";

export const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "CASH", label: "Cash in Hand" },
  { value: "BKASH", label: "bKash Mobile Wallet" },
  { value: "NAGAD", label: "Nagad Mobile Wallet" },
  { value: "ROCKET", label: "Rocket (Dutch-Bangla Bank)" },
  { value: "BANK_TRANSFER", label: "Bank Transfer (EFT / RTGS)" },
  { value: "CHEQUE", label: "Cheque (Pending Clearance)" },
  { value: "CARD", label: "Debit / Credit Card POS" },
];

export function PaymentForm({ customerId: initialCustomer, invoiceId, onClose, onSaved }: { customerId?: string; invoiceId?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const { db, today, recordPayment } = useStore();
  const inv0 = invoiceId ? db.invoices.find((i) => i.id === invoiceId) : undefined;
  const [customerId, setCustomerId] = useState(inv0?.customerId ?? initialCustomer ?? "");
  const [amount, setAmount] = useState<number>(inv0 ? invoiceInfo(db, inv0).balance : 0);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [mode, setMode] = useState<"FIFO" | "CUSTOM">(inv0 ? "CUSTOM" : "FIFO");
  const [custom, setCustom] = useState<Record<string, number>>(inv0 ? { [inv0.id]: invoiceInfo(db, inv0).balance } : {});

  const open = useMemo(
    () =>
      db.invoices
        .filter((i) => i.customerId === customerId && !i.voided)
        .map((i) => ({ inv: i, info: invoiceInfo(db, i) }))
        .filter((x) => x.info.balance > 0.009)
        .sort((a, b) => a.inv.date.localeCompare(b.inv.date)),
    [db, customerId],
  );
  const totalDue = round2(open.reduce((s, x) => s + x.info.balance, 0));
  const advance = customerId ? customerAdvance(db, customerId) : 0;
  const fifo = customerId && amount > 0 ? fifoAllocate(db, customerId, amount) : [];
  const allocations = mode === "FIFO" ? fifo : Object.entries(custom).filter(([, v]) => v > 0).map(([invoiceId, v]) => ({ invoiceId, amount: round2(v) }));
  const allocated = round2(allocations.reduce((s, a) => s + a.amount, 0));
  const isCheque = method === "CHEQUE";
  const [error, setError] = useState("");

  /** Keep a single pre-selected invoice's allocation in step with the amount typed (partial payments). */
  const changeAmount = (v: number) => {
    setAmount(v);
    if (inv0 && mode === "CUSTOM" && Object.keys(custom).length <= 1) {
      setCustom({ [inv0.id]: round2(Math.min(v, invoiceInfo(db, inv0).balance)) });
    }
  };

  const save = async () => {
    setError("");
    if (!customerId) return setError("Please select a customer.");
    if (!(amount > 0)) return setError("Enter a payment amount greater than zero.");
    if (allocated - amount > 0.009) return setError("The amount allocated to invoices is more than the payment amount.");
    for (const a of allocations) {
      const bal = open.find((x) => x.inv.id === a.invoiceId)?.info.balance ?? 0;
      if (a.amount - bal > 0.009) return setError("One allocation is larger than that invoice's balance.");
    }
    if ((method === "BKASH" || method === "NAGAD" || method === "ROCKET" || method === "BANK_TRANSFER") && !reference.trim()) {
      if (!(await confirmDialog("No transaction ID / reference was entered. It helps to match the payment later.", { title: "Save without a reference?", confirmLabel: "Save anyway" }))) return;
    }
    const p = recordPayment({ customerId, amount: round2(amount), method, reference, date, notes, status: isCheque ? "PENDING" : "CLEARED", allocations });
    toast(`Receipt ${p.number} issued — ${money(p.amount)}`, "success");
    onSaved?.(p.id);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Record Payment & Money Receipt"
      subtitle="Issues an MR receipt and settles invoices oldest-first (FIFO) or by custom allocation"
      icon="card"
      width="max-w-3xl"
      error={error}
      onSubmit={save}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="emerald" icon="check" onClick={save}>
            Save &amp; Issue Receipt
          </Btn>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Select Customer">
          <Combobox
            ariaLabel="Customer"
            value={customerId}
            onChange={(v) => {
              setCustomerId(v);
              setCustom({});
            }}
            options={db.customers.map((x) => ({ value: x.id, label: x.name, sub: x.phone }))}
            placeholder="— choose customer —"
            searchPlaceholder="Search name or phone…"
          />
        </Field>
        <Field label="Date">
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Amount in Taka (৳)">
          <div className="flex gap-2">
            <input type="number" min={0} step="any" className={cls(inputCls, "font-mono text-lg font-bold")} value={amount || ""} onChange={(e) => changeAmount(Number(e.target.value))} />
            {totalDue > 0 && (
              <button type="button" onClick={() => changeAmount(totalDue)} className="px-3 text-[11px] font-bold rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
                Pay Full Due
              </button>
            )}
          </div>
        </Field>
        <Field label="Payment Method">
          <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={isCheque ? "Cheque No. & Bank" : "Transaction Ref / TrxID / Slip No."} hint={isCheque ? "Cheques start as PENDING until you mark them cleared." : undefined}>
          <input className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} placeholder={isCheque ? "CHQ-123456, City Bank" : "e.g. 9F7K2L1X"} />
        </Field>
        <Field label="Notes / Narration">
          <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="optional" />
        </Field>
      </div>

      {customerId && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Invoices Payable ({open.length}) • Total Unpaid: <span className="text-red-300 font-mono">{money(totalDue)}</span>
              {advance > 0 && <span className="text-emerald-300 font-mono"> • Advance Credit Available: {money(advance)}</span>}
            </span>
            <div className="flex gap-1.5">
              {(["FIFO", "CUSTOM"] as const).map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setMode(m)}
                  className={cls("px-2.5 py-1 rounded-lg text-[11px] font-bold border", mode === m ? "bg-amber-500 text-slate-950 border-amber-500" : "bg-slate-800 text-slate-300 border-slate-700")}
                >
                  {m === "FIFO" ? "Auto FIFO" : "Custom Allocation"}
                </button>
              ))}
            </div>
          </div>
          {open.length === 0 ? (
            <p className="text-xs text-slate-400 p-3 rounded-xl bg-slate-950/40 border border-dashed border-slate-800">No unpaid invoices for this customer. Any payment recorded will become a Customer Advance (store credit) and is applied automatically to their next invoice.</p>
          ) : (
            <div className="rounded-xl border border-slate-800 divide-y divide-slate-800">
              {open.map(({ inv, info }) => {
                const fifoAmt = fifo.find((a) => a.invoiceId === inv.id)?.amount ?? 0;
                return (
                  <div key={inv.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-slate-200">{inv.number}</span>
                      <span className="text-slate-500"> • {prettyDate(inv.date)} • due {prettyDate(inv.dueDate)}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-slate-400">Balance {money(info.balance)}</span>
                      {mode === "FIFO" ? (
                        <span className={cls("font-mono w-28 text-right font-bold", fifoAmt ? "text-emerald-300" : "text-slate-600")}>{money(fifoAmt)}</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          step="any"
                          className={cls(inputCls, "w-28 py-1 font-mono text-xs")}
                          value={custom[inv.id] ?? ""}
                          onChange={(e) => setCustom((c) => ({ ...c, [inv.id]: Number(e.target.value) }))}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {amount > 0 && (
            <p className="text-[11px] text-slate-400">
              Allocated <b className="text-white font-mono">{money(allocated)}</b>
              {amount - allocated > 0.009 && (
                <>
                  {" "}
                  • <b className="text-emerald-300 font-mono">{money(amount - allocated)}</b> will be kept as customer advance
                </>
              )}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
