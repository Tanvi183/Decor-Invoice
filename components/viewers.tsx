"use client";

import type { ReactNode } from "react";
import { DocViewer, type SheetRow } from "./DocSheet";
import { creditNoteTotal, docTotals, invoiceInfo, useStore } from "@/lib/store";
import type { CreditNote, Invoice, LineItem, Payment, Quotation } from "@/lib/types";
import { amountInWords, prettyDate, round2, tk } from "@/lib/format";

const METHOD: Record<string, string> = {
  CASH: "Cash",
  BKASH: "bKash",
  NAGAD: "Nagad",
  ROCKET: "Rocket",
  BANK_TRANSFER: "Bank Transfer",
  CHEQUE: "Cheque",
  CARD: "Card",
};
export const methodLabel = (m: string) => METHOD[m] ?? m;

function totalRows(t: ReturnType<typeof docTotals>, vatRate: number): SheetRow[] {
  const rows: SheetRow[] = [];
  if (t.discountTotal > 0 || t.vat > 0) rows.push({ label: "Sub Total", value: tk(t.subtotal), tone: "normal" });
  if (t.discountTotal > 0) rows.push({ label: "Discount", value: `−${tk(t.discountTotal)}`, tone: "green" });
  if (t.vat > 0) rows.push({ label: `VAT (${vatRate}%)`, value: tk(t.vat), tone: "normal" });
  rows.push({ label: "Total Tk", value: tk(t.grandTotal), tone: "bold" });
  return rows;
}

/** Lines as printed: delivery charge appears as a "Transport cost" row, like the shop pad. */
function printLines(items: LineItem[], delivery: number): LineItem[] {
  return delivery > 0 ? [...items, { id: "transport", description: "Transport cost", quantity: 1, unit: "LUMP", unitPrice: delivery, lineDiscount: 0 }] : items;
}

function bankLine(s: ReturnType<typeof useStore>["db"]["settings"]) {
  const parts = [];
  if (s.bankName) parts.push(`Bank: ${s.bankName}${s.bankAccNo ? ` (A/C: ${s.bankAccNo}${s.bankAccName ? " - " + s.bankAccName : ""})` : ""}`);
  if (s.mfsNumbers) parts.push(`bKash/Nagad: ${s.mfsNumbers}`);
  if (s.phones) parts.push(`Phone: ${s.phones}`);
  return parts.join("\n");
}

export function QuotationViewer({ q, onClose, actions }: { q: Quotation; onClose: () => void; actions?: ReactNode }) {
  const { db } = useStore();
  const cust = db.customers.find((c) => c.id === q.customerId);
  const t = docTotals(q);
  const adv = round2((t.grandTotal * (q.advancePercent || 0)) / 100);
  const rows = totalRows(t, q.vatRate);
  rows.push({ label: "Advance Tk", value: q.advancePercent ? tk(adv) : "", tone: "bold" });
  rows.push({ label: "Balance Tk", value: q.advancePercent ? tk(t.grandTotal - adv) : "", tone: "bold" });
  const title = q.kind === "PROFORMA" ? "Proforma Invoice" : "Quotation";
  const s = db.settings;
  const share = [
    `${s.shopName} — ${title} ${q.number}${q.revision ? ` (Rev ${q.revision})` : ""}`,
    `Client: ${cust?.name ?? "Walk-in Customer"}`,
    q.subject ? `Subject: ${q.subject}` : "",
    `Total: ৳ ${t.grandTotal.toLocaleString("en-US")}`,
    q.advancePercent ? `Advance required (${q.advancePercent}%): ৳ ${adv.toLocaleString("en-US")}` : "",
    `Date: ${prettyDate(q.date)} • Valid until: ${prettyDate(q.validUntil)}`,
    "",
    bankLine(s),
    "",
    `Thank you for choosing ${s.shopName}!`,
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");

  return (
    <DocViewer
      open
      onClose={onClose}
      phone={cust?.phone}
      shareText={share}
      actions={actions}
      sheet={{
        docTitle: title,
        number: q.revision ? `${q.number}-R${q.revision}` : q.number,
        date: q.date,
        meta: [{ label: "Valid until", value: prettyDate(q.validUntil) }],
        customer: cust,
        subject: q.subject,
        items: printLines(q.items, q.deliveryCharge),
        summary: rows,
        wordsAmount: t.grandTotal,
        terms: q.notes,
        watermark: q.status === "REJECTED" ? "REJECTED" : q.status === "PENDING_APPROVAL" ? "DRAFT" : undefined,
      }}
    />
  );
}

export function InvoiceViewer({ inv, onClose, actions }: { inv: Invoice; onClose: () => void; actions?: ReactNode }) {
  const { db } = useStore();
  const cust = db.customers.find((c) => c.id === inv.customerId);
  const info = invoiceInfo(db, inv);
  const rows = totalRows(info.totals, inv.vatRate);
  rows.push({ label: "Advance Tk", value: info.paid ? tk(info.paid) : "", tone: "bold" });
  if (info.credited) rows.push({ label: "Returned (CN)", value: `−${tk(info.credited)}`, tone: "green" });
  rows.push({ label: "Balance Tk", value: info.paid || info.credited ? tk(info.balance) : "", tone: "bold" });
  const quote = inv.quotationId ? db.quotations.find((q) => q.id === inv.quotationId) : undefined;
  const s = db.settings;
  const share = [
    `${s.shopName} — Invoice ${inv.number}`,
    `Client: ${cust?.name ?? "Walk-in Customer"}`,
    `Total: ৳ ${info.totals.grandTotal.toLocaleString("en-US")}`,
    `Paid: ৳ ${info.paid.toLocaleString("en-US")}`,
    `Balance Due: ৳ ${info.balance.toLocaleString("en-US")} (due ${prettyDate(inv.dueDate)})`,
    "",
    bankLine(s),
    "",
    `Thank you for choosing ${s.shopName}!`,
  ].join("\n");
  return (
    <DocViewer
      open
      onClose={onClose}
      phone={cust?.phone}
      shareText={share}
      actions={actions}
      sheet={{
        docTitle: inv.billingModel === "CASH_MEMO" ? "Cash Memo / Invoice" : "Invoice",
        number: inv.number,
        date: inv.date,
        meta: [{ label: "Due", value: prettyDate(inv.dueDate) }, ...(quote ? [{ label: "Ref", value: quote.number }] : [])],
        customer: cust,
        subject: inv.subject,
        items: printLines(inv.items, inv.deliveryCharge),
        summary: rows,
        wordsAmount: info.totals.grandTotal,
        terms: inv.notes,
        watermark: inv.voided ? "VOID" : info.status === "PAID" ? "PAID" : undefined,
      }}
    />
  );
}

export function ReceiptViewer({ p, onClose }: { p: Payment; onClose: () => void }) {
  const { db } = useStore();
  const cust = db.customers.find((c) => c.id === p.customerId);
  const allocated = p.allocations.reduce((s, a) => s + a.amount, 0);
  const s = db.settings;
  const share = `${s.shopName} — Money Receipt ${p.number}\nReceived from: ${cust?.name}\nAmount: ৳ ${p.amount.toLocaleString("en-US")} via ${methodLabel(p.method)}${p.reference ? ` (${p.reference})` : ""}\nDate: ${prettyDate(p.date)}\n\nThank you!`;
  return (
    <DocViewer
      open
      onClose={onClose}
      phone={cust?.phone}
      shareText={share}
      sheet={{
        docTitle: "Money Receipt",
        number: p.number,
        date: p.date,
        meta: [{ label: "Status", value: p.status }],
        customer: cust,
        summary: [],
        signLabels: ["Paid by", "Checked by"],
        watermark: p.status === "BOUNCED" ? "BOUNCED" : undefined,
        body: (
          <div className="mt-5 space-y-4 text-sm">
            <p className="leading-relaxed text-slate-800">
              Received with thanks from <b>{cust?.name}</b> the sum of <b>{amountInWords(p.amount)}</b> (<b className="font-mono">৳ {p.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</b>) by{" "}
              <b>{methodLabel(p.method)}</b>
              {p.reference ? (
                <>
                  {" "}
                  — Ref: <span className="font-mono">{p.reference}</span>
                </>
              ) : null}
              .
            </p>
            <table className="w-full border-collapse border border-slate-700 text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-700 font-bold">
                  <th className="border-r border-slate-700 py-2 px-2 w-16">SL</th>
                  <th className="border-r border-slate-700 py-2 px-3 text-left">Against</th>
                  <th className="py-2 px-3 w-40 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {p.allocations.map((a, i) => (
                  <tr key={a.invoiceId} className="border-b border-slate-700 h-8">
                    <td className="border-r border-slate-700 text-center font-bold">{i + 1}</td>
                    <td className="border-r border-slate-700 px-3 font-mono">{db.invoices.find((x) => x.id === a.invoiceId)?.number ?? "—"}</td>
                    <td className="px-3 text-right">{tk(a.amount)}</td>
                  </tr>
                ))}
                {p.amount - allocated > 0.009 && (
                  <tr className="border-b border-slate-700 h-8">
                    <td className="border-r border-slate-700 text-center font-bold">{p.allocations.length + 1}</td>
                    <td className="border-r border-slate-700 px-3">Advance / Store credit</td>
                    <td className="px-3 text-right">{tk(round2(p.amount - allocated))}</td>
                  </tr>
                )}
                <tr className="h-8 font-bold">
                  <td colSpan={2} className="border-r border-slate-700 px-3 text-right">
                    Total Received
                  </td>
                  <td className="px-3 text-right">{tk(p.amount)}</td>
                </tr>
              </tbody>
            </table>
            {p.notes && <p className="text-xs text-slate-700">Note: {p.notes}</p>}
          </div>
        ),
      }}
    />
  );
}

export function CreditNoteViewer({ cn, onClose }: { cn: CreditNote; onClose: () => void }) {
  const { db } = useStore();
  const cust = db.customers.find((c) => c.id === cn.customerId);
  const inv = db.invoices.find((i) => i.id === cn.invoiceId);
  const gross = round2(cn.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0));
  const total = creditNoteTotal(cn);
  const rows: SheetRow[] = [{ label: "Return Value", value: tk(gross), tone: "normal" }];
  if (cn.restockingFeePercent) rows.push({ label: `Restocking (${cn.restockingFeePercent}%)`, value: `−${tk(gross - total)}`, tone: "normal" });
  rows.push({ label: "Credit Total", value: tk(total), tone: "bold" });
  return (
    <DocViewer
      open
      onClose={onClose}
      phone={cust?.phone}
      shareText={`${db.settings.shopName} — Credit Note ${cn.number}\nAgainst invoice ${inv?.number}\nCredit: ৳ ${total.toLocaleString("en-US")}\nReason: ${cn.reason}`}
      sheet={{
        docTitle: "Credit Note",
        number: cn.number,
        date: cn.date,
        meta: [{ label: "Invoice", value: inv?.number ?? "—" }],
        customer: cust,
        subject: `Reason: ${cn.reason}${cn.notes ? " — " + cn.notes : ""}`,
        items: cn.items,
        summary: rows,
        wordsAmount: total,
        signLabels: ["Returned by", "Checked by"],
      }}
    />
  );
}
