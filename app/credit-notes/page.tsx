"use client";

import { useState } from "react";
import { Btn, EmptyState, IconBtn, PageHeader, SearchBox, StatCard, Table, tdCls } from "@/components/ui";
import { CreditNoteForm } from "@/components/CreditNoteForm";
import { CreditNoteViewer } from "@/components/viewers";
import { creditNoteTotal, customerName, useStore } from "@/lib/store";
import { cls, money, prettyDate } from "@/lib/format";

export default function CreditNotesPage() {
  const { db } = useStore();
  const [form, setForm] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const list = db.creditNotes.filter((c) => !q || `${c.number} ${customerName(db, c.customerId)} ${c.reason}`.toLowerCase().includes(q.toLowerCase()));
  const total = db.creditNotes.reduce((s, c) => s + creditNoteTotal(c), 0);
  const viewing = view ? db.creditNotes.find((c) => c.id === view) : undefined;

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Credit Notes & Returns" pill={`${db.creditNotes.length} Notes`} subtitle="After-sales returns, damaged goods, price corrections — with return-window & restocking-fee rules">
        <Btn variant="indigo" icon="undo" onClick={() => setForm(true)}>
          Return / CN
        </Btn>
      </PageHeader>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard label="Total Credited" icon="undo" tone="indigo" value={money(total)} hint="Reduces invoice balances or becomes customer advance" />
        <StatCard label="Credit Notes Issued" icon="file-text" tone="amber" value={String(db.creditNotes.length)} hint="Gap-free CN numbering per fiscal year" />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search credit notes..." />
        {list.length === 0 ? (
          <EmptyState icon="undo" title="No credit notes yet" hint="Returns are created against an issued invoice." />
        ) : (
          <Table head={["CN #", "Date", "Customer", "Invoice", "Reason", "Credit (৳)", ""]}>
            {list.map((c) => (
              <tr key={c.id} className="hover:bg-slate-800/30">
                <td className={tdCls}>
                  <button onClick={() => setView(c.id)} className="font-mono text-xs font-bold text-indigo-300 hover:underline">
                    {c.number}
                  </button>
                </td>
                <td className={cls(tdCls, "font-mono text-xs text-slate-400")}>{prettyDate(c.date)}</td>
                <td className={cls(tdCls, "text-xs text-slate-200 font-semibold")}>{customerName(db, c.customerId)}</td>
                <td className={cls(tdCls, "font-mono text-xs text-slate-400")}>{db.invoices.find((i) => i.id === c.invoiceId)?.number}</td>
                <td className={cls(tdCls, "text-xs text-slate-400")}>{c.reason}</td>
                <td className={cls(tdCls, "font-mono font-bold text-white")}>{money(creditNoteTotal(c))}</td>
                <td className={tdCls}>
                  <IconBtn icon="printer" title="View / Print" onClick={() => setView(c.id)} />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </div>
      {form && <CreditNoteForm onClose={() => setForm(false)} onSaved={(id) => setView(id)} />}
      {viewing && <CreditNoteViewer cn={viewing} onClose={() => setView(null)} />}
    </div>
  );
}
