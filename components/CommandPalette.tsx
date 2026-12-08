"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { NAV } from "./AppShell";
import { customerName, docTotals, useStore } from "@/lib/store";
import { sendHandoff, type Handoff } from "@/lib/handoff";
import { cls, money } from "@/lib/format";
import { toggleTheme } from "@/lib/theme";

interface Cmd {
  id: string;
  group: "Actions" | "Pages" | "Quotations" | "Invoices" | "Customers" | "Products";
  label: string;
  hint?: string;
  kw?: string;
  icon: string;
  run: () => void;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { db } = useStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const go = (path: string, h?: Handoff) => {
    onClose();
    router.push(path);
    if (h) sendHandoff(h);
  };

  const all = useMemo<Cmd[]>(() => {
    const actions: Cmd[] = [
      { id: "a-qt", group: "Actions", label: "New Estimate (QT)", kw: "quotation quote create add", icon: "plus", run: () => go("/quotations", { page: "quotations", open: "QT" }) },
      { id: "a-pi", group: "Actions", label: "New Proforma (PI)", kw: "proforma invoice quotation create add advance", icon: "file-text", run: () => go("/quotations", { page: "quotations", open: "PI" }) },
      { id: "a-inv", group: "Actions", label: "New Invoice / Cash Memo", kw: "bill create add inv", icon: "receipt", run: () => go("/invoices", { page: "invoices", open: "INV" }) },
      { id: "a-pay", group: "Actions", label: "Record Payment", kw: "receipt new add collect money", icon: "card", run: () => go("/payments", { page: "payments", open: "PAY" }) },
      { id: "a-cust", group: "Actions", label: "Add New Customer", kw: "client create new", icon: "users", run: () => go("/customers", { page: "customers", open: "CUST" }) },
      { id: "a-theme", group: "Actions", label: "Toggle Light / Dark Mode", kw: "theme appearance switch", icon: "sun", run: () => toggleTheme() },
      { id: "a-prod", group: "Actions", label: "Add Product", kw: "item catalog create new", icon: "package", run: () => go("/products", { page: "products", open: "PROD" }) },
    ];
    const pages: Cmd[] = NAV.map((n) => ({ id: "p" + n.href, group: "Pages", label: n.label, icon: n.icon, run: () => go(n.href) }));
    const text = q.trim().toLowerCase();
    const found: Cmd[] = [];
    if (text) {
      for (const x of db.quotations.filter((x) => `${x.number} ${customerName(db, x.customerId)} ${x.subject}`.toLowerCase().includes(text)).slice(0, 4))
        found.push({ id: x.id, group: "Quotations", label: x.number, hint: `${customerName(db, x.customerId)} • ${money(docTotals(x).grandTotal)}`, icon: "file-text", run: () => go("/quotations", { page: "quotations", search: x.number }) });
      for (const x of db.invoices.filter((x) => `${x.number} ${customerName(db, x.customerId)} ${x.subject}`.toLowerCase().includes(text)).slice(0, 4))
        found.push({ id: x.id, group: "Invoices", label: x.number, hint: `${customerName(db, x.customerId)} • ${money(docTotals(x).grandTotal)}`, icon: "receipt", run: () => go("/invoices", { page: "invoices", search: x.number }) });
      for (const x of db.customers.filter((x) => `${x.name} ${x.phone} ${x.address}`.toLowerCase().includes(text)).slice(0, 4))
        found.push({ id: x.id, group: "Customers", label: x.name, hint: x.phone, icon: "users", run: () => go("/customers", { page: "customers", search: x.name }) });
      for (const x of db.products.filter((x) => `${x.name} ${x.sku}`.toLowerCase().includes(text)).slice(0, 4))
        found.push({ id: x.id, group: "Products", label: x.name, hint: money(x.price), icon: "package", run: () => go("/products", { page: "products", search: x.sku || x.name }) });
    }
    const base = [...actions, ...pages].filter((c) => !text || text.split(/\s+/).every((w) => `${c.label} ${c.kw ?? ""}`.toLowerCase().includes(w)));
    return [...found, ...base];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, q]);

  const run = (c?: Cmd) => c?.run();

  return (
    <div className="fixed inset-0 z-[65] flex items-start justify-center pt-[12vh] px-4 bg-slate-950/70 backdrop-blur-sm print:hidden" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="animate-pop w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl shadow-slate-950/70 overflow-hidden">
        <div className="flex items-center gap-3 px-4 border-b border-slate-800">
          <Icon name="search" size={16} className="text-slate-500" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setHi(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHi((h) => Math.min(all.length - 1, h + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHi((h) => Math.max(0, h - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                run(all[hi]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search quotations, invoices, customers, products… or type a command"
            className="flex-1 bg-transparent py-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="text-[10px] text-slate-500 border border-slate-700 rounded px-1.5 py-0.5 font-mono">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[50vh] overflow-y-auto py-2">
          {all.length === 0 && <p className="px-4 py-6 text-center text-xs text-slate-500">Nothing found for “{q}”</p>}
          {all.map((c, i) => (
            <div key={c.id + c.group}>
              {(i === 0 || all[i - 1].group !== c.group) && <p className="px-4 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{c.group}</p>}
              <button
                type="button"
                ref={(el) => {
                  if (el && i === hi) el.scrollIntoView({ block: "nearest" });
                }}
                onMouseEnter={() => setHi(i)}
                onClick={() => run(c)}
                className={cls("w-full flex items-center gap-3 px-4 py-2 text-left text-xs", i === hi ? "bg-amber-500/15 text-white" : "text-slate-300")}
              >
                <Icon name={c.icon} size={15} className={i === hi ? "text-amber-400" : "text-slate-500"} />
                <span className="flex-1 truncate font-medium">{c.label}</span>
                {c.hint && <span className="text-[11px] text-slate-500 font-mono truncate max-w-[45%]">{c.hint}</span>}
              </button>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 px-4 py-2 border-t border-slate-800 text-[10px] text-slate-500">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>Esc close</span>
        </div>
      </div>
    </div>
  );
}
