"use client";

import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { useEffect } from "react";
import type { Customer, LineItem, Settings } from "@/lib/types";
import { amountInWords, prettyDate, cls } from "@/lib/format";
import { useStore } from "@/lib/store";
import { Icon } from "./Icon";
import { ShopLogo } from "./AppShell";

export interface SheetRow {
  label: string;
  value: string;
  tone?: "normal" | "green" | "bold" | "red";
}

export interface SheetProps {
  docTitle: string; // QUOTATION, PROFORMA INVOICE, INVOICE …
  number: string;
  date: string;
  meta?: { label: string; value: string }[];
  customer?: Customer;
  subject?: string;
  items?: LineItem[];
  summary: SheetRow[];
  wordsAmount?: number;
  terms?: string;
  watermark?: string;
  body?: ReactNode; // custom body (money receipt)
  signLabels?: [string, string];
}

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** The white printable sheet. Same layout as the reference app's printed quotation. */
export function Sheet(p: SheetProps) {
  const { db } = useStore();
  const s: Settings = db.settings;
  const blank = Math.max(0, s.blankRows - (p.items?.length ?? 0) + 1);
  return (
    <div className="relative p-8 sm:p-12 font-sans text-slate-900 bg-white print:p-0">
      {p.watermark && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
          <span className="text-[90px] font-black text-red-600/10 rotate-[-25deg] tracking-widest">{p.watermark}</span>
        </div>
      )}
      <div className="text-center pb-4">
        <div className="flex flex-col items-center justify-center">
          <ShopLogo className="h-20 w-20" textSize="text-3xl" />
          {!s.logo && <p className="text-2xl font-black tracking-tight text-sky-950 mt-1">{s.shopName}</p>}
          {s.tagline && <p className="text-[11px] text-slate-500 font-medium tracking-wide mt-1">{s.tagline}</p>}
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-sky-900 mt-2 tracking-tight">{s.address}</h2>
        {s.phones && <p className="text-xs sm:text-sm font-semibold text-sky-950 mt-0.5">Phone : {s.phones}</p>}
        {(s.website || s.email) && <p className="text-xs sm:text-sm font-semibold text-sky-950">{[s.website, s.email].filter(Boolean).join(" • ")}</p>}
        {s.vatBin && <p className="text-[11px] text-slate-600 font-mono">BIN: {s.vatBin}</p>}
      </div>

      <div className="flex items-center justify-center gap-3 my-2">
        <span className="h-px flex-1 bg-sky-800/40" />
        <span className="px-4 py-1 rounded-full border-2 border-sky-900 text-sky-950 text-xs font-black tracking-[0.2em] uppercase">{p.docTitle}</span>
        <span className="h-px flex-1 bg-sky-800/40" />
      </div>

      <div className="flex justify-between items-end gap-4 border-b border-sky-800 pb-2 mt-3 text-sm font-medium">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-start gap-1.5">
            <span className="font-bold text-slate-900">To:</span>
            <span className="font-semibold text-slate-800">
              {p.customer?.name ?? "Walk-in Customer"}
              {p.customer?.address ? `, ${p.customer.address}` : ""}
            </span>
          </div>
          {p.customer?.phone && <div className="text-xs text-slate-600">Phone: {p.customer.phone}{p.customer.bin ? ` • BIN: ${p.customer.bin}` : ""}</div>}
          {p.subject && (
            <div className="text-xs text-slate-700">
              <span className="font-bold">Subject:</span> {p.subject}
            </div>
          )}
        </div>
        <div className="text-right text-xs space-y-0.5 shrink-0">
          <div className="font-semibold text-sky-950">
            No: <span className="font-mono font-bold">{p.number}</span>
          </div>
          <div className="font-semibold text-sky-950">
            Date: <span className="font-mono">{prettyDate(p.date)}</span>
          </div>
          {p.meta?.map((m) => (
            <div key={m.label} className="font-semibold text-sky-950">
              {m.label}: <span className="font-mono">{m.value}</span>
            </div>
          ))}
        </div>
      </div>

      {p.body}

      {p.items && (
        <div className="mt-4">
          <table className="w-full border-collapse border border-slate-700 text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-white text-slate-900 font-bold">
                <th className="border-r border-slate-700 py-2 px-2 w-16 text-center leading-tight">
                  SL
                  <br />
                  NO
                </th>
                <th className="border-r border-slate-700 py-2 px-4 text-center">Description Of Work</th>
                <th className="border-r border-slate-700 py-2 px-3 w-28 text-center">Quantity</th>
                <th className="border-r border-slate-700 py-2 px-3 w-24 text-center">Rate</th>
                <th className="py-2 px-4 w-32 text-center">Amount</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((e, i) => (
                <tr key={e.id} className="border-b border-slate-700 h-9">
                  <td className="border-r border-slate-700 py-1 px-2 text-center font-bold text-slate-900 text-sm">{i + 1}</td>
                  <td className="border-r border-slate-700 py-1 px-3 font-medium text-slate-900">
                    {e.description}
                    {e.lineDiscount > 0 && <span className="text-[11px] text-emerald-700 font-semibold ml-2">(Discount: −{fmt(e.lineDiscount)} tk)</span>}
                  </td>
                  <td className="border-r border-slate-700 py-1 px-3 text-center text-slate-800">
                    {fmt(e.quantity)} {e.unit.toLowerCase()}
                  </td>
                  <td className="border-r border-slate-700 py-1 px-3 text-center text-slate-800">{fmt(e.unitPrice)} tk</td>
                  <td className="py-1 px-3 text-right font-medium text-slate-900">{fmt(e.quantity * e.unitPrice - (e.lineDiscount || 0))} tk</td>
                </tr>
              ))}
              {Array.from({ length: blank }).map((_, i) => (
                <tr key={`b${i}`} className="border-b border-slate-700 h-8">
                  <td className="border-r border-slate-700 py-1 px-2 text-center font-bold text-slate-900 text-sm">{p.items!.length + i + 1}</td>
                  <td className="border-r border-slate-700" />
                  <td className="border-r border-slate-700" />
                  <td className="border-r border-slate-700" />
                  <td />
                </tr>
              ))}
              {p.summary.map((r) => (
                <tr key={r.label} className="border-b border-slate-700 h-8">
                  <td colSpan={3} className="border-r border-slate-700" />
                  <td
                    className={cls(
                      "border-r border-slate-700 px-3 py-1 text-left whitespace-nowrap",
                      r.tone === "green" ? "font-semibold text-emerald-800" : r.tone === "normal" ? "font-semibold text-slate-700" : r.tone === "red" ? "font-bold text-red-700" : "font-bold text-slate-900",
                    )}
                  >
                    {r.label}
                  </td>
                  <td
                    className={cls(
                      "px-3 py-1 text-right whitespace-nowrap",
                      r.tone === "green" ? "font-semibold text-emerald-800" : r.tone === "normal" ? "font-medium text-slate-800" : r.tone === "red" ? "font-bold text-red-700" : "font-bold text-slate-900",
                    )}
                  >
                    {r.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {s.showAmountInWords && p.wordsAmount !== undefined && (
        <p className="mt-3 text-xs text-slate-800">
          <span className="font-bold">In Words:</span> <span className="italic">{amountInWords(p.wordsAmount)}</span>
        </p>
      )}

      {p.terms && (
        <div className="mt-4 text-[11px] text-slate-700">
          <p className="font-bold text-slate-900 text-xs mb-0.5">Terms &amp; Conditions</p>
          <p className="whitespace-pre-line leading-relaxed">{p.terms}</p>
        </div>
      )}

      <div className="mt-8 pt-4 flex flex-col justify-between text-xs sm:text-sm">
        <div className="flex justify-between items-start gap-4">
          <div className="text-slate-800 leading-snug">
            {s.bankName && <p className="font-bold text-slate-900 text-sm">{s.bankName}</p>}
            {s.bankAccName && <p className="font-semibold text-slate-900">{s.bankAccName}</p>}
            {s.bankAccNo && <p className="font-mono font-bold text-slate-900 text-base">{s.bankAccNo}</p>}
            {s.bankBranch && <p className="text-slate-700">{s.bankBranch}</p>}
            {s.mfsNumbers && <p className="text-slate-700 text-xs mt-1">bKash/Nagad: <span className="font-mono font-semibold">{s.mfsNumbers}</span></p>}
          </div>
          {s.showStamp && (
            <div className="text-center">
              <div className="inline-block relative mb-1">
                <div className="w-16 h-16 rounded-full border-2 border-indigo-700 flex flex-col items-center justify-center text-indigo-700 font-bold text-[9px] leading-tight rotate-[-12deg] shadow-sm px-1 text-center">
                  <span className="uppercase tracking-wider">{s.shortName || s.shopName}</span>
                  <span className="text-[12px] -my-1">★</span>
                  <span className="uppercase">{s.stampCity}</span>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-6 pt-12 text-center text-xs text-slate-700">
          <div>
            <div className="border-t border-dashed border-slate-500 pt-1 font-medium">{p.signLabels?.[0] ?? "Received by"}</div>
          </div>
          <div>
            <div className="border-t border-dashed border-slate-500 pt-1 font-medium">{p.signLabels?.[1] ?? "Delivery"}</div>
          </div>
          <div>
            <div className="border-t border-dashed border-slate-500 pt-1 font-medium">For {s.shortName || s.shopName}</div>
            {(s.signatoryName || s.signatoryTitle) && (
              <div className="mt-2 text-center text-sky-950 font-sans">
                {s.signatoryName && <p className="font-bold text-sm text-sky-900">{s.signatoryName}</p>}
                {s.signatoryTitle && <p className="text-[11px] font-semibold">{s.signatoryTitle}</p>}
                {s.signatoryPhone && <p className="text-[11px] font-mono">Phone : {s.signatoryPhone}</p>}
              </div>
            )}
          </div>
        </div>
        {s.website && (
          <div className="mt-6 flex items-center gap-2 text-slate-600 text-xs">
            <div className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-[10px]">🌐</div>
            <div className="text-[11px]">
              <span className="text-slate-400 block text-[9px] uppercase font-bold">Visit Website</span>
              <span className="font-semibold text-slate-800">{s.website}</span>
            </div>
          </div>
        )}
        <p className="mt-4 text-center text-[10px] text-slate-400">This is a computer generated document.</p>
      </div>
    </div>
  );
}

export function whatsappLink(phone: string | undefined, text: string) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "88" + digits;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Full-screen document viewer: dark toolbar + white sheet; prints only the sheet. */
export function DocViewer({
  open,
  onClose,
  sheet,
  shareText,
  phone,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  sheet: SheetProps;
  shareText: string;
  phone?: string;
  actions?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevTitle = document.title;
    document.title = sheet.number; // => PDF file name when "Save as PDF"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.title = prevTitle;
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose, sheet.number]);

  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto print:hidden" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className="bg-white text-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[96vh]">
          <div className="px-6 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">{sheet.docTitle}</span>
              <span className="text-xs font-mono text-amber-400">{sheet.number}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <button
                onClick={() => {
                  if (!phone) return alert("No customer phone number available.");
                  window.open(whatsappLink(phone, shareText), "_blank");
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 transition-colors shadow-sm"
                title="Share directly with client via WhatsApp"
              >
                <Icon name="whatsapp" size={15} /> WhatsApp
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(shareText);
                  alert("Document summary copied to clipboard! You can paste it into email, WhatsApp, or SMS.");
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700 hover:text-white transition-colors border border-slate-700"
                title="Copy summary to clipboard"
              >
                <Icon name="copy" size={14} /> Copy
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 transition-colors border border-slate-700 shadow-sm"
                title="Choose 'Save as PDF' in the print dialog"
              >
                <Icon name="download" size={15} /> PDF
              </button>
              <button onClick={() => window.print()} className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors shadow-sm" title="Print to printer">
                <Icon name="printer" size={15} /> Print
              </button>
              <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Close">
                <Icon name="x" size={18} />
              </button>
            </div>
          </div>
          <div className="overflow-y-auto flex-1">
            <Sheet {...sheet} />
          </div>
        </div>
      </div>
      {createPortal(
        <div className="print-root hidden print:block">
          <Sheet {...sheet} />
        </div>,
        document.body,
      )}
    </>
  );
}
