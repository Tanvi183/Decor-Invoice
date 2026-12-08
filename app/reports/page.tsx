"use client";

import { useState } from "react";
import { Badge, Btn, Field, PageHeader, StatCard, Table, inputCls, tdCls } from "@/components/ui";
import { methodLabel } from "@/components/viewers";
import { creditNoteTotal, customerName, docTotals, invoiceInfo, useStore } from "@/lib/store";
import { cls, daysBetween, money, prettyDate, round2 } from "@/lib/format";

type Tab = "SALES" | "COLLECTION" | "AGING" | "VAT" | "PRODUCTS";

export default function ReportsPage() {
  const { db, fy, today } = useStore();
  const [tab, setTab] = useState<Tab>("SALES");
  const [from, setFrom] = useState(fy.start);
  const [to, setTo] = useState(today);

  const inRange = (d: string) => d >= from && d <= to;
  const invoices = db.invoices.filter((i) => !i.voided && inRange(i.date));
  const payments = db.payments.filter((p) => p.status !== "BOUNCED" && inRange(p.date));

  const printReport = () => {
    document.body.classList.add("print-page");
    window.print();
    setTimeout(() => document.body.classList.remove("print-page"), 500);
  };

  const exportCsv = (name: string, head: string[], rows: (string | number)[][]) => {
    const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `${name}-${from}-to-${to}.csv`;
    a.click();
  };

  /* ---- Sales register ---- */
  const salesRows = invoices.map((i) => ({ i, t: docTotals(i) }));
  const gross = salesRows.reduce((s, r) => s + r.t.grandTotal, 0);
  const vat = salesRows.reduce((s, r) => s + r.t.vat, 0);

  /* ---- Aging ---- */
  const open = db.invoices
    .filter((i) => !i.voided)
    .map((i) => ({ i, info: invoiceInfo(db, i, today) }))
    .filter((x) => x.info.balance > 0);
  const bucket = (d: number) => (d <= 0 ? "Current (Not Overdue)" : d <= 30 ? "1 – 30 Days" : d <= 60 ? "31 – 60 Days" : d <= 90 ? "61 – 90 Days" : "90+ Days Critical");
  const buckets = ["Current (Not Overdue)", "1 – 30 Days", "31 – 60 Days", "61 – 90 Days", "90+ Days Critical"].map((b) => ({
    b,
    amt: round2(open.filter((x) => bucket(x.info.daysOverdue) === b).reduce((s, x) => s + x.info.balance, 0)),
  }));

  /* ---- VAT ---- */
  const vatGroups = [0, 5, 7.5, 10, 15]
    .map((rate) => {
      const rs = salesRows.filter((r) => r.i.vatRate === rate);
      return { rate, taxable: round2(rs.reduce((s, r) => s + r.t.taxable, 0)), vat: round2(rs.reduce((s, r) => s + r.t.vat, 0)), count: rs.length };
    })
    .filter((g) => g.count);

  /* ---- Product-wise sales ---- */
  const prodMap = new Map<string, { name: string; qty: number; unit: string; amount: number }>();
  for (const i of invoices)
    for (const l of i.items) {
      const key = l.productId ?? `custom:${l.description}`;
      const cur = prodMap.get(key) ?? { name: l.description, qty: 0, unit: l.unit, amount: 0 };
      cur.qty += l.quantity;
      cur.amount += l.quantity * l.unitPrice - (l.lineDiscount || 0);
      prodMap.set(key, cur);
    }
  const prodRows = [...prodMap.values()].sort((a, b) => b.amount - a.amount);
  const returns = db.creditNotes.filter((c) => inRange(c.date)).reduce((s, c) => s + creditNoteTotal(c), 0);

  const TABS: [Tab, string][] = [
    ["SALES", "Sales Register"],
    ["COLLECTION", "Collection Report"],
    ["AGING", "Receivables Aging"],
    ["VAT", "VAT (Mushak) Summary"],
    ["PRODUCTS", "Product-wise Sales"],
  ];

  return (
    <div className="space-y-6 pb-12">
      <div className="print:hidden">
        <PageHeader title="Financial & Tax Reports" pill="Mushak & Audit Ready" subtitle="Sales register, payment collections, receivables aging, VAT summaries and best-selling products">
          <Btn variant="amber" icon="printer" onClick={printReport}>
            Print Report
          </Btn>
        </PageHeader>
      </div>

      <div className="flex flex-col lg:flex-row gap-3 lg:items-end justify-between print:hidden">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map(([t, l]) => (
            <button key={t} onClick={() => setTab(t)} className={cls("px-3.5 py-2 rounded-lg text-xs font-bold", tab === t ? "bg-amber-500 text-slate-950" : "bg-slate-800/80 text-slate-300 border border-slate-700/60 hover:text-white")}>
              {l}
            </button>
          ))}
        </div>
        {tab !== "AGING" && (
          <div className="flex gap-2 items-end">
            <Field label="From">
              <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To">
              <input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
        )}
      </div>

      <div className="print-dark-fix space-y-5">
        <div className="hidden print:block">
          <h1 className="text-xl font-black">{db.settings.shopName} — {TABS.find((t) => t[0] === tab)?.[1]}</h1>
          <p className="text-xs">
            {tab === "AGING" ? `As of ${prettyDate(today)}` : `Period: ${prettyDate(from)} to ${prettyDate(to)}`}
            {db.settings.vatBin && ` • BIN: ${db.settings.vatBin}`}
          </p>
        </div>

        {tab === "SALES" && (
          <>
            <div className="grid sm:grid-cols-4 gap-4">
              <StatCard label="Total Invoiced Gross" icon="receipt" value={money(gross)} />
              <StatCard label="Total Output VAT" icon="file-text" tone="indigo" value={money(vat)} />
              <StatCard label="Returns (Credit Notes)" icon="undo" tone="red" value={money(returns)} />
              <StatCard label="Total Tax Invoices" icon="layers" tone="emerald" value={String(invoices.length)} />
            </div>
            <ExportBtn onClick={() => exportCsv("sales-register", ["Invoice #", "Date", "Customer", "Billing", "Taxable", "VAT", "Grand Total"], salesRows.map((r) => [r.i.number, r.i.date, customerName(db, r.i.customerId), r.i.billingModel, r.t.taxable, r.t.vat, r.t.grandTotal]))} />
            <Table head={["Invoice #", "Date", "Customer", "Category / Billing", "Taxable Amount", "Output VAT", "Grand Total (৳)"]}>
              {salesRows.map(({ i, t }) => (
                <tr key={i.id}>
                  <td className={cls(tdCls, "font-mono text-xs text-emerald-300")}>{i.number}</td>
                  <td className={cls(tdCls, "font-mono text-xs text-slate-400")}>{prettyDate(i.date)}</td>
                  <td className={cls(tdCls, "text-xs text-slate-200")}>{customerName(db, i.customerId)}</td>
                  <td className={cls(tdCls, "text-[11px] text-slate-400")}>{(db.customers.find((c) => c.id === i.customerId)?.category ?? "RETAIL") + " / " + i.billingModel.replace("_", " ")}</td>
                  <td className={cls(tdCls, "font-mono text-xs")}>{money(t.taxable)}</td>
                  <td className={cls(tdCls, "font-mono text-xs")}>{money(t.vat)}</td>
                  <td className={cls(tdCls, "font-mono font-bold text-white")}>{money(t.grandTotal)}</td>
                </tr>
              ))}
              <TotalRow cols={7} label="Total" value={money(gross)} />
            </Table>
          </>
        )}

        {tab === "COLLECTION" && (
          <>
            <div className="grid sm:grid-cols-3 gap-4">
              <StatCard label="Total Collected" icon="card" tone="emerald" value={money(payments.filter((p) => p.status === "CLEARED").reduce((s, p) => s + p.amount, 0))} />
              <StatCard label="Pending Cheques" icon="clock" tone="amber" value={money(payments.filter((p) => p.status === "PENDING").reduce((s, p) => s + p.amount, 0))} />
              <StatCard label="Receipts" icon="file-text" tone="indigo" value={String(payments.length)} />
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(
                payments.filter((p) => p.status === "CLEARED").reduce<Record<string, number>>((m, p) => ((m[p.method] = (m[p.method] ?? 0) + p.amount), m), {}),
              ).map(([m, v]) => (
                <span key={m} className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-300">
                  {methodLabel(m)}: <b className="font-mono text-white">{money(v)}</b>
                </span>
              ))}
            </div>
            <ExportBtn onClick={() => exportCsv("collections", ["Receipt #", "Date", "Customer", "Method", "Ref", "Amount", "Status"], payments.map((p) => [p.number, p.date, customerName(db, p.customerId), p.method, p.reference, p.amount, p.status]))} />
            <Table head={["Receipt #", "Date", "Customer", "Method", "Trx / Cheque Ref", "Amount (৳)", "Status"]}>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className={cls(tdCls, "font-mono text-xs text-emerald-300")}>{p.number}</td>
                  <td className={cls(tdCls, "font-mono text-xs text-slate-400")}>{prettyDate(p.date)}</td>
                  <td className={cls(tdCls, "text-xs text-slate-200")}>{customerName(db, p.customerId)}</td>
                  <td className={cls(tdCls, "text-xs")}>{methodLabel(p.method)}</td>
                  <td className={cls(tdCls, "font-mono text-[11px] text-slate-400")}>{p.reference || "—"}</td>
                  <td className={cls(tdCls, "font-mono font-bold text-white")}>{money(p.amount)}</td>
                  <td className={tdCls}>
                    <Badge status={p.status} />
                  </td>
                </tr>
              ))}
            </Table>
          </>
        )}

        {tab === "AGING" && (
          <>
            <div className="grid sm:grid-cols-5 gap-3">
              {buckets.map((b, i) => (
                <div key={b.b} className={cls("rounded-2xl p-4 border", i === 0 ? "bg-slate-900 border-slate-800" : i < 3 ? "bg-amber-500/5 border-amber-500/20" : "bg-red-500/5 border-red-500/30")}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{b.b}</p>
                  <p className={cls("text-lg font-black font-mono", i === 0 ? "text-white" : i < 3 ? "text-amber-300" : "text-red-400")}>{money(b.amt)}</p>
                </div>
              ))}
            </div>
            <ExportBtn onClick={() => exportCsv("receivables-aging", ["Invoice #", "Customer", "Issue Date", "Due Date", "Days Overdue", "Bucket", "Balance"], open.map((x) => [x.i.number, customerName(db, x.i.customerId), x.i.date, x.i.dueDate, x.info.daysOverdue, bucket(x.info.daysOverdue), x.info.balance]))} />
            <Table head={["Invoice #", "Customer", "Issue Date", "Due Date", "Days Overdue", "Aging Bucket", "Balance Due (৳)"]}>
              {open
                .sort((a, b) => b.info.daysOverdue - a.info.daysOverdue)
                .map(({ i, info }) => (
                  <tr key={i.id}>
                    <td className={cls(tdCls, "font-mono text-xs text-emerald-300")}>{i.number}</td>
                    <td className={cls(tdCls, "text-xs text-slate-200")}>{customerName(db, i.customerId)}</td>
                    <td className={cls(tdCls, "font-mono text-xs text-slate-400")}>{prettyDate(i.date)}</td>
                    <td className={cls(tdCls, "font-mono text-xs text-slate-400")}>{prettyDate(i.dueDate)}</td>
                    <td className={cls(tdCls, "font-mono text-xs", info.daysOverdue > 0 ? "text-red-400" : "text-slate-500")}>{Math.max(0, daysBetween(i.dueDate, today))}d</td>
                    <td className={cls(tdCls, "text-xs text-slate-300")}>{bucket(info.daysOverdue)}</td>
                    <td className={cls(tdCls, "font-mono font-bold text-red-300")}>{money(info.balance)}</td>
                  </tr>
                ))}
              <TotalRow cols={7} label="Total Receivable" value={money(open.reduce((s, x) => s + x.info.balance, 0))} />
            </Table>
          </>
        )}

        {tab === "VAT" && (
          <>
            <p className="text-xs text-slate-400">Bangladesh VAT (Mushak) rate summary{db.settings.vatBin ? ` • Government BIN: ${db.settings.vatBin}` : " • add your BIN in Settings"} • Rates: 0% Exempt / Ex-Tax, 5%, 7.5% Retail/Trading, 10%, 15% Standard</p>
            <Table head={["VAT Rate Description", "Rate (%)", "Invoices", "Taxable Turnover (৳)", "Output VAT Payable (৳)"]}>
              {vatGroups.map((g) => (
                <tr key={g.rate}>
                  <td className={cls(tdCls, "text-xs text-slate-200")}>{g.rate === 0 ? "Zero-Rated / Ex-Tax / Exempt" : g.rate === 15 ? "Standard Rate (Imported Goods / Services)" : g.rate === 7.5 ? "Reduced Rate (Retail / Trading)" : "Reduced Rate"}</td>
                  <td className={cls(tdCls, "font-mono text-xs")}>{g.rate}%</td>
                  <td className={cls(tdCls, "font-mono text-xs")}>{g.count}</td>
                  <td className={cls(tdCls, "font-mono text-xs")}>{money(g.taxable)}</td>
                  <td className={cls(tdCls, "font-mono font-bold text-white")}>{money(g.vat)}</td>
                </tr>
              ))}
              <TotalRow cols={5} label="Total Output VAT" value={money(vat)} />
            </Table>
          </>
        )}

        {tab === "PRODUCTS" && (
          <>
            <ExportBtn onClick={() => exportCsv("product-sales", ["Item", "Qty", "Unit", "Amount"], prodRows.map((r) => [r.name, r.qty, r.unit, round2(r.amount)]))} />
            <Table head={["#", "Product / Item", "Quantity Sold", "Sales Amount (৳)", "Share"]}>
              {prodRows.map((r, idx) => {
                const share = gross ? (r.amount / salesRows.reduce((s, x) => s + x.t.subtotal - x.t.lineDiscounts, 0)) * 100 : 0;
                return (
                  <tr key={r.name + idx}>
                    <td className={cls(tdCls, "font-mono text-xs text-slate-500")}>{idx + 1}</td>
                    <td className={cls(tdCls, "text-xs text-slate-200")}>{r.name}</td>
                    <td className={cls(tdCls, "font-mono text-xs")}>
                      {round2(r.qty)} {r.unit.toLowerCase()}
                    </td>
                    <td className={cls(tdCls, "font-mono font-bold text-white")}>{money(r.amount)}</td>
                    <td className={tdCls}>
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full bg-amber-500" style={{ width: `${Math.min(100, share)}%` }} />
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">{share.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </Table>
          </>
        )}
      </div>
    </div>
  );
}

function ExportBtn({ onClick }: { onClick: () => void }) {
  return (
    <div className="flex justify-end print:hidden">
      <Btn size="sm" icon="download" iconClass="text-amber-400" onClick={onClick}>
        Export CSV (Excel)
      </Btn>
    </div>
  );
}

function TotalRow({ cols, label, value }: { cols: number; label: string; value: string }) {
  return (
    <tr className="bg-slate-950/60">
      <td colSpan={cols - 1} className={cls(tdCls, "text-right text-xs font-bold text-slate-300")}>
        {label}
      </td>
      <td className={cls(tdCls, "font-mono font-black text-amber-400")}>{value}</td>
    </tr>
  );
}
