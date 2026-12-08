"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import { useStore } from "@/lib/store";
import { cls } from "@/lib/format";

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
  const [menuOpen, setMenuOpen] = useState(false);
  const s = db.settings;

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
                onClick={() => {
                  if (me.role !== "OWNER") return alert("Only the OWNER can clear transaction data.");
                  if (cloud && !confirm("This deletes the data for EVERY device and staff member of this shop. Continue?")) return;
                  if (confirm("Delete ALL quotations, invoices, payments and credit notes?\n\nCustomers, products and settings are kept. Tip: download a backup from Settings first.")) clearTransactions();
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
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 print:p-0 print:max-w-none">{children}</main>
      <footer className="print:hidden border-t border-slate-800/60 py-5 text-center text-[11px] text-slate-500">
        {s.shopName} • Quotation, Invoice &amp; Billing System •{" "}
        {cloud ? `Signed in as ${cloud.member.email} • data is saved online` : "Local mode: data is saved in this browser only. Back it up from Settings."}
      </footer>
    </>
  );
}
