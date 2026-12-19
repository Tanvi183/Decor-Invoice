"use client";


import { toast } from "@/components/dialogs";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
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

const UNIT_SHORT: Record<string, string> = { SQFT: "sft", PIECE: "pcs", ROLL: "roll", BOX: "box", RFT: "rft", JOB: "job", TRIP: "trip", SET: "set" };
const unitShort = (u: string) => UNIT_SHORT[u] ?? u.toLowerCase();

const BLUE = "text-[#1d5f8a]"; // header / date blue taken from the printed pad
const CELL = "border border-slate-700";

/** The white printable sheet — replicates the shop's printed pad (Decor Culture quotation layout). */
export function Sheet(p: SheetProps) {
  const { db } = useStore();
  const s: Settings = db.settings;
  const items = p.items ?? [];
  const blank = Math.max(0, (s.tableRows || 11) - items.length);
  const showTitle = s.showDocTitle || !!p.body;
  const brand = s.shortName || s.shopName;
  // Fully paid invoices get a clear red rubber stamp beside the totals instead of the faint watermark.
  const paidStamp = p.watermark === "PAID" && !!p.items && p.summary.length > 0;

  return (
    <div className="relative px-10 py-10 sm:px-12 font-doc theme-paper text-slate-900 bg-white print:p-0 print:py-0">
      {p.watermark && !paidStamp && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
          <span className="text-[90px] font-black text-red-600/10 rotate-[-25deg] tracking-widest">{p.watermark}</span>
        </div>
      )}

      {/* Header */}
      <div className="text-center">
        <div className="flex flex-col items-center">
          <ShopLogo className="h-[104px]" textSize="text-4xl" />
          {!s.logo && (
            <>
              <p className="text-3xl font-bold tracking-tight text-[#1d5f8a] mt-1">{s.shopName}</p>
              {s.tagline && <p className="text-[11px] text-[#1d5f8a] font-medium">{s.tagline}</p>}
            </>
          )}
        </div>
        <h2 className={cls("text-[22px] font-semibold mt-2 leading-tight", BLUE)}>{s.address}</h2>
        {s.phones && <p className={cls("text-[17px] font-semibold mt-1", BLUE)}>Phone : {s.phones}</p>}
        {s.website && <p className={cls("text-[15px] font-semibold", BLUE)}>{s.website}</p>}
        {s.vatBin && <p className="text-[11px] text-slate-600">BIN: {s.vatBin}</p>}
      </div>
      <div className="border-b border-[#1d3b55] mt-2" />

      {showTitle && (
        <div className="flex items-center justify-center mt-3">
          <span className="px-4 py-0.5 rounded-full border-2 border-[#1d5f8a] text-[#1d5f8a] text-xs font-bold tracking-[0.2em] uppercase">{p.docTitle}</span>
        </div>
      )}

      {/* To / Date */}
      <div className="flex justify-between items-start gap-6 mt-3 min-h-[64px]">
        <div className="text-[15px] min-w-0">
          <div className="flex gap-2">
            <span className="font-medium">To:</span>
            <div className="leading-snug">
              {p.customer && p.customer.id !== "c-walkin" ? (
                <>
                  <p className="font-semibold">{p.customer.name}</p>
                  {p.customer.address && <p>{p.customer.address}</p>}
                  {p.customer.phone && <p className="text-[13px]">Phone: {p.customer.phone}</p>}
                </>
              ) : (
                <p className="font-semibold">{p.customer?.name === "Walk-in Cash Customer" ? "" : p.customer?.name}</p>
              )}
              {p.subject && <p className="text-[13px] text-slate-700">Subject: {p.subject}</p>}
            </div>
          </div>
        </div>
        <div className={cls("text-right text-[17px] font-medium shrink-0", BLUE)}>
          <p>Date:{prettyDate(p.date)}</p>
          {showTitle && <p className="text-[13px] font-mono">No: {p.number}</p>}
          {showTitle && p.meta?.map((m) => <p key={m.label} className="text-[13px]">{m.label}: {m.value}</p>)}
        </div>
      </div>

      {p.body}

      {/* Items table */}
      {p.items && (
        <table className="w-full border-collapse text-[15px] mt-2">
          <colgroup>
            <col className="w-[8%]" />
            <col className="w-[48%]" />
            <col className="w-[13.5%]" />
            <col className="w-[10%]" />
            <col className="w-[13.5%]" />
          </colgroup>
          <thead>
            <tr>
              <th className={cls(CELL, "py-2 px-2 text-left font-medium leading-tight")}>
                SL
                <br />
                NO
              </th>
              <th className={cls(CELL, "py-2 px-4 text-center font-medium")}>Description Of Work</th>
              <th className={cls(CELL, "py-2 px-2 text-center font-medium")}>Quantity</th>
              <th className={cls(CELL, "py-2 px-2 text-center font-medium")}>Rate</th>
              <th className={cls(CELL, "py-2 px-2 text-center font-medium")}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((e, i) => {
              const lump = e.unit === "LUMP"; // amount-only line (transport, condition charge…)
              const placeholder = lump ? !e.unitPrice : !e.quantity && !e.unitPrice; // nothing entered yet → dots
              return (
                <tr key={e.id} className="h-[37px]">
                  <td className={cls(CELL, "px-3 text-lg font-semibold")}>{i + 1}</td>
                  <td className={cls(CELL, "px-3")}>
                    {e.description}
                    {e.lineDiscount > 0 && <span className="text-[12px] text-emerald-700 ml-2">(Discount: −{fmt(e.lineDiscount)} tk)</span>}
                  </td>
                  <td className={cls(CELL, "px-3 text-center")}>{placeholder || lump ? "" : `${fmt(e.quantity)} ${unitShort(e.unit)}`}</td>
                  <td className={cls(CELL, "px-2 text-center")}>{placeholder || lump ? "" : `${fmt(e.unitPrice)} tk`}</td>
                  <td className={cls(CELL, "px-3 text-center")}>{placeholder ? "................" : `${fmt(e.quantity * e.unitPrice - (e.lineDiscount || 0))} tk`}</td>
                </tr>
              );
            })}
            {Array.from({ length: blank }).map((_, i) => (
              <tr key={`b${i}`} className="h-[35px]">
                <td className={cls(CELL, "px-3 text-lg font-semibold")}>{items.length + i + 1}</td>
                <td className={CELL} />
                <td className={CELL} />
                <td className={CELL} />
                <td className={CELL} />
              </tr>
            ))}
            {p.summary.map((r, i) => (
              <tr key={r.label} className="h-[33px]">
                <td className={CELL} />
                <td className={cls(CELL, i === 0 && paidStamp && "relative")}>
                  {i === 0 && paidStamp && (
                    <div className="absolute left-1/2 top-2 z-10 -translate-x-1/2 rotate-[-10deg] rounded-lg border-[5px] border-double border-red-600 px-6 py-1 text-center text-red-600 opacity-90">
                      <span className="block text-[40px] font-black leading-none tracking-[0.2em] pl-[0.2em]">PAID</span>
                    </div>
                  )}
                </td>
                <td className={cls(CELL, "px-2 whitespace-nowrap", r.tone === "green" ? "text-emerald-700" : r.tone === "red" ? "text-red-700 font-semibold" : "")}>{r.label}</td>
                <td className={CELL} />
                <td className={cls(CELL, "px-2 text-center whitespace-nowrap", r.tone === "green" ? "text-emerald-700" : r.tone === "red" ? "text-red-700 font-semibold" : "")}>{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {s.showAmountInWords && p.wordsAmount !== undefined && (
        <p className="mt-2 text-[13px]">
          <span className="font-medium">In Words:</span> {amountInWords(p.wordsAmount)}
        </p>
      )}

      {p.terms && <p className="mt-2 text-[14px] leading-snug whitespace-pre-line text-slate-800">{p.terms}</p>}

      {s.showBankOnPrint && (s.bankName || s.bankAccNo || s.mfsNumbers) && (
        <div className="mt-3 text-[13px] leading-snug">
          {s.bankName && <p className="font-semibold">{s.bankName}</p>}
          {s.bankAccName && <p>{s.bankAccName}</p>}
          {s.bankAccNo && <p className="font-mono font-semibold">{s.bankAccNo}</p>}
          {s.bankBranch && <p>{s.bankBranch}</p>}
          {s.mfsNumbers && <p>bKash/Nagad: {s.mfsNumbers}</p>}
        </div>
      )}

      {/* Stamp */}
      <div className="flex justify-end pr-10 h-[72px] items-end relative z-10 -mb-3">
        {s.showStamp &&
          (s.stampImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.stampImage} alt="Seal" className="h-24 object-contain" style={{ width: "auto" }} />
          ) : (
            <div className="w-[88px] h-[88px] rounded-full border-[3px] border-double border-[#5b4bb7] flex flex-col items-center justify-center text-[#5b4bb7] font-bold leading-tight rotate-[-12deg] text-center">
              <span className="text-[10px] uppercase tracking-wider px-1">{brand}</span>
              <span className="text-[12px]">★</span>
              <span className="text-[10px] uppercase">{s.stampCity}</span>
            </div>
          ))}
      </div>

      {/* Signatures */}
      <div className="grid grid-cols-3 gap-10 text-[13px]">
        <div>
          <div className="border-t-2 border-dashed border-slate-500 w-3/4" />
          <p className="mt-2 font-medium">{p.signLabels?.[0] ?? "Received by"}</p>
        </div>
        <div className="flex flex-col items-center">
          <div className="border-t-2 border-dashed border-slate-500 w-3/4" />
          <p className="mt-2 font-medium">{p.signLabels?.[1] ?? "Delivery"}</p>
        </div>
        <div className="flex flex-col items-center">
          <div className="border-t-2 border-dashed border-slate-500 w-full" />
          <p className="mt-2 font-medium">For {brand}</p>
        </div>
      </div>

      {/* Footer: website + signatory */}
      <div className="flex justify-between items-end mt-2">
        <div>
          {s.website && (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-amber-400 text-white flex items-center justify-center">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M2 12h20" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
              </div>
              <div className="leading-tight">
                <p className="text-[8px] text-slate-600">Visit Website</p>
                <p className="text-[11px] font-semibold">{s.website}</p>
              </div>
            </div>
          )}
        </div>
        {(s.signatoryName || s.signatoryTitle) && (
          <div className="text-center w-1/3">
            {s.signatoryName && <p className={cls("text-[19px] font-semibold leading-tight", BLUE)}>{s.signatoryName}</p>}
            {s.signatoryTitle && <p className="text-[13px] font-medium">{s.signatoryTitle}</p>}
            {s.signatoryPhone && <p className={cls("text-[10px]", BLUE)}>Phone : {s.signatoryPhone}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function whatsappLink(phone: string | undefined, text: string) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "88" + digits;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** A4 printable area with the @page margins in globals.css (8mm top/bottom, 10mm left/right). */
const PRINT_W_MM = 190;
const PRINT_H_MM = 281 - 12; // safety margin: browsers differ slightly, never spill onto a 2nd page

/** Shrinks the print copy of the sheet (if needed) so the whole document fits on ONE A4 page. */
function fitPrintToOnePage() {
  const root = document.querySelector<HTMLElement>(".print-root");
  const sheet = root?.firstElementChild as HTMLElement | null;
  if (!root || !sheet) return;
  sheet.style.zoom = "";
  // Lay the (normally hidden) print copy out off-screen at the exact print width and measure it.
  const prev = root.getAttribute("style") ?? "";
  root.setAttribute("style", `display:block;position:absolute;left:-10000px;top:0;visibility:hidden;width:${PRINT_W_MM}mm`);
  sheet.style.padding = "0";
  const mmToPx = root.getBoundingClientRect().width / PRINT_W_MM;
  const height = sheet.scrollHeight;
  sheet.style.padding = "";
  root.setAttribute("style", prev);
  const maxH = PRINT_H_MM * mmToPx;
  if (height > maxH) sheet.style.zoom = String(Math.floor((maxH / height) * 1000) / 1000);
}

/** Builds a one-page A4 PDF of the sheet and downloads it as "<number>.pdf". */
async function downloadPdf(fileName: string) {
  const root = document.querySelector<HTMLElement>(".print-root");
  const sheet = root?.firstElementChild as HTMLElement | null;
  if (!root || !sheet) return;
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  // Lay the print copy out off-screen at A4 width (794px = 210mm @ 96dpi) with page-like margins.
  const prev = root.getAttribute("style") ?? "";
  root.setAttribute("style", "display:block;position:fixed;left:-10000px;top:0;width:794px;background:#fff");
  sheet.style.zoom = "";
  sheet.style.padding = "30px 38px";
  try {
    await document.fonts.ready;
    const img = await toJpeg(sheet, { pixelRatio: 2.5, quality: 0.92, backgroundColor: "#ffffff", cacheBust: true });
    const w = sheet.offsetWidth;
    const h = sheet.offsetHeight;
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    // Fit to one page: full width, or shrink when the document is taller than A4.
    const scale = Math.min(210 / w, 297 / h);
    const pw = w * scale;
    pdf.addImage(img, "JPEG", (210 - pw) / 2, 0, pw, h * scale);
    pdf.save(`${fileName || "document"}.pdf`);
  } finally {
    sheet.style.padding = "";
    root.setAttribute("style", prev);
  }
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
  const [pdfBusy, setPdfBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const prevTitle = document.title;
    document.title = sheet.number; // => PDF file name when "Save as PDF"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Covers the PDF/Print buttons and Ctrl+P alike.
    window.addEventListener("beforeprint", fitPrintToOnePage);
    return () => {
      document.title = prevTitle;
      window.removeEventListener("beforeprint", fitPrintToOnePage);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose, sheet.number]);

  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto print:hidden" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className="theme-paper bg-white text-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[96vh]">
          <div className="px-6 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">{sheet.docTitle}</span>
              <span className="text-xs font-mono text-amber-400">{sheet.number}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <button
                onClick={() => {
                  if (!phone) return toast("No customer phone number available.", "warn");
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
                  toast("Summary copied — paste it into email, WhatsApp or SMS", "success");
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700 hover:text-white transition-colors border border-slate-700"
                title="Copy summary to clipboard"
              >
                <Icon name="copy" size={14} /> Copy
              </button>
              <button
                onClick={async () => {
                  if (pdfBusy) return;
                  setPdfBusy(true);
                  try {
                    await downloadPdf(sheet.number);
                  } catch {
                    toast("Could not create the PDF — use Print → Save as PDF instead.", "warn");
                  } finally {
                    setPdfBusy(false);
                  }
                }}
                disabled={pdfBusy}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 transition-colors border border-slate-700 shadow-sm disabled:opacity-60"
                title="Download as PDF file"
              >
                <Icon name="download" size={15} /> {pdfBusy ? "Saving…" : "PDF"}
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
