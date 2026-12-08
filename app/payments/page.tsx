"use client";


import { confirmDialog, toast } from "@/components/dialogs";
import { useState } from "react";
import { useHandoff } from "@/lib/handoff";
import { Badge, Btn, EmptyState, FilterPills, IconBtn, PageHeader, SearchBox, StatCard, Table, inputCls, tdCls, usePaged } from "@/components/ui";
import { PaymentForm, METHODS } from "@/components/PaymentForm";
import { ReceiptViewer, methodLabel } from "@/components/viewers";
import { customerAdvance, customerName, useStore } from "@/lib/store";
import { cls, money, prettyDate } from "@/lib/format";
import type { PaymentMethod, PaymentStatus } from "@/lib/types";

type Filter = "ALL" | PaymentStatus;

export default function PaymentsPage() {
  const { db, me, setPaymentStatus, deletePayment } = useStore();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [method, setMethod] = useState<"ALL" | PaymentMethod>("ALL");
  const [q, setQ] = useState("");
  const [form, setForm] = useState(false);
  const [view, setView] = useState<string | null>(null);

  const list = db.payments.filter((p) => {
    if (filter !== "ALL" && p.status !== filter) return false;
    if (method !== "ALL" && p.method !== method) return false;
    if (q && !`${p.number} ${customerName(db, p.customerId)} ${p.reference}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const cleared = db.payments.filter((p) => p.status === "CLEARED").reduce((s, p) => s + p.amount, 0);
  const pending = db.payments.filter((p) => p.status === "PENDING").reduce((s, p) => s + p.amount, 0);
  const advance = db.customers.reduce((s, c) => s + customerAdvance(db, c.id), 0);
  const viewing = view ? db.payments.find((p) => p.id === view) : undefined;
  const count = (s: Filter) => (s === "ALL" ? db.payments.length : db.payments.filter((p) => p.status === s).length);
  const canManage = me.role !== "SALES";

  const paged = usePaged(list);
  useHandoff("payments", (h) => {
    if (h.search !== undefined) setQ(h.search);
    if (h.open === "PAY") setForm(true);
  });

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Payments & Money Receipts" pill={`${db.payments.length} Receipts`} subtitle="Official Money Receipts (MR), bKash/Nagad transactions, cheque clearance and FIFO invoice allocations">
        <Btn variant="emerald" icon="card" onClick={() => setForm(true)}>
          Record Payment
        </Btn>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Cleared Funds" icon="card" tone="emerald" value={money(cleared)} hint="Cash, MFS, bank & cleared cheques" />
        <StatCard label="Pending Cheques" icon="clock" tone="amber" value={money(pending)} hint="Awaiting bank clearance" />
        <StatCard label="Advance Credit Held" icon="layers" tone="indigo" value={money(advance)} hint="Unallocated customer advances" />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <FilterPills<Filter> value={filter} onChange={setFilter} options={(["ALL", "CLEARED", "PENDING", "BOUNCED"] as Filter[]).map((s) => ({ value: s, label: s, count: count(s) }))} />
          <div className="flex gap-2 lg:w-[440px]">
            <select className={cls(inputCls, "w-40")} value={method} onChange={(e) => setMethod(e.target.value as "ALL" | PaymentMethod)}>
              <option value="ALL">All Methods</option>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {methodLabel(m.value)}
                </option>
              ))}
            </select>
            <SearchBox value={q} onChange={setQ} placeholder="Search receipts / customer..." />
          </div>
        </div>
        {list.length === 0 ? (
          <EmptyState icon="card" title="No payment records found." hint="Use “Record Payment” to issue a money receipt." />
        ) : (
          <Table head={["Receipt #", "Date", "Customer", "Method & Ref", "Amount (৳)", "Allocated To", "Status", "Actions"]}>
            {paged.shown.map((p) => (
              <tr key={p.id} onClick={(e) => !(e.target as HTMLElement).closest("button,a,input,select") && setView(p.id)} className="hover:bg-slate-800/30 cursor-pointer">
                <td className={tdCls}>
                  <button onClick={() => setView(p.id)} className="font-mono text-xs font-bold text-emerald-300 hover:underline">
                    {p.number}
                  </button>
                </td>
                <td className={cls(tdCls, "font-mono text-xs text-slate-400")}>{prettyDate(p.date)}</td>
                <td className={cls(tdCls, "text-xs text-slate-200 font-semibold")}>{customerName(db, p.customerId)}</td>
                <td className={cls(tdCls, "text-xs")}>
                  <div className="text-slate-200">{methodLabel(p.method)}</div>
                  {p.reference && <div className="text-slate-500 font-mono text-[11px]">{p.reference}</div>}
                </td>
                <td className={cls(tdCls, "font-mono font-bold text-white whitespace-nowrap")}>{money(p.amount)}</td>
                <td className={cls(tdCls, "text-[11px] font-mono text-slate-400")}>
                  {p.allocations.map((a) => (
                    <div key={a.invoiceId}>
                      {db.invoices.find((i) => i.id === a.invoiceId)?.number}: {money(a.amount)}
                    </div>
                  ))}
                  {p.amount - p.allocations.reduce((s, a) => s + a.amount, 0) > 0.009 && (
                    <div className="text-indigo-300">Advance: {money(p.amount - p.allocations.reduce((s, a) => s + a.amount, 0))}</div>
                  )}
                </td>
                <td className={tdCls}>
                  <Badge status={p.status} />
                </td>
                <td className={tdCls}>
                  <div className="flex gap-1">
                    <IconBtn icon="printer" title="View / Print receipt" onClick={() => setView(p.id)} />
                    {p.status === "PENDING" && canManage && (
                      <>
                        <IconBtn icon="check" title="Mark cheque cleared" tone="emerald" onClick={() => setPaymentStatus(p.id, "CLEARED")} />
                        <IconBtn icon="x" title="Mark cheque bounced" tone="red" onClick={async () => {
                          if (!(await confirmDialog("Invoices it paid become unpaid again.", { title: "Mark cheque as bounced?", confirmLabel: "Mark bounced", danger: true }))) return;
                          setPaymentStatus(p.id, "BOUNCED");
                          toast("Cheque marked as bounced", "warn");
                        }} />
                      </>
                    )}
                    {me.role === "OWNER" && <IconBtn icon="trash" title="Delete receipt" tone="red" onClick={async () => {
                    if (!(await confirmDialog("This cannot be undone.", { title: `Delete receipt ${p.number}?`, confirmLabel: "Delete", danger: true }))) return;
                    deletePayment(p.id);
                    toast(`Receipt ${p.number} deleted`, "success");
                  }} />}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
        {paged.footer}
      </div>
      {form && <PaymentForm onClose={() => setForm(false)} onSaved={(id) => setView(id)} />}
      {viewing && <ReceiptViewer p={viewing} onClose={() => setView(null)} />}
    </div>
  );
}
