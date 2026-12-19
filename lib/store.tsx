"use client";


import { confirmDialog, toast } from "@/components/dialogs";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  Allocation,
  Customer,
  CreditNote,
  DB,
  Invoice,
  LineItem,
  Payment,
  Product,
  Quotation,
  QuoteStatus,
  Settings,
  Staff,
  Totals,
} from "./types";
import { addDays, calcTotals, daysBetween, discountPercent, fiscalYear, round2, todayISO, uid } from "./format";
import { freshDB } from "./seed";
import { CloudSync, ROLE_TITLE, loadShop, rebase, pendingNumbers, type CloudInfo, type SyncStatus } from "./cloud";

const KEY = "shop-billing-db-v1";

/* ------------------------------------------------------------------ */
/* Derived helpers (pure)                                              */
/* ------------------------------------------------------------------ */

const OLD_TERMS_TAIL = "\nAll transportation costs must be borne by the customer.";
/** Old default terms had a third line that the shop's pad does not print. */
function upgradeTerms<T extends { quoteTerms: string; invoiceTerms: string }>(st: T): T {
  const fix = (t: string) => (t.endsWith(OLD_TERMS_TAIL) && t.startsWith("Product Charge 50% advance") ? t.slice(0, -OLD_TERMS_TAIL.length) : t);
  return { ...st, quoteTerms: fix(st.quoteTerms), invoiceTerms: fix(st.invoiceTerms) };
}

/** Advance (taka) a quotation / proforma asks for: the typed amount, or the older percentage. */
export function quoteAdvance(q: Pick<Quotation, "advanceAmount" | "advancePercent">, grandTotal: number): number {
  if (q.advanceAmount != null) return Math.min(Math.max(0, q.advanceAmount), grandTotal);
  return Math.round(((grandTotal * (q.advancePercent || 0)) / 100) * 100) / 100;
}

export function docTotals(d: Pick<Quotation, "items" | "discountType" | "discountValue" | "vatRate" | "deliveryCharge">): Totals {
  return calcTotals(d.items, d.discountType, d.discountValue, d.vatRate, d.deliveryCharge);
}

export type InvoiceStatus = "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE" | "VOID";

export interface InvoiceInfo {
  totals: Totals;
  paid: number;
  pending: number;
  credited: number;
  balance: number;
  status: InvoiceStatus;
  daysOverdue: number;
}

export function invoiceInfo(db: DB, inv: Invoice, today = todayISO()): InvoiceInfo {
  const totals = docTotals(inv);
  let paid = 0;
  let pending = 0;
  for (const p of db.payments) {
    for (const a of p.allocations) {
      if (a.invoiceId !== inv.id) continue;
      if (p.status === "CLEARED") paid += a.amount;
      else if (p.status === "PENDING") pending += a.amount;
    }
  }
  const credited = db.creditNotes
    .filter((c) => c.invoiceId === inv.id)
    .reduce((s, c) => s + creditNoteTotal(c), 0);
  const balance = round2(Math.max(0, totals.grandTotal - paid - credited));
  const daysOverdue = Math.max(0, daysBetween(inv.dueDate, today));
  let status: InvoiceStatus;
  if (inv.voided) status = "VOID";
  else if (balance <= 0.009) status = "PAID";
  else if (daysOverdue > 0) status = "OVERDUE";
  else if (paid > 0 || credited > 0) status = "PARTIAL";
  else status = "UNPAID";
  return { totals, paid: round2(paid), pending: round2(pending), credited: round2(credited), balance, status, daysOverdue };
}

export function creditNoteTotal(c: CreditNote): number {
  const gross = c.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  return round2(gross - (gross * (c.restockingFeePercent || 0)) / 100);
}

/** Unallocated cleared money a customer has paid in advance (store credit). */
export function customerAdvance(db: DB, customerId: string): number {
  let v = 0;
  for (const p of db.payments) {
    if (p.customerId !== customerId || p.status !== "CLEARED") continue;
    v += p.amount - p.allocations.reduce((s, a) => s + a.amount, 0);
  }
  return round2(v);
}

export function customerDue(db: DB, customerId: string): number {
  return round2(
    db.invoices
      .filter((i) => i.customerId === customerId && !i.voided)
      .reduce((s, i) => s + invoiceInfo(db, i).balance, 0),
  );
}

export function fifoAllocate(db: DB, customerId: string, amount: number, excludePaymentId?: string): Allocation[] {
  const dbView = excludePaymentId ? { ...db, payments: db.payments.filter((p) => p.id !== excludePaymentId) } : db;
  const open = dbView.invoices
    .filter((i) => i.customerId === customerId && !i.voided)
    .map((i) => ({ inv: i, info: invoiceInfo(dbView, i) }))
    .filter((x) => x.info.balance - x.info.pending > 0.009)
    .sort((a, b) => a.inv.date.localeCompare(b.inv.date) || a.inv.number.localeCompare(b.inv.number));
  let left = amount;
  const out: Allocation[] = [];
  for (const { inv, info } of open) {
    if (left <= 0.009) break;
    const take = round2(Math.min(left, info.balance - info.pending));
    out.push({ invoiceId: inv.id, amount: take });
    left = round2(left - take);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

export type DraftSeed = { items: LineItem[]; subject?: string; kind?: Quotation["kind"] } | null;

interface StoreApi {
  db: DB;
  me: Staff;
  fy: ReturnType<typeof fiscalYear>;
  today: string;
  draftSeed: DraftSeed;
  setDraftSeed: (d: DraftSeed) => void;
  setCurrentUser: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  saveCustomer: (c: Partial<Customer> & { name: string }) => Customer;
  deleteCustomer: (id: string) => string | null;
  saveProduct: (p: Partial<Product> & { name: string }) => Product;
  deleteProduct: (id: string) => void;
  saveQuotation: (q: Partial<Quotation> & Pick<Quotation, "kind" | "customerId" | "items">) => Quotation;
  setQuotationStatus: (id: string, status: QuoteStatus) => void;
  duplicateQuotation: (id: string) => Quotation | null;
  promoteToProforma: (id: string, advanceAmount: number) => Quotation | null;
  convertToInvoice: (quotationId: string) => Invoice | null;
  deleteQuotation: (id: string) => void;
  saveInvoice: (i: Partial<Invoice> & Pick<Invoice, "customerId" | "items">) => Invoice;
  voidInvoice: (id: string) => void;
  recordPayment: (p: Omit<Payment, "id" | "number" | "createdAt" | "createdBy" | "allocations"> & { allocations?: Allocation[] }) => Payment;
  setPaymentStatus: (id: string, status: Payment["status"]) => void;
  deletePayment: (id: string) => void;
  saveCreditNote: (c: Omit<CreditNote, "id" | "number" | "createdAt" | "createdBy">) => CreditNote;
  replaceDB: (db: DB) => void;
  clearTransactions: () => void;
  factoryReset: () => void;
  needsApproval: (t: Totals) => boolean;
  /** Set when signed in to Supabase; null in local (this-browser-only) mode. */
  cloud: CloudInfo | null;
  syncStatus: SyncStatus;
  syncError: string;
  signOut: () => Promise<void>;
}

const Ctx = createContext<StoreApi | null>(null);

/** Latest DB, read synchronously by mutations so chained actions always see fresh data (single provider per app). */
let latest: DB | null = null;
/** Active cloud sync engine (cloud mode only). */
let sync: CloudSync | null = null;

const cacheKey = (shopId: string) => `shop-cache-v1-${shopId}`;

function saveCache(cloud: CloudInfo) {
  if (!latest || !sync) return;
  try {
    localStorage.setItem(cacheKey(cloud.shopId), JSON.stringify({ db: latest, base: sync.base }));
  } catch {
    /* cache is best-effort */
  }
}

export function clearShopCaches() {
  for (const k of Object.keys(localStorage)) if (k.startsWith("shop-cache-v1-")) localStorage.removeItem(k);
}

function migrate(raw: unknown): DB {
  const base = freshDB();
  if (!raw || typeof raw !== "object") return base;
  const d = raw as Partial<DB>;
  return {
    ...base,
    ...d,
    settings: { ...upgradeTerms({ ...base.settings, ...(d.settings ?? {}) }), discountCaps: { ...base.settings.discountCaps, ...(d.settings?.discountCaps ?? {}) } },
    counters: d.counters ?? {},
    activity: d.activity ?? [],
  };
}

export function StoreProvider({ children, cloud = null }: { children: React.ReactNode; cloud?: CloudInfo | null }) {
  const [db, setDb] = useState<DB | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("synced");
  const [syncError, setSyncError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [draftSeed, setDraftSeed] = useState<DraftSeed>(null);
  const [today, setToday] = useState("");

  useEffect(() => {
    if (cloud) return startCloud(cloud);
    let loaded: DB;
    try {
      const s = localStorage.getItem(KEY);
      loaded = s ? migrate(JSON.parse(s)) : freshDB();
    } catch {
      loaded = freshDB();
    }
    latest = loaded;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setDb(loaded);
    setToday(todayISO());
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) {
        const next = migrate(JSON.parse(e.newValue));
        latest = next;
        setDb(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);

    function startCloud(info: CloudInfo) {
      let cancelled = false;
      const patch = (fn: (cur: DB, base: DB) => void) => {
        if (!latest || !sync) return;
        const next = structuredClone(latest);
        fn(next, sync.base);
        latest = next;
        setDb(next);
        saveCache(info);
      };
      const onStatus = (s: SyncStatus, err?: string) => {
        setSyncStatus(s);
        setSyncError(err ?? "");
      };
      const onOnline = () => sync?.schedule(0);
      window.addEventListener("online", onOnline);
      const onLeave = (e: BeforeUnloadEvent) => {
        if (sync?.hasPending()) e.preventDefault();
      };
      window.addEventListener("beforeunload", onLeave);

      (async () => {
        let current: DB;
        let base: DB;
        let cached: { db: DB; base: DB } | null = null;
        try {
          const raw = localStorage.getItem(cacheKey(info.shopId));
          cached = raw ? JSON.parse(raw) : null;
        } catch {
          cached = null;
        }
        try {
          base = migrate(await loadShop(info.client, info.shopId, freshDB()));
          current = base;
          // Re-apply edits made offline that never reached the server.
          if (cached) {
            const probe = new CloudSync(info, cached.base, () => cached!.db, () => {}, () => {});
            if (probe.hasPending()) current = migrate(rebase(base, cached.base, cached.db));
          }
        } catch (e) {
          if (!cached) {
            if (!cancelled) setLoadError((e as Error).message || "Could not reach the server.");
            return;
          }
          current = migrate(cached.db);
          base = migrate(cached.base);
          onStatus("offline");
        }
        if (cancelled) return;
        latest = current;
        sync = new CloudSync(info, base, () => latest!, patch, onStatus, (msg) => setTimeout(() => toast(msg, "error"), 0));
        sync.subscribe();
        setDb(current);
        setToday(todayISO());
        sync.schedule(0);
      })();

      return () => {
        cancelled = true;
        window.removeEventListener("online", onOnline);
        window.removeEventListener("beforeunload", onLeave);
        sync?.stop();
        sync = null;
        latest = null;
      };
    }
  }, [cloud]);

  /** Apply a mutation to the latest DB synchronously, persist and re-render. */
  const mutate = useCallback(<T,>(fn: (d: DB) => T, log?: string): T => {
    const cur = latest;
    if (!cur) throw new Error("Store not ready");
    const next: DB = structuredClone(cur);
    const result = fn(next);
    if (log) {
      const who = cloud ? cloud.member.name : next.settings.staff.find((s) => s.id === next.currentUserId)?.name;
      next.activity = [{ id: uid("a"), at: new Date().toISOString(), user: who ?? "—", text: log }, ...next.activity].slice(0, 200);
    }
    latest = next;
    setDb(next);
    if (cloud) {
      saveCache(cloud);
      sync?.schedule();
      return result;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) {
      toast("Could not save data — browser storage may be full (a very large logo can cause this).", "error");
      console.error(e);
    }
    return result;
  }, [cloud]);

  const api = useMemo<StoreApi | null>(() => {
    if (!db || !today) return null;
    const fy = fiscalYear(today);
    const me: Staff = cloud
      ? { id: cloud.member.userId, name: cloud.member.name, role: cloud.member.role, title: ROLE_TITLE[cloud.member.role] }
      : (db.settings.staff.find((s) => s.id === db.currentUserId) ?? db.settings.staff[0]);
    const now = () => new Date().toISOString();

    const nextNumber = (d: DB, prefix: string) => {
      const key = `${prefix}-${fy.code}`;
      d.counters[key] = (d.counters[key] ?? 0) + 1;
      const num = `${key}-${String(d.counters[key]).padStart(5, "0")}`;
      if (cloud) pendingNumbers.add(num); // server assigns the final, gap-free number
      return num;
    };

    const needsApproval = (t: Totals) => {
      const cap = db.settings.discountCaps[me.role] ?? 0;
      return discountPercent(t) > cap + 0.0001;
    };

    return {
      db,
      me,
      fy,
      today,
      draftSeed,
      setDraftSeed,
      needsApproval,
      cloud,
      syncStatus,
      syncError,
      signOut: async () => {
        if (!cloud) return;
        if (sync?.hasPending() && !(await confirmDialog("They will be lost.", { title: "Some changes have not reached the server yet. Sign out anyway?", confirmLabel: "Sign out", danger: true }))) return;
        clearShopCaches();
        await cloud.client.auth.signOut();
      },
      setCurrentUser: (id) => mutate((d) => void (d.currentUserId = id)),
      updateSettings: (patch) => mutate((d) => void (d.settings = { ...d.settings, ...patch }), "Updated shop settings"),

      saveCustomer: (c) =>
        mutate((d) => {
          const existing = c.id ? d.customers.find((x) => x.id === c.id) : undefined;
          if (existing) {
            Object.assign(existing, c);
            return existing;
          }
          const created: Customer = {
            id: uid("c"),
            phone: "",
            email: "",
            address: "",
            category: "RETAIL",
            bin: "",
            creditLimit: 0,
            termsDays: 0,
            notes: "",
            createdAt: today,
            ...c,
          } as Customer;
          d.customers.push(created);
          return created;
        }, `Saved customer ${c.name}`),

      deleteCustomer: (id) => {
        const used =
          db.quotations.some((q) => q.customerId === id) ||
          db.invoices.some((i) => i.customerId === id) ||
          db.payments.some((p) => p.customerId === id);
        if (used) return "This customer has documents or payments and cannot be deleted.";
        mutate((d) => void (d.customers = d.customers.filter((c) => c.id !== id)), "Deleted a customer");
        return null;
      },

      saveProduct: (p) =>
        mutate((d) => {
          const existing = p.id ? d.products.find((x) => x.id === p.id) : undefined;
          if (existing) {
            Object.assign(existing, p);
            return existing;
          }
          const created: Product = {
            id: uid("p"),
            sku: "",
            category: "OTHERS",
            unit: "PIECE",
            price: 0,
            dealerPrice: 0,
            vatRate: 0,
            spec: "",
            returnable: true,
            warrantyYears: 0,
            stock: null,
            ...p,
          } as Product;
          d.products.push(created);
          return created;
        }, `Saved product ${p.name}`),

      deleteProduct: (id) => mutate((d) => void (d.products = d.products.filter((p) => p.id !== id)), "Deleted a product"),

      saveQuotation: (q) =>
        mutate((d) => {
          const totals = docTotals({
            items: q.items,
            discountType: q.discountType ?? "PERCENT",
            discountValue: q.discountValue ?? 0,
            vatRate: q.vatRate ?? 0,
            deliveryCharge: q.deliveryCharge ?? 0,
          });
          const approval = needsApproval(totals);
          const existing = q.id ? d.quotations.find((x) => x.id === q.id) : undefined;
          if (existing) {
            const wasIssued = existing.status !== "DRAFT" && existing.status !== "PENDING_APPROVAL";
            Object.assign(existing, q, { updatedAt: now() });
            if (wasIssued) existing.revision = (existing.revision ?? 0) + 1;
            if (approval) existing.status = "PENDING_APPROVAL";
            else if (existing.status === "PENDING_APPROVAL") existing.status = "DRAFT";
            return existing;
          }
          const date = q.date ?? today;
          const created: Quotation = {
            id: uid("q"),
            number: nextNumber(d, q.kind === "PROFORMA" ? "PI" : "QT"),
            subject: "",
            date,
            validUntil: addDays(date, d.settings.quoteValidityDays),
            discountType: "PERCENT",
            discountValue: 0,
            vatRate: d.settings.defaultVatRate,
            deliveryCharge: 0,
            notes: "",
            advancePercent: q.kind === "PROFORMA" ? 50 : 0,
            billingModel: q.kind === "PROFORMA" ? "ADVANCE_BALANCE" : "CASH_MEMO",
            revision: 0,
            createdBy: me.name,
            createdAt: now(),
            updatedAt: now(),
            ...q,
            status: approval ? "PENDING_APPROVAL" : (q.status ?? "DRAFT"),
          } as Quotation;
          d.quotations.unshift(created);
          return created;
        }, `Saved ${q.kind === "PROFORMA" ? "proforma" : "quotation"}${q.number ? " " + q.number : ""}`),

      setQuotationStatus: (id, status) =>
        mutate((d) => {
          const q = d.quotations.find((x) => x.id === id);
          if (q) {
            q.status = status;
            q.updatedAt = now();
          }
        }, `Marked quotation ${status.toLowerCase().replace("_", " ")}`),

      duplicateQuotation: (id) =>
        mutate((d) => {
          const src = d.quotations.find((x) => x.id === id);
          if (!src) return null;
          const copy: Quotation = {
            ...structuredClone(src),
            id: uid("q"),
            number: nextNumber(d, src.kind === "PROFORMA" ? "PI" : "QT"),
            date: today,
            validUntil: addDays(today, d.settings.quoteValidityDays),
            status: "DRAFT",
            revision: 0,
            invoiceId: undefined,
            items: src.items.map((i) => ({ ...i, id: uid("l") })),
            createdBy: me.name,
            createdAt: now(),
            updatedAt: now(),
          };
          d.quotations.unshift(copy);
          return copy;
        }, "Duplicated a quotation"),

      promoteToProforma: (id, advanceAmount) =>
        mutate((d) => {
          const src = d.quotations.find((x) => x.id === id);
          if (!src) return null;
          const total = docTotals(src).grandTotal;
          const amount = Math.min(Math.max(0, advanceAmount), total);
          const advancePercent = total > 0 ? Math.round((amount / total) * 10000) / 100 : 0;
          const pi: Quotation = {
            ...structuredClone(src),
            id: uid("q"),
            kind: "PROFORMA",
            number: nextNumber(d, "PI"),
            date: today,
            validUntil: addDays(today, d.settings.quoteValidityDays),
            status: "SENT",
            advancePercent,
            advanceAmount: amount,
            billingModel: "ADVANCE_BALANCE",
            revision: 0,
            notes: src.notes ? src.notes : `Ref Quote: ${src.number}`,
            createdBy: me.name,
            createdAt: now(),
            updatedAt: now(),
          };
          src.status = "CONVERTED";
          d.quotations.unshift(pi);
          return pi;
        }, "Promoted estimate to proforma invoice"),

      convertToInvoice: (quotationId) =>
        mutate((d) => {
          const q = d.quotations.find((x) => x.id === quotationId);
          if (!q) return null;
          if (q.invoiceId) return d.invoices.find((i) => i.id === q.invoiceId) ?? null;
          const cust = d.customers.find((c) => c.id === q.customerId);
          const due = addDays(today, cust?.termsDays || d.settings.invoiceDueDays);
          const inv: Invoice = {
            id: uid("i"),
            number: nextNumber(d, "INV"),
            customerId: q.customerId,
            subject: q.subject,
            date: today,
            dueDate: due,
            items: q.items.map((i) => ({ ...i, id: uid("l") })),
            discountType: q.discountType,
            discountValue: q.discountValue,
            vatRate: q.vatRate,
            deliveryCharge: q.deliveryCharge,
            notes: q.notes,
            quotationId: q.id,
            billingModel: q.billingModel,
            voided: false,
            createdBy: me.name,
            createdAt: now(),
            updatedAt: now(),
          };
          d.invoices.unshift(inv);
          q.status = "CONVERTED";
          q.invoiceId = inv.id;
          // Any unallocated advance this customer already paid is applied to the new invoice automatically.
          applyAdvance(d, inv);
          return inv;
        }, "Converted quotation to invoice"),

      deleteQuotation: (id) => mutate((d) => void (d.quotations = d.quotations.filter((q) => q.id !== id)), "Deleted a quotation"),

      saveInvoice: (i) =>
        mutate((d) => {
          const existing = i.id ? d.invoices.find((x) => x.id === i.id) : undefined;
          if (existing) {
            Object.assign(existing, i, { updatedAt: now() });
            return existing;
          }
          const date = i.date ?? today;
          const cust = d.customers.find((c) => c.id === i.customerId);
          const inv: Invoice = {
            id: uid("i"),
            number: nextNumber(d, "INV"),
            subject: "",
            date,
            dueDate: addDays(date, cust?.termsDays || d.settings.invoiceDueDays),
            discountType: "PERCENT",
            discountValue: 0,
            vatRate: d.settings.defaultVatRate,
            deliveryCharge: 0,
            notes: "",
            billingModel: "CASH_MEMO",
            voided: false,
            createdBy: me.name,
            createdAt: now(),
            updatedAt: now(),
            ...i,
          } as Invoice;
          d.invoices.unshift(inv);
          applyAdvance(d, inv);
          return inv;
        }, "Saved invoice"),

      voidInvoice: (id) =>
        mutate((d) => {
          const inv = d.invoices.find((x) => x.id === id);
          if (!inv) return;
          inv.voided = true;
          // release allocations back to customer advance
          for (const p of d.payments) p.allocations = p.allocations.filter((a) => a.invoiceId !== id);
        }, "Voided an invoice"),

      recordPayment: (p) =>
        mutate((d) => {
          const allocations = p.allocations ?? fifoAllocate(d, p.customerId, p.amount);
          const pay: Payment = {
            ...p,
            id: uid("m"),
            number: nextNumber(d, "MR"),
            allocations,
            createdBy: me.name,
            createdAt: now(),
          };
          d.payments.unshift(pay);
          return pay;
        }, `Recorded payment`),

      setPaymentStatus: (id, status) =>
        mutate((d) => {
          const p = d.payments.find((x) => x.id === id);
          if (p) p.status = status;
        }, `Payment marked ${status.toLowerCase()}`),

      deletePayment: (id) => mutate((d) => void (d.payments = d.payments.filter((p) => p.id !== id)), "Deleted a payment"),

      saveCreditNote: (c) =>
        mutate((d) => {
          const cn: CreditNote = { ...c, id: uid("n"), number: nextNumber(d, "CN"), createdBy: me.name, createdAt: now() };
          d.creditNotes.unshift(cn);
          // If the credit exceeds the invoice balance, trim allocations so the excess becomes customer advance.
          const inv = d.invoices.find((i) => i.id === c.invoiceId);
          if (inv) {
            const info = invoiceInfo(d, inv);
            let over = round2(info.paid + info.credited - info.totals.grandTotal);
            if (over > 0) {
              for (const p of d.payments) {
                for (const a of p.allocations) {
                  if (a.invoiceId !== inv.id || over <= 0) continue;
                  const cut = Math.min(a.amount, over);
                  a.amount = round2(a.amount - cut);
                  over = round2(over - cut);
                }
                p.allocations = p.allocations.filter((a) => a.amount > 0);
              }
            }
          }
          return cn;
        }, "Issued credit note"),

      replaceDB: (next) =>
        mutate((d) => {
          const m = migrate(next);
          Object.assign(d, m);
        }, "Restored data from backup"),

      clearTransactions: () => {
        mutate((d) => {
          d.quotations = [];
          d.invoices = [];
          d.payments = [];
          d.creditNotes = [];
          d.counters = {};
        }, "Cleared all transaction data");
        if (cloud) void cloud.client.rpc("reset_counters", { p_shop: cloud.shopId }).then(({ error }) => error && toast("Could not reset numbering: " + error.message, "error"));
      },

      factoryReset: () => {
        if (cloud) return toast("Factory reset is not available for an online shop. Use Clear Transactions instead.", "warn");
        mutate((d) => {
          Object.assign(d, freshDB());
        });
      },
    };

    function applyAdvance(d: DB, inv: Invoice) {
      let need = invoiceInfo(d, inv).balance;
      for (const p of [...d.payments].reverse()) {
        if (need <= 0.009) break;
        if (p.customerId !== inv.customerId || p.status !== "CLEARED") continue;
        const free = round2(p.amount - p.allocations.reduce((s, a) => s + a.amount, 0));
        if (free <= 0.009) continue;
        const take = round2(Math.min(free, need));
        p.allocations.push({ invoiceId: inv.id, amount: take });
        need = round2(need - take);
      }
    }
  }, [db, today, draftSeed, mutate, cloud, syncStatus, syncError]);

  if (loadError) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen p-6">
        <div className="max-w-md text-center space-y-3">
          <p className="text-red-300 font-bold">Could not load your shop data</p>
          <p className="text-xs text-slate-400">{loadError}</p>
          <button onClick={() => location.reload()} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!api) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen">
        <div className="flex items-center gap-3 text-slate-400 text-sm">
          <div className="w-4 h-4 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
          Loading billing workspace…
        </div>
      </div>
    );
  }
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useStore(): StoreApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside provider");
  return v;
}

export function customerName(db: DB, id: string) {
  return db.customers.find((c) => c.id === id)?.name ?? "Walk-in Customer";
}
