import type { DiscountType, LineItem, Totals } from "./types";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function money(n: number, symbol = "৳"): string {
  const v = Number.isFinite(n) ? n : 0;
  return `${symbol} ${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function tk(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  return `${v.toLocaleString("en-US", { maximumFractionDigits: 2 })} tk`;
}

export function todayISO(): string {
  const d = new Date();
  return toISO(d);
}

export function toISO(d: Date): string {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function daysBetween(fromISO: string, toISO_: string): number {
  const a = new Date(fromISO + "T00:00:00").getTime();
  const b = new Date(toISO_ + "T00:00:00").getTime();
  return Math.round((b - a) / 86400000);
}

export function prettyDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Bangladesh fiscal year runs July – June. Returns e.g. { label: "2026-27", code: "2627" } */
export function fiscalYear(iso: string = todayISO()) {
  const [y, m] = iso.split("-").map(Number);
  const start = m >= 7 ? y : y - 1;
  const end = start + 1;
  return {
    label: `${start}-${String(end).slice(2)}`,
    code: `${String(start).slice(2)}${String(end).slice(2)}`,
    start: `${start}-07-01`,
    end: `${end}-06-30`,
  };
}

export function calcTotals(
  items: LineItem[],
  discountType: DiscountType,
  discountValue: number,
  vatRate: number,
  deliveryCharge = 0,
): Totals {
  const gross = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0);
  const lineDiscounts = items.reduce((s, i) => s + (Number(i.lineDiscount) || 0), 0);
  const afterLines = gross - lineDiscounts;
  const docDiscount =
    discountType === "PERCENT"
      ? (afterLines * (Number(discountValue) || 0)) / 100
      : Math.min(Number(discountValue) || 0, afterLines);
  const taxable = Math.max(0, afterLines - docDiscount);
  const vat = (taxable * (Number(vatRate) || 0)) / 100;
  const delivery = Number(deliveryCharge) || 0;
  return {
    subtotal: round2(gross),
    lineDiscounts: round2(lineDiscounts),
    docDiscount: round2(docDiscount),
    discountTotal: round2(lineDiscounts + docDiscount),
    taxable: round2(taxable),
    vat: round2(vat),
    delivery: round2(delivery),
    grandTotal: round2(taxable + vat + delivery),
  };
}

/** Effective discount as a percentage of gross — used for role approval limits. */
export function discountPercent(t: Totals): number {
  if (t.subtotal <= 0) return 0;
  return (t.discountTotal / t.subtotal) * 100;
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? twoDigits(r) : ""].filter(Boolean).join(" ");
}

/** Bangladeshi numbering (Crore / Lakh / Thousand) — "Taka One Lakh Twenty Thousand Only" */
export function amountInWords(amount: number): string {
  const n = Math.floor(Math.abs(amount));
  const paisa = Math.round((Math.abs(amount) - n) * 100);
  if (n === 0 && paisa === 0) return "Taka Zero Only";
  const parts: string[] = [];
  let rest = n;
  const crore = Math.floor(rest / 10000000);
  rest %= 10000000;
  const lakh = Math.floor(rest / 100000);
  rest %= 100000;
  const thousand = Math.floor(rest / 1000);
  rest %= 1000;
  if (crore) parts.push(`${crore > 99 ? amountInWords(crore).replace(/^Taka | Only$/g, "") : twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  let out = `Taka ${parts.join(" ")}`.trim();
  if (paisa) out += ` and ${twoDigits(paisa)} Paisa`;
  return `${out} Only`;
}

export function uid(prefix = ""): string {
  return prefix + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function cls(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}
