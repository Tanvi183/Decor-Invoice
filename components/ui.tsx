"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { cls } from "@/lib/format";

/* ---------- Buttons (exact reference classes) ---------- */
const BTN = {
  amber: "bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 shadow-lg shadow-amber-500/25 transition-all hover:scale-[1.02] active:scale-[0.98]",
  indigo: "bg-indigo-600 text-white font-bold hover:bg-indigo-500 shadow-lg shadow-indigo-600/25 transition-all hover:scale-[1.02] active:scale-[0.98]",
  emerald: "bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400 shadow-lg shadow-emerald-500/25 transition-all hover:scale-[1.02] active:scale-[0.98]",
  slate: "bg-slate-800 text-slate-200 border border-slate-700/80 font-semibold hover:bg-slate-700 hover:text-white transition-colors",
  red: "bg-red-500/10 text-red-300 border border-red-500/30 font-semibold hover:bg-red-500/20 transition-colors",
  ghost: "text-slate-400 hover:text-white hover:bg-slate-800 transition-colors",
} as const;

export function Btn({
  variant = "slate",
  icon,
  iconClass,
  children,
  className,
  size = "md",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BTN;
  icon?: string;
  iconClass?: string;
  size?: "sm" | "md";
}) {
  return (
    <button
      type="button"
      {...rest}
      className={cls(
        "flex items-center justify-center gap-1.5 rounded-xl text-xs disabled:opacity-40 disabled:pointer-events-none",
        size === "md" ? "px-4 py-2.5" : "px-3 py-1.5 rounded-lg",
        BTN[variant],
        className,
      )}
    >
      {icon && <Icon name={icon} size={size === "md" ? 16 : 14} className={iconClass} />} {children}
    </button>
  );
}

export function IconBtn({ icon, title, onClick, tone = "slate", disabled }: { icon: string; title: string; onClick?: () => void; tone?: "slate" | "red" | "amber" | "emerald" | "indigo"; disabled?: boolean }) {
  const tones = {
    slate: "hover:text-white",
    red: "hover:text-red-400",
    amber: "hover:text-amber-400",
    emerald: "hover:text-emerald-400",
    indigo: "hover:text-indigo-400",
  };
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={cls("p-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-slate-400 hover:bg-slate-700 transition-colors disabled:opacity-30 disabled:pointer-events-none", tones[tone])}
    >
      <Icon name={icon} size={14} />
    </button>
  );
}

/* ---------- Page header (hero card) ---------- */
export function PageHeader({
  title,
  pill,
  subtitle,
  children,
}: {
  title: string;
  pill?: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-slate-900/80 backdrop-blur-sm p-6 sm:p-7 rounded-2xl border border-slate-800 shadow-xl shadow-slate-950/20">
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">{title}</h1>
          {pill && (
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">{pill}</span>
          )}
        </div>
        {subtitle && <p className="text-xs sm:text-sm text-slate-400 mt-1.5">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </div>
  );
}

/* ---------- Stat card ---------- */
const TONE = {
  amber: { box: "bg-amber-500/10 text-amber-400 border-amber-500/20", value: "text-white" },
  emerald: { box: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20", value: "text-emerald-400" },
  indigo: { box: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20", value: "text-slate-100" },
  red: { box: "bg-red-500/10 text-red-400 border-red-500/20", value: "text-red-400" },
  sky: { box: "bg-sky-500/10 text-sky-400 border-sky-500/20", value: "text-sky-300" },
};

export function StatCard({ label, value, hint, icon, tone = "amber" }: { label: string; value: ReactNode; hint?: ReactNode; icon: string; tone?: keyof typeof TONE }) {
  const danger = tone === "red";
  return (
    <div
      className={cls(
        "bg-slate-900/90 backdrop-blur-sm border rounded-2xl p-5 shadow-lg shadow-slate-950/20 space-y-2 transition-colors",
        danger ? "border-red-900/40 hover:border-red-800/60" : "border-slate-800 hover:border-slate-700",
      )}
    >
      <div className={cls("flex items-center justify-between", danger ? "text-red-400" : "text-slate-400")}>
        <span className={cls("text-[11px] font-bold uppercase tracking-wider", danger ? "text-red-400" : "text-slate-400")}>{label}</span>
        <div className={cls("w-8 h-8 rounded-lg flex items-center justify-center border", TONE[tone].box)}>
          <Icon name={icon} size={16} />
        </div>
      </div>
      <div className={cls("text-2xl sm:text-3xl font-black font-mono tracking-tight", TONE[tone].value)}>{value}</div>
      {hint && <p className={cls("text-[11px]", danger ? "text-red-300/80" : "text-slate-400")}>{hint}</p>}
    </div>
  );
}

/* ---------- Panel card ---------- */
export function Panel({ title, subtitle, icon, tone = "amber", action, children, className }: { title?: string; subtitle?: string; icon?: string; tone?: keyof typeof TONE; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cls("bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4", className)}>
      {title && (
        <div className="flex items-center justify-between border-b border-slate-800 pb-4 gap-3">
          <div className="flex items-center gap-2.5">
            {icon && (
              <div className={cls("w-8 h-8 rounded-lg flex items-center justify-center", TONE[tone].box.replace(/border-\S+/, ""))}>
                <Icon name={icon} size={16} />
              </div>
            )}
            <div>
              <h3 className="text-sm font-bold text-white">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400">{subtitle}</p>}
            </div>
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function EmptyState({ icon = "file-text", title, hint }: { icon?: string; title: string; hint?: string }) {
  return (
    <div className="text-center py-10 px-4 bg-slate-950/40 rounded-xl border border-dashed border-slate-800 text-slate-400">
      <div className="w-10 h-10 rounded-full bg-slate-800/80 text-amber-400 mx-auto flex items-center justify-center mb-2.5">
        <Icon name={icon} size={20} />
      </div>
      <p className="text-xs font-semibold text-slate-300">{title}</p>
      {hint && <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">{hint}</p>}
    </div>
  );
}

/* ---------- Status badge ---------- */
const BADGE: Record<string, string> = {
  DRAFT: "bg-slate-700/40 text-slate-300 border-slate-600/50",
  PENDING_APPROVAL: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  SENT: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  ACCEPTED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  REJECTED: "bg-red-500/15 text-red-300 border-red-500/30",
  CONVERTED: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  EXPIRED: "bg-red-500/10 text-red-300/80 border-red-500/20",
  PAID: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  PARTIAL: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  UNPAID: "bg-slate-700/40 text-slate-300 border-slate-600/50",
  OVERDUE: "bg-red-500/15 text-red-300 border-red-500/30",
  VOID: "bg-slate-800 text-slate-500 border-slate-700 line-through",
  CLEARED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  PENDING: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  BOUNCED: "bg-red-500/15 text-red-300 border-red-500/30",
  QUOTATION: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  PROFORMA: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
};

export function Badge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={cls("inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border whitespace-nowrap font-mono", BADGE[status] ?? BADGE.DRAFT)}>
      {label ?? status.replace(/_/g, " ")}
    </span>
  );
}

/* ---------- Form fields ---------- */
export const inputCls =
  "w-full bg-slate-950/60 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 transition-colors";

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cls("block space-y-1.5", className)}>
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

/* ---------- Filter pills & search ---------- */
export function FilterPills<T extends string>({ options, value, onChange }: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cls(
            "px-3 py-1.5 rounded-lg text-[11px] font-bold tracking-wider transition-all",
            value === o.value ? "bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20" : "bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700/60",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 opacity-70 font-mono">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative flex-1 min-w-[200px]">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
        <Icon name="search" size={14} />
      </span>
      <input aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cls(inputCls, "pl-9")} />
    </div>
  );
}

/* ---------- Table ---------- */
export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-950/60 text-left">
            {head.map((h, i) => (
              <th key={i} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/80">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}

export const tdCls = "px-4 py-3 align-middle";

/* ---------- Pager: render long lists in pages of 25 ---------- */
export function usePaged<T>(list: T[], size = 25) {
  const [n, setN] = useState(size);
  const shown = list.slice(0, n);
  const footer =
    list.length > n ? (
      <div className="flex items-center justify-center gap-3 pt-3">
        <span className="text-[11px] text-slate-500">
          Showing {n} of {list.length}
        </span>
        <button type="button" onClick={() => setN((v) => v + size)} className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 text-slate-200 border border-slate-700/80 hover:bg-slate-700">
          Show {Math.min(size, list.length - n)} more
        </button>
      </div>
    ) : null;
  return { shown, footer };
}

/* ---------- Modal (bottom sheet on phones, centred card on desktop) ---------- */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon = "file-text",
  children,
  footer,
  width = "max-w-3xl",
  error,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
  /** Inline validation message, pinned above the buttons so it is never missed. */
  error?: string;
  /** Pressing Enter in a text field triggers this (like submitting a form). */
  onSubmit?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm sm:p-4 overflow-y-auto" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cls("animate-sheet bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl shadow-slate-950/50 w-full flex flex-col max-h-[94dvh] sm:max-h-[96vh]", width)}>
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
              <Icon name={icon} size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400 truncate">{subtitle}</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div
          className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5"
          onKeyDown={(e) => {
            const t = e.target as HTMLInputElement;
            if (onSubmit && e.key === "Enter" && !e.shiftKey && t.tagName === "INPUT" && t.type !== "checkbox" && t.type !== "button") {
              e.preventDefault();
              onSubmit();
            }
          }}
        >
          {children}
        </div>
        {error && (
          <div role="alert" className="px-4 sm:px-6 py-2.5 bg-red-500/10 border-t border-red-500/30 text-red-300 text-xs flex items-start gap-2">
            <Icon name="alert" size={14} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {footer && <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2.5 bg-slate-950/30 sm:rounded-b-2xl pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}
