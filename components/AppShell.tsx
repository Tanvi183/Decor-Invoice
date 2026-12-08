"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { CommandPalette } from "./CommandPalette";
import { confirmDialog, toast } from "./dialogs";
import { useStore } from "@/lib/store";
import { cls } from "@/lib/format";
import { toggleTheme, useTheme } from "@/lib/theme";

export const NAV = [
  { href: "/", label: "Dashboard", icon: "chart" },
  { href: "/quotations", label: "Quotations & PI", icon: "file-text" },
  { href: "/invoices", label: "Invoices", icon: "receipt" },
  { href: "/payments", label: "Payments", icon: "card" },
  { href: "/credit-notes", label: "Credit Notes", icon: "undo" },
  { href: "/customers", label: "Customers", icon: "users" },
  { href: "/products", label: "Products", icon: "package" },
  { href: "/estimator", label: "Estimator", icon: "calculator" },
  { href: "/reports", label: "Reports", icon: "chart" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export function ShopLogo({ className = "h-9 w-9", textSize = "text-lg" }: { className?: string; textSize?: string }) {
  const { db } = useStore();
  const s = db.settings;
  if (s.logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={s.logo} alt={s.shopName} className={cls(className, "object-contain")} style={{ width: "auto" }} />;
  }
  const initials = s.shopName
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <div className={cls(className, "rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-black flex items-center justify-center", textSize)}>
      {initials || "S"}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { db, me, fy, today, setCurrentUser, clearTransactions, cloud, syncStatus, syncError, signOut } = useStore();
  const pathname = usePathname();
  const theme = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const prevStatus = useRef(syncStatus);
  const s = db.settings;

  // Ctrl/⌘ + K opens the command palette
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, []);

  // Number fields: selecting the whole value on focus makes typing over "0" effortless
  useEffect(() => {
    let fresh: HTMLInputElement | null = null;
    const focus = (e: FocusEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement && t.type === "number") {
        fresh = t;
        t.select();
      }
    };
    const up = (e: MouseEvent) => {
      if (fresh && e.target === fresh) e.preventDefault();
      fresh = null;
    };
    document.addEventListener("focusin", focus);
    document.addEventListener("mouseup", up);
    return () => {
      document.removeEventListener("focusin", focus);
      document.removeEventListener("mouseup", up);
    };
  }, []);

  // Tab title follows the page
  const pageLabel = NAV.find((n) => (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)))?.label;

  // Tell the user when the connection comes back
  useEffect(() => {
    const prev = prevStatus.current;
    prevStatus.current = syncStatus;
    if (cloud && prev === "offline" && syncStatus === "synced") toast("Back online — all changes are saved", "success");
  }, [syncStatus, cloud]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const navLinks = (mobile: boolean) =>
    NAV.map((n) => {
      const active = isActive(n.href);
      return (
        <Link
          key={n.href}
          href={n.href}
          onClick={() => setMenuOpen(false)}
          className={cls(
            "flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all",
            mobile && "py-2.5",
            active ? "bg-amber-500 text-slate-950 font-semibold shadow-sm shadow-amber-500/20" : "text-slate-300 hover:text-white hover:bg-slate-800/80",
          )}
        >
          <Icon name={n.icon} size={15} className={active ? "text-slate-950" : "text-slate-400"} />
          {n.label}
        </Link>
      );
    });

  return (
    <>
      <title>{`${pageLabel ? pageLabel + " · " : ""}${s.shopName}`}</title>
      <header className="sticky top-0 z-40 bg-slate-900/90 backdrop-blur-md border-b border-slate-800/80 text-white shadow-xl shadow-slate-950/20 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <Link className="flex items-center gap-3 group" href="/">
                <div className="bg-slate-800/60 p-1 rounded-xl border border-slate-700/60 shadow-sm group-hover:border-amber-500/50 transition-colors">
                  <div className="group-hover:scale-105 transition-transform">
                    <ShopLogo />
                  </div>
                </div>
                <div className="hidden sm:block">
                  <div className="flex items-center gap-2">
                    <span className="font-bold tracking-tight text-lg text-white">{s.shopName}</span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">৳ BDT</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Invoice &amp; Billing System • FY {fy.label}</p>
                </div>
              </Link>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={() => setPalette(true)}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-xs text-slate-400 hover:text-white hover:border-slate-600 transition-colors"
                aria-label="Search and commands"
              >
                <Icon name="search" size={14} />
                <span className="hidden lg:inline">Search…</span>
                <kbd className="hidden lg:inline text-[10px] font-mono text-slate-500 border border-slate-700 rounded px-1.5 py-0.5">Ctrl K</kbd>
              </button>
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg bg-slate-800/80 border border-slate-700/60 text-slate-300 hover:text-white hover:border-slate-600 transition-colors"
                aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                title={theme === "light" ? "Dark mode" : "Light mode"}
              >
                <Icon name={theme === "light" ? "moon" : "sun"} size={15} />
              </button>
              <button onClick={() => setPalette(true)} className="md:hidden p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white border border-slate-700" aria-label="Search">
                <Icon name="search" size={15} />
              </button>
              <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-xs text-slate-300">
                <Icon name="clock" size={14} className="text-slate-400" />
                <span>
                  Today: <strong className="text-white font-mono">{today}</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1">
                <div
                  title={!cloud ? "Local mode — data is saved in this browser only" : syncStatus === "synced" ? "All changes saved online" : syncStatus === "syncing" ? "Saving…" : syncStatus === "offline" ? "Offline — changes will upload when you reconnect" : `Sync problem: ${syncError}`}
                  className={cls(
                    "w-2 h-2 rounded-full shrink-0",
                    !cloud ? "bg-slate-500" : syncStatus === "synced" ? "bg-emerald-400 animate-pulse" : syncStatus === "syncing" ? "bg-amber-400 animate-ping" : "bg-red-500",
                  )}
                />
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-xs font-semibold text-slate-200">{me.name}</span>
                  <span className="text-[10px] text-amber-400 uppercase tracking-wider font-mono font-medium">{me.role}</span>
                </div>
                {cloud ? (
                  <button
                    onClick={() => void signOut()}
                    title={`Signed in as ${cloud.member.email} — click to sign out`}
                    className="flex items-center gap-1 text-xs text-slate-300 hover:text-red-300 pl-2 border-l border-slate-700 ml-1 py-1"
                  >
                    Sign out
                  </button>
                ) : (
                <select
                  aria-label="Switch Staff Role"
                  value={me.id}
                  onChange={(e) => setCurrentUser(e.target.value)}
                  className="bg-transparent text-xs text-slate-300 focus:outline-none cursor-pointer pl-1 border-l border-slate-700 ml-1 py-1 max-w-[120px] sm:max-w-none"
                >
                  {s.staff.map((u) => (
                    <option key={u.id} value={u.id} className="bg-slate-900 text-white">
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
                )}
              </div>
              <button
                title="Clear all transaction data"
                onClick={async () => {
                  if (me.role !== "OWNER") return toast("Only the OWNER can clear transaction data.", "warn");
                  const ok = await confirmDialog(
                    `Delete ALL quotations, invoices, payments and credit notes?\n\nCustomers, products and settings are kept.${cloud ? "\nThis affects EVERY device and staff member of this shop." : ""}\nTip: download a backup from Settings first.`,
                    { title: "Clear all transactions?", confirmLabel: "Delete everything", danger: true },
                  );
                  if (ok) {
                    clearTransactions();
                    toast("All transactions cleared", "success");
                  }
                }}
                className="p-2 rounded-lg bg-slate-800 text-slate-400 hover:text-red-400 hover:bg-slate-700 transition-colors border border-slate-700"
              >
                <Icon name="trash" size={15} />
              </button>
              <button onClick={() => setMenuOpen((v) => !v)} className="md:hidden p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white border border-slate-700" aria-label="Toggle Navigation Menu">
                <Icon name={menuOpen ? "x" : "menu"} size={18} />
              </button>
            </div>
          </div>
        </div>
        <nav className="hidden md:block bg-slate-950/70 border-t border-slate-800/80 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex space-x-1 overflow-x-auto py-2 scrollbar-none">{navLinks(false)}</div>
          </div>
        </nav>
        {menuOpen && (
          <nav className="md:hidden bg-slate-950/95 border-t border-slate-800/80 px-4 py-3 grid grid-cols-2 gap-1">{navLinks(true)}</nav>
        )}
      </header>
      {cloud && (syncStatus === "offline" || syncStatus === "error") && (
        <div role="status" className={cls("print:hidden text-center text-xs py-2 px-4", syncStatus === "offline" ? "bg-amber-500/15 text-amber-200 border-b border-amber-500/30" : "bg-red-500/15 text-red-200 border-b border-red-500/30")}>
          {syncStatus === "offline" ? "You're offline. Your changes are kept on this device and will upload automatically when you reconnect." : `Sync problem: ${syncError}`}
        </div>
      )}
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 print:p-0 print:max-w-none">{children}</main>
      <footer className="print:hidden border-t border-slate-800/60 py-5 text-center text-[11px] text-slate-500">
        {s.shopName} • Quotation, Invoice &amp; Billing System •{" "}
        {cloud ? `Signed in as ${cloud.member.email} • data is saved online` : "Local mode: data is saved in this browser only. Back it up from Settings."}
      </footer>
    </>
  );
}
