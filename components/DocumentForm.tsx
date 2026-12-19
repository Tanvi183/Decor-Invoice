"use client";

import { useMemo, useRef, useState } from "react";
import { confirmDialog, toast } from "./dialogs";
import { Btn, Field, Modal, PageFrame, inputCls, NumInput } from "./ui";
import { Icon } from "./Icon";
import { docTotals, quoteAdvance, useStore } from "@/lib/store";
import { addDays, calcTotals, cls, discountPercent, money, uid } from "@/lib/format";
import type { BillingModel, DiscountType, Invoice, LineItem, Quotation, QuoteKind } from "@/lib/types";

export const BILLING_LABEL: Record<BillingModel, string> = {
  CASH_MEMO: "Cash Memo (100% full payment on invoice)",
  ADVANCE_BALANCE: "Advance + Balance (e.g. 50% upfront, 50% installation)",
  MILESTONE: "Milestone Project (40% advance, 40% delivery, 20% handover)",
  INSTALLMENT: "Monthly Installments (e.g. 30% down + 3-6 monthly)",
  CREDIT: "Corporate Credit (Net 30 days full credit)",
};

const UNITS = ["PIECE", "ROLL", "SQFT", "BOX", "RFT", "JOB", "TRIP", "SET", "LUMP"];
const unitLabel = (u: string) => (u === "LUMP" ? "AMT" : u);

type Mode = "QUOTE" | "INVOICE";

export function DocumentForm({
  mode,
  kind: initialKind = "QUOTATION",
  quote,
  invoice,
  seedItems,
  seedSubject: _seedSubject, // eslint-disable-line @typescript-eslint/no-unused-vars
  onClose,
  onSaved,
  asPage = false,
}: {
  mode: Mode;
  kind?: QuoteKind;
  quote?: Quotation;
  invoice?: Invoice;
  seedItems?: LineItem[];
  seedSubject?: string;
  onClose: () => void;
  onSaved: (id: string) => void;
  /** Render as a full page instead of a popup */
  asPage?: boolean;
}) {
  const Frame = asPage ? PageFrame : Modal;
  const { db, me, today, saveQuotation, saveInvoice, saveCustomer, needsApproval } = useStore();
  const s = db.settings;
  const existing = quote ?? invoice;

  const [kind, setKind] = useState<QuoteKind>(quote?.kind ?? initialKind);
  // Customer details are typed straight into the form (no picker / popup)
  const initialCust = existing && existing.customerId !== "c-walkin" ? db.customers.find((c) => c.id === existing.customerId) : undefined;
  const [custName, setCustName] = useState(initialCust?.name ?? "");
  const [custPhone, setCustPhone] = useState(initialCust?.phone ?? "");
  const [custAddress, setCustAddress] = useState(initialCust?.address ?? "");
  const [suggestFor, setSuggestFor] = useState<"name" | "phone" | null>(null);
  // The subject field was removed from the form; existing documents keep theirs unchanged.
  const [subject] = useState(existing?.subject ?? "");
  const [date, setDate] = useState(existing?.date ?? today);
  // "Valid Until" is not shown in the form: a quote stays valid for Settings → quote validity days from its date.
  const validUntil = quote?.validUntil ?? addDays(date, s.quoteValidityDays);
  const [dueDate, setDueDate] = useState(invoice?.dueDate ?? addDays(today, s.invoiceDueDays));
  const [items, setItems] = useState<LineItem[]>(existing?.items ? structuredClone(existing.items) : (seedItems ?? []));
  // Discount is always a direct taka amount; an older %-discount is converted to the same taka value.
  const discountType: DiscountType = "AMOUNT";
  const [discountValue, setDiscountValue] = useState(() =>
    existing && existing.discountType === "PERCENT" && existing.discountValue
      ? calcTotals(existing.items, "PERCENT", existing.discountValue, existing.vatRate, existing.deliveryCharge).docDiscount
      : (existing?.discountValue ?? 0),
  );
  // VAT is not entered on the form: new documents have none; older documents keep the VAT they were saved with.
  const vatRate = existing?.vatRate ?? 0;
  const [deliveryCharge, setDeliveryCharge] = useState(existing?.deliveryCharge ?? 0);
  // Advance is typed as a taka amount; an older %-advance is shown as the same taka value.
  const [advanceAmount, setAdvanceAmount] = useState(() => (quote ? quoteAdvance(quote, docTotals(quote).grandTotal) : 0));
  const [billingModel, setBillingModel] = useState<BillingModel>(
    existing?.billingModel ?? (initialKind === "PROFORMA" ? "ADVANCE_BALANCE" : "CASH_MEMO"),
  );
  // Terms come from Settings (edited there, not per document); existing documents keep their own text.
  const [notes] = useState(existing?.notes ?? (mode === "INVOICE" ? s.invoiceTerms : s.quoteTerms));
  const [productQuery, setProductQuery] = useState("");
  const [hi, setHi] = useState(0);
  const [error, setError] = useState("");
  const dirty = useRef(false);
  const touch = () => {
    dirty.current = true;
  };

  const digits = (v: string) => v.replace(/\D/g, "");
  const known = db.customers.filter((c) => c.id !== "c-walkin");
  // The saved customer these details belong to: same phone number, or (no phone typed) same name
  const customer =
    digits(custPhone).length >= 6
      ? known.find((c) => digits(c.phone) === digits(custPhone))
      : !custPhone.trim() && custName.trim()
        ? known.find((c) => c.name.trim().toLowerCase() === custName.trim().toLowerCase())
        : undefined;
  const suggestQuery = (suggestFor === "name" ? custName : suggestFor === "phone" ? custPhone : "").trim().toLowerCase();
  const suggestions =
    suggestQuery.length >= 2
      ? known.filter((c) => c.id !== customer?.id && (suggestFor === "phone" ? digits(c.phone).includes(digits(suggestQuery)) && digits(suggestQuery).length >= 2 : c.name.toLowerCase().includes(suggestQuery))).slice(0, 5)
      : [];
  const pickCustomer = (c: (typeof known)[number]) => {
    touch();
    setCustName(c.name);
    setCustPhone(c.phone);
    setCustAddress(c.address);
    setSuggestFor(null);
  };

  /** Returns the customer id to save on the document (creating/updating the customer), or null on a validation error. */
  const resolveCustomer = (): string | null => {
    const name = custName.trim();
    const phone = custPhone.trim();
    const address = custAddress.trim();
    if (!name && !phone && !address) return "c-walkin";
    if (!name) {
      setError("Enter the customer's full name — or leave all customer fields empty for a walk-in sale.");
      return null;
    }
    if (customer) {
      if (customer.name !== name || (phone && customer.phone !== phone) || (address && customer.address !== address))
        saveCustomer({ id: customer.id, name, phone: phone || customer.phone, address: address || customer.address });
      return customer.id;
    }
    return saveCustomer({ name, phone, address }).id;
  };
  const useDealer = customer && (customer.category === "DEALER" || customer.category === "DESIGNER");
  const totals = useMemo(() => calcTotals(items, discountType, discountValue, vatRate, deliveryCharge), [items, discountType, discountValue, vatRate, deliveryCharge]);
  const discPct = discountPercent(totals);
  const approval = mode === "QUOTE" && needsApproval(totals);
  const cap = s.discountCaps[me.role];

  const setItem = (id: string, patch: Partial<LineItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const addProduct = (pid: string) => {
    touch();
    const p = db.products.find((x) => x.id === pid);
    if (!p) return;
    const price = useDealer && p.dealerPrice > 0 ? p.dealerPrice : p.price;
    setItems((l) => [...l, { id: uid("l"), productId: p.id, description: p.name, quantity: 1, unit: p.unit, unitPrice: price, lineDiscount: 0 }]);
    setProductQuery("");
  };
  const addCustom = () => (touch(), setItems((l) => [...l, { id: uid("l"), description: "", quantity: 1, unit: "PIECE", unitPrice: 0, lineDiscount: 0 }]));
  // Line just added by a quick button: its rate (or name) box gets the cursor
  const [focusLine, setFocusLine] = useState<{ id: string; field: "rate" | "name" } | null>(null);
  /** Quick extra charges. "LUMP" lines are a single amount (qty/rate stay blank on the print). */
  const addCharge = (kind: "FITTING" | "CONDITION" | "TRANSPORT" | "OTHER") => {
    touch();
    const id = uid("l");
    if (kind === "FITTING") {
      // Same quantity & unit as the last measured item (e.g. 684 sft of grass → 684 sft fitting)
      const base = [...items].reverse().find((i) => i.unit !== "LUMP" && i.quantity > 0);
      setItems((l) => [...l, { id, description: "Fitting charge", quantity: base?.quantity ?? 1, unit: base?.unit ?? "JOB", unitPrice: 0, lineDiscount: 0 }]);
      setFocusLine({ id, field: "rate" });
      return;
    }
    const description = kind === "CONDITION" ? "Condition charge" : kind === "TRANSPORT" ? "Transport cost" : "";
    setItems((l) => [...l, { id, description, quantity: 1, unit: "LUMP", unitPrice: 0, lineDiscount: 0 }]);
    setFocusLine({ id, field: kind === "OTHER" ? "name" : "rate" });
  };
  const move = (idx: number, dir: -1 | 1) =>
    setItems((l) => {
      const n = [...l];
      const j = idx + dir;
      if (j < 0 || j >= n.length) return l;
      [n[idx], n[j]] = [n[j], n[idx]];
      return n;
    });

  const matches = productQuery.trim()
    ? db.products.filter((p) => (p.name + " " + p.sku).toLowerCase().includes(productQuery.toLowerCase())).slice(0, 8)
    : [];

  const tryClose = async () => {
    if (dirty.current && !(await confirmDialog("You have unsaved changes. Discard them and close?", { title: "Discard changes?", confirmLabel: "Discard", danger: true }))) return;
    onClose();
  };

  const save = (preview: boolean) => {
    // Lines with a description but no qty/rate are kept: they print as "................" (e.g. "Transport cost").
    const clean = items.filter((i) => i.description.trim());
    if (!clean.some((i) => i.quantity > 0)) return setError("Add at least one line item with a description and quantity.");
    setError("");
    if (mode === "QUOTE" && advanceAmount > totals.grandTotal) return setError(`Advance (${money(advanceAmount)}) cannot be more than the Grand Total (${money(totals.grandTotal)}).`);
    const customerId = resolveCustomer();
    if (!customerId) return;
    const common = { customerId, subject, date, items: clean, discountType, discountValue, vatRate, deliveryCharge, notes };
    if (mode === "QUOTE") {
      const q = saveQuotation({ ...(quote ? { id: quote.id } : {}), ...common, kind, validUntil, advanceAmount, advancePercent: totals.grandTotal > 0 ? Math.round((advanceAmount / totals.grandTotal) * 10000) / 100 : 0, billingModel });
      if (q.status === "PENDING_APPROVAL") toast(`Discount ${discPct.toFixed(1)}% is above your limit (${cap}%). Saved as PENDING APPROVAL — an Owner/Manager must approve it before sending.`, "warn");
      else toast(`${q.number} saved`, "success");
      onSaved(preview ? q.id : "");
    } else {
      const inv = saveInvoice({ ...(invoice ? { id: invoice.id } : {}), ...common, dueDate, billingModel });
      toast(`${inv.number} saved`, "success");
      onSaved(preview ? inv.id : "");
    }
    onClose();
  };

  const title =
    mode === "INVOICE"
      ? invoice
        ? `Edit Invoice ${invoice.number}`
        : "Create Invoice / Cash Memo (INV)"
      : quote
        ? `Edit ${quote.number}`
        : kind === "PROFORMA"
          ? "Create Proforma Invoice / Quotation Invoice (PI)"
          : "Create Quotation / Estimate (QT)";

  return (
    <>
      <Frame
        open
        onClose={tryClose}
        error={error}
        title={title}
        subtitle={mode === "INVOICE" ? `Generates INV-XXXX-XXXXX • prepared by ${me.name}` : kind === "PROFORMA" ? "Generates PI-XXXX-XXXXX with advance payment request" : "Generates QT-XXXX-XXXXX (pure quote, client not paying yet)"}
        icon={mode === "INVOICE" ? "receipt" : "file-text"}
        width="max-w-6xl"
        footer={
          <>
            <span className="mr-auto text-xs text-slate-400">
              Grand Total: <b className="text-white font-mono text-sm">{money(totals.grandTotal)}</b>
            </span>
            <Btn onClick={tryClose}>Cancel</Btn>
            <Btn icon="save" onClick={() => save(false)}>
              Save
            </Btn>
            <Btn variant="amber" icon="eye" onClick={() => save(true)}>
              Save &amp; Preview
            </Btn>
          </>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" onChangeCapture={touch} onInputCapture={touch}>
          <div className="lg:col-span-2 space-y-5 min-w-0">
            {mode === "QUOTE" && !quote && (
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Document Kind</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-1.5">
                  {(
                    [
                      ["QUOTATION", "Price Estimate / Standard Quote", "Pure quotation: client is not paying anything now"],
                      ["PROFORMA", "Proforma Invoice (PI - Corporate / Work Order)", "Requests advance payment before delivery"],
                    ] as const
                  ).map(([k, t, d]) => (
                    <button
                      type="button"
                      key={k}
                      onClick={() => {
                        setKind(k);
                        setBillingModel(k === "PROFORMA" ? "ADVANCE_BALANCE" : "CASH_MEMO");
                      }}
                      className={cls(
                        "text-left p-3 rounded-xl border transition-colors",
                        kind === k ? (k === "PROFORMA" ? "border-indigo-500/60 bg-indigo-500/10" : "border-amber-500/60 bg-amber-500/10") : "border-slate-800 bg-slate-950/40 hover:border-slate-700",
                      )}
                    >
                      <p className={cls("text-xs font-bold", kind === k ? (k === "PROFORMA" ? "text-indigo-300" : "text-amber-300") : "text-slate-200")}>{t}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{d}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Full Name">
                <input
                  className={inputCls}
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  onFocus={() => setSuggestFor("name")}
                  onBlur={() => setTimeout(() => setSuggestFor((v) => (v === "name" ? null : v)), 150)}
                  placeholder="Customer name (leave empty for walk-in)"
                  autoComplete="off"
                />
              </Field>
              <Field label="Phone Number">
                <input
                  className={inputCls}
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  onFocus={() => setSuggestFor("phone")}
                  onBlur={() => setTimeout(() => setSuggestFor((v) => (v === "phone" ? null : v)), 150)}
                  placeholder="01XXXXXXXXX"
                  inputMode="tel"
                  autoComplete="off"
                />
              </Field>
              {suggestions.length > 0 && (
                <div className="sm:col-span-2 -mt-2 rounded-lg border border-slate-700 bg-slate-900 overflow-hidden">
                  <p className="px-3 pt-2 pb-1 text-[11px] text-slate-500">Saved customers — click to fill</p>
                  {suggestions.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickCustomer(c)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-slate-800 flex justify-between gap-3"
                    >
                      <span className="text-slate-200 truncate">{c.name}</span>
                      <span className="text-slate-500 whitespace-nowrap">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
              <Field label="Address" className="sm:col-span-2">
                <input className={inputCls} value={custAddress} onChange={(e) => setCustAddress(e.target.value)} placeholder="House, Road, Area, City" autoComplete="off" />
              </Field>
              {customer && <p className="sm:col-span-2 -mt-2 text-[11px] text-slate-500">Saved customer: {customer.name}{customer.phone ? ` · ${customer.phone}` : ""}</p>}
              <Field label="Date">
                <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              {mode === "INVOICE" && (
                <Field label="Payment Due Date">
                  <input type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </Field>
              )}
            </div>
            {useDealer && <p className="text-[11px] text-amber-300/80 -mt-2">★ {customer?.category === "DEALER" ? "Dealer" : "Designer"} customer — catalog items are added at Dealer Price where available.</p>}

            {/* Line items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Document Line Items</span>
                <span className="text-[11px] text-slate-500">{items.length} item(s)</span>
              </div>
              <div className="rounded-xl border border-slate-800 overflow-hidden">
                <div className="hidden md:grid grid-cols-[1fr_80px_90px_100px_90px_100px_56px] gap-2 px-3 py-2 bg-slate-950/60 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Description</span>
                  <span>Quantity</span>
                  <span>Unit</span>
                  <span>Rate (৳)</span>
                  <span>Discount</span>
                  <span className="text-right">Line Total (৳)</span>
                  <span />
                </div>
                {items.length === 0 && <div className="px-3 py-6 text-center text-xs text-slate-500">No items yet — search the catalog below or add a custom line.</div>}
                {items.map((it, idx) => (
                  <div key={it.id} className="grid grid-cols-2 md:grid-cols-[1fr_80px_90px_100px_90px_100px_56px] gap-2 px-3 py-2 border-t border-slate-800/80 items-center">
                    <input
                      className={cls(inputCls, "col-span-2 md:col-span-1 py-1.5")}
                      value={it.description}
                      onChange={(e) => setItem(it.id, { description: e.target.value })}
                      placeholder={it.unit === "LUMP" ? "Charge name (e.g. Condition charge)" : "Item / work description"}
                      autoFocus={focusLine?.id === it.id && focusLine.field === "name"}
                    />
                    {it.unit === "LUMP" ? (
                      <span className="text-center text-slate-500 text-sm" title="Amount-only line: no quantity">—</span>
                    ) : (
                      <NumInput min={0} step="any" className={cls(inputCls, "py-1.5 font-mono")} value={it.quantity} onChange={(n) => setItem(it.id, { quantity: n })} aria-label="Quantity" />
                    )}
                    <select
                      className={cls(inputCls, "py-1.5 text-xs")}
                      value={it.unit}
                      onChange={(e) => setItem(it.id, e.target.value === "LUMP" ? { unit: "LUMP", quantity: 1 } : { unit: e.target.value, quantity: it.unit === "LUMP" ? 1 : it.quantity })}
                      aria-label="Unit"
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {unitLabel(u)}
                        </option>
                      ))}
                    </select>
                    <NumInput
                      min={0}
                      step="any"
                      className={cls(inputCls, "py-1.5 font-mono")}
                      value={it.unitPrice}
                      onChange={(n) => setItem(it.id, { unitPrice: n })}
                      aria-label={it.unit === "LUMP" ? "Amount" : "Rate"}
                      placeholder={it.unit === "LUMP" ? "Amount" : "0"}
                      autoFocus={focusLine?.id === it.id && focusLine.field === "rate"}
                    />
                    <NumInput min={0} step="any" className={cls(inputCls, "py-1.5 font-mono")} value={it.lineDiscount} onChange={(n) => setItem(it.id, { lineDiscount: n })} aria-label="Line discount (৳)" title="Fixed taka discount on this line" />
                    <span className="text-right text-sm font-mono font-semibold text-white">{(it.quantity * it.unitPrice - (it.lineDiscount || 0)).toLocaleString("en-US", { maximumFractionDigits: 2 })}</span>
                    <div className="flex justify-end gap-0.5">
                      <div className="flex flex-col">
                        <button type="button" onClick={() => move(idx, -1)} className="text-slate-500 hover:text-white text-[10px] leading-none px-1" aria-label="Move up">
                          ▲
                        </button>
                        <button type="button" onClick={() => move(idx, 1)} className="text-slate-500 hover:text-white text-[10px] leading-none px-1" aria-label="Move down">
                          ▼
                        </button>
                      </div>
                      <button type="button" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))} className="p-1 text-slate-500 hover:text-red-400" aria-label="Remove line">
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                    <Icon name="search" size={14} />
                  </span>
                  <input className={cls(inputCls, "pl-9")} placeholder="+ Add Item from Catalog… (type name or SKU)" value={productQuery}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setHi(0);
                    }}
                    onKeyDown={(e) => {
                      if (!matches.length) return;
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setHi((h) => Math.min(h + 1, matches.length - 1));
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setHi((h) => Math.max(h - 1, 0));
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        addProduct(matches[Math.min(hi, matches.length - 1)].id);
                        touch();
                      } else if (e.key === "Escape") {
                        e.stopPropagation();
                        setProductQuery("");
                      }
                    }}
                  />
                  {matches.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
                      {matches.map((p, mi) => (
                        <button type="button" key={p.id} onClick={() => addProduct(p.id)} className={cls("w-full text-left px-3 py-2 hover:bg-slate-800 flex justify-between gap-3 text-xs", mi === hi && "bg-slate-800")}>
                          <span className="text-slate-200">
                            {p.name} <span className="text-slate-500 font-mono">{p.sku}</span>
                          </span>
                          <span className="font-mono text-amber-300 whitespace-nowrap">
                            {money(useDealer && p.dealerPrice > 0 ? p.dealerPrice : p.price)}/{p.unit.toLowerCase()}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <Btn icon="plus" onClick={addCustom}>
                  Custom Line
                </Btn>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500 mr-1">Add charge:</span>
                {(
                  [
                    ["FITTING", "Fitting charge", "Same quantity as the item above — just type the rate"],
                    ["CONDITION", "Condition charge", "One amount (quantity and rate stay blank on the print)"],
                    ["TRANSPORT", "Transport cost", "One amount — leave 0 to print dots and fill in by hand"],
                    ["OTHER", "Other charge", "Any other charge: type its name and amount"],
                  ] as const
                ).map(([k, label, tip]) => (
                  <button
                    key={k}
                    type="button"
                    title={tip}
                    onClick={() => addCharge(k)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <Icon name="plus" size={12} />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: pricing summary */}
          <div className={cls("space-y-4 lg:sticky self-start min-w-0", asPage ? "lg:top-32" : "lg:top-0")}>
            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4 space-y-3">
              <Field label="Discount (৳)">
                <NumInput min={0} step="any" className={cls(inputCls, "font-mono")} value={discountValue} onChange={(n) => setDiscountValue(n)} placeholder="0" />
              </Field>
              <Field label="Delivery (৳)">
                <NumInput min={0} className={cls(inputCls, "font-mono")} value={deliveryCharge} onChange={(n) => setDeliveryCharge(n)} />
              </Field>
            </div>

            <div className={cls("bg-slate-950/50 border border-slate-800 rounded-xl p-4 space-y-3", mode !== "QUOTE" && "hidden")}>
              {mode === "QUOTE" && (
                <Field label="Advance (৳)" hint="Amount the customer pays in advance — leave 0 if none">
                  <NumInput min={0} step="any" className={cls(inputCls, "font-mono")} value={advanceAmount} onChange={(n) => setAdvanceAmount(Math.max(0, n))} placeholder="0" />
                </Field>
              )}
            </div>

            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4 space-y-1.5 text-sm">
              <Row label="Gross Subtotal" value={money(totals.subtotal)} />
              {totals.lineDiscounts > 0 && <Row label="Line Discounts" value={`− ${money(totals.lineDiscounts)}`} tone="text-emerald-400" />}
              {totals.docDiscount > 0 && <Row label="Discount" value={`− ${money(totals.docDiscount)}`} tone="text-emerald-400" />}
              {totals.vat > 0 && <Row label={`Output VAT (${vatRate}%)`} value={money(totals.vat)} />}
              {totals.delivery > 0 && <Row label="Delivery / Transport" value={money(totals.delivery)} />}
              <div className="border-t border-slate-800 pt-2 mt-2 flex justify-between items-baseline">
                <span className="text-xs font-bold text-slate-300">Grand Total:</span>
                <span className="text-xl font-black font-mono text-amber-400">{money(totals.grandTotal)}</span>
              </div>
              {mode === "QUOTE" && advanceAmount > 0 && (
                <>
                  <Row label="Advance" value={money(advanceAmount)} tone="text-indigo-300" />
                  <Row label="Balance" value={money(Math.max(0, totals.grandTotal - advanceAmount))} />
                </>
              )}
              {totals.discountTotal > 0 && (
                <p className="text-[11px] text-slate-500 pt-1">
                  Total Discount ({discPct.toFixed(1)}%) • your limit: {cap}%
                </p>
              )}
            </div>
            {approval && (
              <div className="flex gap-2 p-3 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-200 text-xs">
                <Icon name="alert" size={16} className="shrink-0 mt-0.5" />
                <span>
                  Approval Required (Discount: {discPct.toFixed(1)}%). Your current role ({me.role}) can give up to {cap}%. This will be saved as <b>PENDING APPROVAL</b>.
                </span>
              </div>
            )}
            {mode === "INVOICE" && customer && customer.creditLimit > 0 && (
              <p className="text-[11px] text-slate-400">Credit limit for {customer.name}: {money(customer.creditLimit)} • Terms {customer.termsDays}d</p>
            )}
          </div>
        </div>
      </Frame>
    </>
  );
}

function Row({ label, value, tone = "text-slate-200" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-xs text-slate-400">{label}</span>
      <span className={cls("font-mono text-xs font-semibold", tone)}>{value}</span>
    </div>
  );
}
