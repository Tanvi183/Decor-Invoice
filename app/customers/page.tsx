"use client";


import { confirmDialog, toast } from "@/components/dialogs";
import { useState } from "react";
import { useHandoff } from "@/lib/handoff";
import { Badge, Btn, EmptyState, IconBtn, PageHeader, SearchBox, usePaged } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { CustomerForm } from "@/components/CustomerForm";
import { DocViewer, whatsappLink } from "@/components/DocSheet";
import { PaymentForm } from "@/components/PaymentForm";
import { creditNoteTotal, customerAdvance, customerDue, docTotals, useStore } from "@/lib/store";
import { money, prettyDate, round2, tk } from "@/lib/format";
import type { Customer } from "@/lib/types";

export default function CustomersPage() {
  const { db, deleteCustomer } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<"ALL" | Customer["category"]>("ALL");
  const [form, setForm] = useState<{ c?: Customer } | null>(null);
  const [statement, setStatement] = useState<string | null>(null);
  const [pay, setPay] = useState<string | null>(null);

  const list = db.customers.filter((c) => {
    if (cat !== "ALL" && c.category !== cat) return false;
    return !q || `${c.name} ${c.phone} ${c.bin} ${c.address} ${c.email}`.toLowerCase().includes(q.toLowerCase());
  });
  const stmtCustomer = statement ? db.customers.find((c) => c.id === statement) : undefined;

  const paged = usePaged(list);
  useHandoff("customers", (h) => {
    if (h.search !== undefined) setQ(h.search);
    if (h.open === "CUST") setForm({});
  });

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Customer Directory & Credit" pill={`${db.customers.length} Accounts`} subtitle="Retail buyers, corporate clients with BIN, interior designers and dealers">
        <Btn variant="amber" icon="plus" onClick={() => setForm({})}>
          Add New Customer
        </Btn>
      </PageHeader>

      <div className="flex flex-col sm:flex-row gap-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search by name, phone, VAT BIN, address..." />
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "RETAIL", "CORPORATE", "DESIGNER", "DEALER"] as const).map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold tracking-wider ${cat === c ? "bg-amber-500 text-slate-950" : "bg-slate-800/80 text-slate-300 border border-slate-700/60 hover:text-white"}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState icon="users" title="No customers found" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {paged.shown.map((c) => {
            const due = customerDue(db, c.id);
            const adv = customerAdvance(db, c.id);
            const overLimit = c.creditLimit > 0 && due > c.creditLimit;
            return (
              <div key={c.id} className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3 hover:border-slate-700 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{c.name}</p>
                    <p className="text-xs text-slate-400 font-mono flex items-center gap-1">
                      <Icon name="phone" size={11} /> {c.phone}
                    </p>
                  </div>
                  <Badge status={c.category === "RETAIL" ? "DRAFT" : c.category === "CORPORATE" ? "PROFORMA" : "QUOTATION"} label={c.category} />
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  {c.address || "—"}
                  {c.bin && ` • BIN ${c.bin}`}
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-950/50 rounded-lg p-2 border border-slate-800">
                    <p className="text-[10px] uppercase font-bold text-slate-500">Outstanding Due</p>
                    <p className={`font-mono font-bold ${due > 0 ? "text-red-300" : "text-slate-300"}`}>{money(due)}</p>
                  </div>
                  <div className="bg-slate-950/50 rounded-lg p-2 border border-slate-800">
                    <p className="text-[10px] uppercase font-bold text-slate-500">Credit Limit</p>
                    <p className={`font-mono font-bold ${overLimit ? "text-red-400" : "text-slate-300"}`}>{c.creditLimit ? money(c.creditLimit) : "Cash Only"}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Terms: {c.termsDays}d</span>
                  {adv > 0 && <span className="text-emerald-300 font-mono">Advance: {money(adv)}</span>}
                  {overLimit && <span className="text-red-400 font-bold">Over limit!</span>}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Btn size="sm" icon="file-text" onClick={() => setStatement(c.id)}>
                    Statement
                  </Btn>
                  {due > 0 && (
                    <Btn size="sm" variant="emerald" icon="card" onClick={() => setPay(c.id)}>
                      Collect
                    </Btn>
                  )}
                  {due > 0 && c.phone && (
                    <Btn
                      size="sm"
                      icon="whatsapp"
                      onClick={() =>
                        window.open(
                          whatsappLink(c.phone, `Dear ${c.name},\nThis is a friendly reminder from ${db.settings.shopName} that ৳ ${due.toLocaleString("en-US")} is outstanding on your account.\n${db.settings.mfsNumbers ? `bKash/Nagad: ${db.settings.mfsNumbers}\n` : ""}${db.settings.bankAccNo ? `Bank: ${db.settings.bankName} A/C ${db.settings.bankAccNo}\n` : ""}Thank you!`),
                          "_blank",
                        )
                      }
                    >
                      Remind
                    </Btn>
                  )}
                  <div className="ml-auto flex gap-1">
                    <IconBtn icon="edit" title="Edit" tone="amber" onClick={() => setForm({ c })} />
                    {c.id !== "c-walkin" && (
                      <IconBtn
                        icon="trash"
                        title="Delete"
                        tone="red"
                        onClick={async () => {
                          if (!(await confirmDialog(`Delete ${c.name}? This cannot be undone.`, { title: "Delete customer", confirmLabel: "Delete", danger: true }))) return;
                          const err = deleteCustomer(c.id);
                          if (err) toast(err, "error");
                          else toast(`${c.name} deleted`, "success");
                        }}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {paged.footer}

      {form && <CustomerForm initial={form.c} onClose={() => setForm(null)} />}
      {pay && <PaymentForm customerId={pay} onClose={() => setPay(null)} />}
      {stmtCustomer && <Statement c={stmtCustomer} onClose={() => setStatement(null)} />}
    </div>
  );
}

function Statement({ c, onClose }: { c: Customer; onClose: () => void }) {
  const { db, today } = useStore();
  type Entry = { date: string; ref: string; text: string; debit: number; credit: number };
  const entries: Entry[] = [
    ...db.invoices.filter((i) => i.customerId === c.id && !i.voided).map((i) => ({ date: i.date, ref: i.number, text: `Invoice${i.subject ? " — " + i.subject : ""}`, debit: docTotals(i).grandTotal, credit: 0 })),
    ...db.payments.filter((p) => p.customerId === c.id && p.status === "CLEARED").map((p) => ({ date: p.date, ref: p.number, text: `Payment (${p.method.replace("_", " ")})`, debit: 0, credit: p.amount })),
    ...db.creditNotes.filter((n) => n.customerId === c.id).map((n) => ({ date: n.date, ref: n.number, text: `Credit Note — ${n.reason}`, debit: 0, credit: creditNoteTotal(n) })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const balances = entries.reduce<number[]>((acc, e) => [...acc, round2((acc.at(-1) ?? 0) + e.debit - e.credit)], []);
  const totalDebit = entries.reduce((s, e) => s + e.debit, 0);
  const totalCredit = entries.reduce((s, e) => s + e.credit, 0);
  const net = round2(totalDebit - totalCredit);

  return (
    <DocViewer
      open
      onClose={onClose}
      phone={c.phone}
      shareText={`${db.settings.shopName} — Statement of Account\n${c.name}\nTotal Invoiced: ৳ ${totalDebit.toLocaleString("en-US")}\nTotal Settled: ৳ ${totalCredit.toLocaleString("en-US")}\nNet Outstanding: ৳ ${net.toLocaleString("en-US")}`}
      sheet={{
        docTitle: "Statement of Account",
        number: `SOA-${c.phone.replace(/\D/g, "").slice(-6) || c.id}`,
        date: today,
        meta: [{ label: "As of Date", value: prettyDate(today) }],
        customer: c,
        summary: [],
        signLabels: ["Customer", "Accounts"],
        body: (
          <table className="w-full mt-4 border-collapse border border-slate-700 text-xs">
            <thead>
              <tr className="border-b border-slate-700 font-bold">
                {["Date", "Ref", "Details", "Debit (৳)", "Credit (৳)", "Balance (৳)"].map((h) => (
                  <th key={h} className="border-r border-slate-700 py-2 px-2 text-left last:border-r-0">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-slate-500">
                    No recorded transactions for this customer yet.
                  </td>
                </tr>
              )}
              {entries.map((e, i) => {
                return (
                  <tr key={i} className="border-b border-slate-700 h-8">
                    <td className="border-r border-slate-700 px-2 font-mono">{prettyDate(e.date)}</td>
                    <td className="border-r border-slate-700 px-2 font-mono">{e.ref}</td>
                    <td className="border-r border-slate-700 px-2">{e.text}</td>
                    <td className="border-r border-slate-700 px-2 text-right">{e.debit ? tk(e.debit) : ""}</td>
                    <td className="border-r border-slate-700 px-2 text-right">{e.credit ? tk(e.credit) : ""}</td>
                    <td className="px-2 text-right font-semibold">{tk(balances[i])}</td>
                  </tr>
                );
              })}
              <tr className="font-bold h-9">
                <td colSpan={3} className="border-r border-slate-700 px-2 text-right">
                  Totals
                </td>
                <td className="border-r border-slate-700 px-2 text-right">{tk(totalDebit)}</td>
                <td className="border-r border-slate-700 px-2 text-right">{tk(totalCredit)}</td>
                <td className={`px-2 text-right ${net > 0 ? "text-red-700" : ""}`}>{net < 0 ? `${tk(-net)} advance` : tk(net)}</td>
              </tr>
            </tbody>
          </table>
        ),
      }}
    />
  );
}
