"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Btn, EmptyState, Panel, PageHeader, StatCard } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { DocumentForm } from "@/components/DocumentForm";
import { PaymentForm } from "@/components/PaymentForm";
import { CreditNoteForm } from "@/components/CreditNoteForm";
import { InvoiceViewer, QuotationViewer } from "@/components/viewers";
import { customerName, docTotals, invoiceInfo, useStore } from "@/lib/store";
import { daysBetween, money, prettyDate } from "@/lib/format";
import type { QuoteKind } from "@/lib/types";

export default function Dashboard() {
  const { db, me, fy, today } = useStore();
  const router = useRouter();
  const [form, setForm] = useState<QuoteKind | null>(null);
  const [pay, setPay] = useState(false);
  const [cn, setCn] = useState(false);
  const [viewQ, setViewQ] = useState<string | null>(null);
  const [viewI, setViewI] = useState<string | null>(null);

  const fyInvoices = db.invoices.filter((i) => !i.voided && i.date >= fy.start && i.date <= fy.end);
  const infos = db.invoices.filter((i) => !i.voided).map((i) => ({ inv: i, info: invoiceInfo(db, i, today) }));
  const sales = fyInvoices.reduce((s, i) => s + docTotals(i).grandTotal, 0);
  const collections = db.payments.filter((p) => p.status === "CLEARED" && p.date >= fy.start && p.date <= fy.end).reduce((s, p) => s + p.amount, 0);
  const receivable = infos.reduce((s, x) => s + x.info.balance, 0);
  const overdue = infos.filter((x) => x.info.status === "OVERDUE");
  const overdueAmt = overdue.reduce((s, x) => s + x.info.balance, 0);

  const monthKey = today.slice(0, 7);
  const monthSales = db.invoices.filter((i) => !i.voided && i.date.startsWith(monthKey)).reduce((s, i) => s + docTotals(i).grandTotal, 0);
  const openQuotes = db.quotations.filter((q) => q.status !== "CONVERTED" && q.status !== "REJECTED");
  const pipeline = openQuotes.reduce((s, q) => s + docTotals(q).grandTotal, 0);
  const won = db.quotations.filter((q) => q.status === "CONVERTED" || q.status === "ACCEPTED").length;
  const decided = db.quotations.filter((q) => ["CONVERTED", "ACCEPTED", "REJECTED"].includes(q.status)).length;

  const followUps = [
    ...db.quotations
      .filter((q) => q.status === "PENDING_APPROVAL")
      .map((q) => ({ key: q.id, tone: "orange", text: `${q.number} needs discount approval`, sub: customerName(db, q.customerId), href: "/quotations" })),
    ...overdue.map((x) => ({ key: x.inv.id, tone: "red", text: `${x.inv.number} overdue ${x.info.daysOverdue}d — ${money(x.info.balance)}`, sub: customerName(db, x.inv.customerId), href: "/invoices" })),
    ...db.quotations
      .filter((q) => (q.status === "SENT" || q.status === "DRAFT") && daysBetween(today, q.validUntil) >= 0 && daysBetween(today, q.validUntil) <= 3)
      .map((q) => ({ key: q.id + "e", tone: "amber", text: `${q.number} expires ${prettyDate(q.validUntil)} — follow up`, sub: customerName(db, q.customerId), href: "/quotations" })),
    ...db.payments
      .filter((p) => p.status === "PENDING")
      .map((p) => ({ key: p.id, tone: "sky", text: `Cheque ${p.number} pending clearance — ${money(p.amount)}`, sub: customerName(db, p.customerId), href: "/payments" })),
  ];

  const unconfigured = db.settings.shopName === "My Shop";
  const viewingQ = viewQ ? db.quotations.find((q) => q.id === viewQ) : undefined;
  const viewingI = viewI ? db.invoices.find((i) => i.id === viewI) : undefined;

  return (
    <div className="space-y-8 pb-12">
      {unconfigured && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
              <Icon name="settings" size={18} />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-200">Set up your shop first</p>
              <p className="text-xs text-amber-100/70">Add your shop name, logo, address, phone, bank account and signatory. They print on every quotation & invoice.</p>
            </div>
          </div>
          <Btn variant="amber" icon="arrow-right" onClick={() => router.push("/settings")}>
            Open Settings
          </Btn>
        </div>
      )}

      <PageHeader
        title={db.settings.shopName}
        pill="Operations Center"
        subtitle={
          <>
            Logged in as <strong className="text-white">{me.name}</strong> ({me.title}). Fiscal Year: <strong className="text-amber-400 font-mono">{fy.label} ({fy.code})</strong>.
          </>
        }
      >
        <Btn variant="amber" icon="plus" onClick={() => setForm("QUOTATION")}>
          New Estimate (QT)
        </Btn>
        <Btn variant="indigo" icon="file-text" onClick={() => setForm("PROFORMA")}>
          New Proforma (PI)
        </Btn>
        <Btn variant="emerald" icon="card" onClick={() => setPay(true)}>
          Record Payment
        </Btn>
        <Btn icon="calculator" iconClass="text-amber-400" onClick={() => router.push("/estimator")} className="px-3.5">
          Estimator
        </Btn>
        <Btn icon="undo" iconClass="text-indigo-400" onClick={() => setCn(true)} className="px-3.5">
          Return / CN
        </Btn>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Invoiced Sales (FY)" icon="receipt" tone="amber" value={money(sales)} hint={`${fyInvoices.length} issued invoices across retail & corporate`} />
        <StatCard label="Collections Received" icon="card" tone="emerald" value={money(collections)} hint="bKash, Bank transfers & cleared cash receipts" />
        <StatCard label="Receivables Dues" icon="clock" tone="indigo" value={money(receivable)} hint="Unpaid balances awaiting delivery / milestone" />
        <StatCard label="Overdue Past Due" icon="alert" tone="red" value={money(overdueAmt)} hint={`${overdue.length} invoices past due terms (needs followup)`} />
      </div>

      {/* NEW: pipeline strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MiniStat label="This Month's Sales" value={money(monthSales)} icon="chart" />
        <MiniStat label="Open Quotation Pipeline" value={money(pipeline)} sub={`${openQuotes.length} open estimates / PIs`} icon="layers" />
        <MiniStat label="Quote Win Rate" value={decided ? `${Math.round((won / decided) * 100)}%` : "—"} sub={`${won} won of ${decided} decided`} icon="check" />
      </div>

      {followUps.length > 0 && (
        <Panel title="Today's Follow-ups" subtitle="Approvals, overdue dues, expiring quotes & pending cheques" icon="alert" tone="red">
          <div className="grid md:grid-cols-2 gap-2">
            {followUps.slice(0, 10).map((f) => (
              <Link key={f.key} href={f.href} className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/40 border border-slate-800 hover:border-slate-700 transition-colors">
                <span className={`w-2 h-2 rounded-full shrink-0 ${f.tone === "red" ? "bg-red-400" : f.tone === "orange" ? "bg-orange-400" : f.tone === "sky" ? "bg-sky-400" : "bg-amber-400"}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-200 truncate">{f.text}</p>
                  <p className="text-[11px] text-slate-500 truncate">{f.sub}</p>
                </div>
              </Link>
            ))}
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Panel
          title="Quotations & Proforma Invoices"
          subtitle="Estimates and Corporate Work-Orders"
          icon="file-text"
          action={
            <Link className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1" href="/quotations">
              View All ({db.quotations.length}) <Icon name="arrow-right" size={14} />
            </Link>
          }
        >
          <div className="space-y-3">
            {db.quotations.length === 0 ? (
              <EmptyState title="No active quotations yet" hint='Click "+ New Estimate (QT)" above to generate a client quotation or work order.' />
            ) : (
              db.quotations.slice(0, 6).map((q) => (
                <button key={q.id} onClick={() => setViewQ(q.id)} className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/40 border border-slate-800 hover:border-slate-700 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-300">{q.number}</span>
                      <Badge status={q.status} />
                    </div>
                    <p className="text-xs text-slate-300 truncate mt-0.5">
                      {customerName(db, q.customerId)}
                      {q.subject && <span className="text-slate-500"> • {q.subject}</span>}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-white whitespace-nowrap">{money(docTotals(q).grandTotal)}</span>
                </button>
              ))
            )}
          </div>
        </Panel>
        <Panel
          title="Invoices & Collections"
          subtitle="Track milestones, payments & dues"
          icon="receipt"
          tone="emerald"
          action={
            <Link className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1" href="/invoices">
              View All ({db.invoices.length}) <Icon name="arrow-right" size={14} />
            </Link>
          }
        >
          <div className="space-y-3">
            {db.invoices.length === 0 ? (
              <EmptyState icon="receipt" title="No invoices issued yet" hint="Accepted estimates or corporate orders convert directly to official invoices here." />
            ) : (
              infos.slice(0, 6).map(({ inv, info }) => (
                <button key={inv.id} onClick={() => setViewI(inv.id)} className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/40 border border-slate-800 hover:border-slate-700 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-emerald-300">{inv.number}</span>
                      <Badge status={info.status} />
                    </div>
                    <p className="text-xs text-slate-300 truncate mt-0.5">{customerName(db, inv.customerId)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-bold text-white whitespace-nowrap">{money(info.totals.grandTotal)}</p>
                    {info.balance > 0 && <p className="font-mono text-[11px] text-red-300">Due {money(info.balance)}</p>}
                  </div>
                </button>
              ))
            )}
          </div>
        </Panel>
      </div>

      {db.activity.length > 0 && (
        <Panel title="Recent Activity" subtitle="Audit trail of who did what" icon="history" tone="indigo">
          <ul className="space-y-1.5 text-xs">
            {db.activity.slice(0, 8).map((a) => (
              <li key={a.id} className="flex justify-between gap-3 text-slate-400">
                <span>
                  <b className="text-slate-200">{a.user}</b> — {a.text}
                </span>
                <span className="font-mono text-slate-500 whitespace-nowrap">{a.at.slice(0, 16).replace("T", " ")}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {form && <DocumentForm mode="QUOTE" kind={form} onClose={() => setForm(null)} onSaved={(id) => id && setViewQ(id)} />}
      {pay && <PaymentForm onClose={() => setPay(false)} />}
      {cn && <CreditNoteForm onClose={() => setCn(false)} />}
      {viewingQ && <QuotationViewer q={viewingQ} onClose={() => setViewQ(null)} />}
      {viewingI && <InvoiceViewer inv={viewingI} onClose={() => setViewI(null)} />}
    </div>
  );
}

function MiniStat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: string }) {
  return (
    <div className="flex items-center gap-3 bg-slate-900/60 border border-slate-800 rounded-2xl px-4 py-3">
      <div className="w-9 h-9 rounded-lg bg-slate-800 text-amber-400 flex items-center justify-center">
        <Icon name={icon} size={16} />
      </div>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="text-lg font-black font-mono text-white leading-tight">{value}</p>
        {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}
