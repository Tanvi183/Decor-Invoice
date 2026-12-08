"use client";


import { confirmDialog, toast } from "@/components/dialogs";
import { useState } from "react";
import { useHandoff } from "@/lib/handoff";
import { Badge, Btn, EmptyState, FilterPills, IconBtn, PageHeader, SearchBox, StatCard, Table, inputCls, tdCls, usePaged } from "@/components/ui";
import { DocumentForm, BILLING_LABEL } from "@/components/DocumentForm";
import { InvoiceViewer } from "@/components/viewers";
import { PaymentForm } from "@/components/PaymentForm";
import { CreditNoteForm } from "@/components/CreditNoteForm";
import { customerName, invoiceInfo, useStore, type InvoiceStatus } from "@/lib/store";
import { cls, money, prettyDate } from "@/lib/format";
import type { BillingModel, Invoice } from "@/lib/types";

type Filter = "ALL" | InvoiceStatus;

export default function InvoicesPage() {
  const { db, me, today, voidInvoice } = useStore();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [billing, setBilling] = useState<"ALL" | BillingModel>("ALL");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ invoice?: Invoice } | null>(null);
  const [view, setView] = useState<string | null>(null);
  const [pay, setPay] = useState<string | null>(null);
  const [cn, setCn] = useState<string | null>(null);

  const rows = db.invoices.map((inv) => ({ inv, info: invoiceInfo(db, inv, today) }));
  const list = rows.filter(({ inv, info }) => {
    if (filter !== "ALL" && info.status !== filter) return false;
    if (billing !== "ALL" && inv.billingModel !== billing) return false;
    if (q && !`${inv.number} ${customerName(db, inv.customerId)} ${inv.subject}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const live = rows.filter((r) => !r.inv.voided);
  const count = (s: Filter) => (s === "ALL" ? rows.length : rows.filter((r) => r.info.status === s).length);
  const viewing = view ? db.invoices.find((i) => i.id === view) : undefined;
  const canEdit = (inv: Invoice, paid: number) => !inv.voided && paid === 0;

  const paged = usePaged(list);
  useHandoff("invoices", (h) => {
    if (h.search !== undefined) setQ(h.search);
    if (h.open === "INV") setForm({});
  });

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Sales & Tax Invoices" pill={`${db.invoices.length} Invoices`} subtitle="Official bills, milestone schedules, installment progress, and collection status">
        <Btn variant="amber" icon="plus" onClick={() => setForm({})}>
          New Invoice / Cash Memo
        </Btn>
        <Btn variant="emerald" icon="card" onClick={() => setPay("")}>
          Record Payment
        </Btn>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Invoiced" icon="receipt" value={money(live.reduce((s, r) => s + r.info.totals.grandTotal, 0))} hint={`${live.length} active invoices`} />
        <StatCard label="Collected" icon="card" tone="emerald" value={money(live.reduce((s, r) => s + r.info.paid, 0))} hint="Cleared receipts allocated to invoices" />
        <StatCard label="Balance Due" icon="clock" tone="indigo" value={money(live.reduce((s, r) => s + r.info.balance, 0))} hint="Outstanding across all customers" />
        <StatCard
          label="Overdue"
          icon="alert"
          tone="red"
          value={money(live.filter((r) => r.info.status === "OVERDUE").reduce((s, r) => s + r.info.balance, 0))}
          hint={`${count("OVERDUE")} invoices past due date`}
        />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <FilterPills<Filter> value={filter} onChange={setFilter} options={(["ALL", "UNPAID", "PARTIAL", "PAID", "OVERDUE", "VOID"] as Filter[]).map((s) => ({ value: s, label: s, count: count(s) }))} />
          <div className="flex gap-2 lg:w-[440px]">
            <select className={cls(inputCls, "w-44")} value={billing} onChange={(e) => setBilling(e.target.value as "ALL" | BillingModel)}>
              <option value="ALL">All Billing Models</option>
              {Object.keys(BILLING_LABEL).map((b) => (
                <option key={b} value={b}>
                  {b.replace("_", " ")}
                </option>
              ))}
            </select>
            <SearchBox value={q} onChange={setQ} placeholder="Search invoices..." />
          </div>
        </div>

        {list.length === 0 ? (
          <EmptyState icon="receipt" title="No invoices found matching your criteria." hint="Convert an accepted quotation, or create a direct invoice / cash memo." />
        ) : (
          <Table head={["Invoice #", "Customer", "Issue & Due Date", "Total (৳)", "Paid", "Balance Due (৳)", "Status", "Actions"]}>
            {paged.shown.map(({ inv, info }) => (
              <tr key={inv.id} onClick={(e) => !(e.target as HTMLElement).closest("button,a,input,select") && setView(inv.id)} className={cls("hover:bg-slate-800/30 cursor-pointer", inv.voided && "opacity-50")}>
                <td className={tdCls}>
                  <button onClick={() => setView(inv.id)} className="font-mono text-xs font-bold text-emerald-300 hover:underline">
                    {inv.number}
                  </button>
                  <div className="text-[10px] text-slate-500 mt-0.5">{inv.billingModel.replace("_", " ")}</div>
                </td>
                <td className={cls(tdCls, "text-xs")}>
                  <div className="text-slate-200 font-semibold">{customerName(db, inv.customerId)}</div>
                  {inv.subject && <div className="text-slate-500 truncate max-w-[200px]">{inv.subject}</div>}
                </td>
                <td className={cls(tdCls, "text-[11px] text-slate-400 font-mono whitespace-nowrap")}>
                  <div>Issued: {prettyDate(inv.date)}</div>
                  <div className={info.status === "OVERDUE" ? "text-red-400" : ""}>
                    Due: {prettyDate(inv.dueDate)}
                    {info.status === "OVERDUE" && ` (${info.daysOverdue}d)`}
                  </div>
                </td>
                <td className={cls(tdCls, "font-mono font-bold text-white whitespace-nowrap")}>{money(info.totals.grandTotal)}</td>
                <td className={cls(tdCls, "font-mono text-xs text-emerald-300 whitespace-nowrap")}>
                  {money(info.paid)}
                  {info.pending > 0 && <div className="text-amber-300 text-[10px]">+{money(info.pending)} pending</div>}
                  {info.credited > 0 && <div className="text-indigo-300 text-[10px]">Credited: −{money(info.credited)}</div>}
                </td>
                <td className={cls(tdCls, "font-mono font-bold whitespace-nowrap", info.balance > 0 ? "text-red-300" : "text-slate-500")}>{money(info.balance)}</td>
                <td className={tdCls}>
                  <Badge status={info.status} />
                </td>
                <td className={tdCls}>
                  <div className="flex flex-wrap gap-1">
                    <IconBtn icon="eye" title="View / Print" onClick={() => setView(inv.id)} />
                    {info.balance > 0 && !inv.voided && <IconBtn icon="card" title="Collect payment" tone="emerald" onClick={() => setPay(inv.id)} />}
                    {canEdit(inv, info.paid + info.pending + info.credited) && <IconBtn icon="edit" title="Edit (only before any payment)" tone="amber" onClick={() => setForm({ invoice: inv })} />}
                    {!inv.voided && <IconBtn icon="undo" title="Return goods / create credit note" tone="indigo" onClick={() => setCn(inv.id)} />}
                    {!inv.voided && (me.role === "OWNER" || me.role === "MANAGER") && (
                      <IconBtn
                        icon="x"
                        title="Void invoice"
                        tone="red"
                        onClick={async () => {
                          if (!(await confirmDialog(`Payments allocated to it become customer advance.`, { title: `Void ${inv.number}?`, confirmLabel: "Void invoice", danger: true }))) return;
                          voidInvoice(inv.id);
                          toast(`${inv.number} voided`, "success");
                        }}
                      />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
        {paged.footer}
      </div>

      {form && <DocumentForm mode="INVOICE" invoice={form.invoice} onClose={() => setForm(null)} onSaved={(id) => id && setView(id)} />}
      {pay !== null && <PaymentForm invoiceId={pay || undefined} onClose={() => setPay(null)} />}
      {cn && <CreditNoteForm invoiceId={cn} onClose={() => setCn(null)} />}
      {viewing && (
        <InvoiceViewer
          inv={viewing}
          onClose={() => setView(null)}
          actions={
            !viewing.voided &&
            invoiceInfo(db, viewing).balance > 0 && (
              <button
                onClick={() => {
                  setPay(viewing.id);
                  setView(null);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400">
                Collect Payment
              </button>
            )
          }
        />
      )}
    </div>
  );
}
