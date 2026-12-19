"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { cls } from "@/lib/format";

/* ---------- Buttons (exact reference classes) ---------- */
const BTN = {
  amber: "bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors",
  indigo: "bg-indigo-600 text-white font-semibold hover:bg-indigo-500 transition-colors",
  emerald: "bg-emerald-600 text-white font-semibold hover:bg-emerald-500 transition-colors",
  slate: "bg-slate-800 text-slate-200 border border-slate-700 font-medium hover:bg-slate-700 transition-colors",
  red: "bg-red-500/10 text-red-300 border border-red-500/30 font-medium hover:bg-red-500/20 transition-colors",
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
        "flex items-center justify-center gap-1.5 rounded-lg text-sm disabled:opacity-40 disabled:pointer-events-none",
        size === "md" ? "px-4 py-2" : "px-3 py-1.5 text-xs",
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
      className={cls("p-1.5 rounded-md text-slate-400 hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:pointer-events-none", tones[tone])}
    >
      <Icon name={icon} size={14} />
    </button>
  );
}

/* ---------- Page header ---------- */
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
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">
          {title}
          {pill && <span className="ml-2 align-middle text-xs font-medium text-slate-500">{pill}</span>}
        </h1>
        {subtitle && <p className="text-sm text-slate-400 mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/* ---------- Stat card ---------- */
type Tone = "amber" | "emerald" | "indigo" | "red" | "sky";

export function StatCard({ label, value, hint, tone = "amber" }: { label: string; value: ReactNode; hint?: ReactNode; icon?: string; tone?: Tone }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1">
      <p className="text-xs text-slate-400">{label}</p>
      <div className={cls("text-2xl font-bold tabular-nums", tone === "red" ? "text-red-400" : tone === "emerald" ? "text-emerald-400" : "text-white")}>{value}</div>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

/* ---------- Panel card ---------- */
export function Panel({ title, subtitle, action, children, className }: { title?: string; subtitle?: string; icon?: string; tone?: Tone; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cls("bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4", className)}>
      {title && (
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function EmptyState({ title, hint }: { icon?: string; title: string; hint?: string }) {
  return (
    <div className="text-center py-10 px-4 text-slate-400">
      <p className="text-sm font-medium text-slate-300">{title}</p>
      {hint && <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">{hint}</p>}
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
    <span className={cls("inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-md border whitespace-nowrap capitalize", BADGE[status] ?? BADGE.DRAFT)}>
      {label ?? status.replace(/_/g, " ").toLowerCase()}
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
            "px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors",
            value === o.value ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800/60",
          )}
        >
          {o.label.toLowerCase()}
          {o.count !== undefined && <span className="ml-1.5 text-slate-500">{o.count}</span>}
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
          <tr className="text-left border-b border-slate-800">
            {head.map((h, i) => (
              <th key={i} className="px-4 py-2.5 text-xs font-medium text-slate-500 whitespace-nowrap">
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

/* ---------- Row "⋯" menu: keeps tables to a couple of icons ---------- */
export interface MenuItem {
  label: string;
  icon: string;
  onClick: () => void;
  danger?: boolean;
}

export function RowMenu({ items, label = "More actions" }: { items: (MenuItem | false | null | undefined)[]; label?: string }) {
  const list = items.filter(Boolean) as MenuItem[];
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean } | null>(null);
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [pos]);
  if (!list.length) return null;
  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const up = r.bottom + list.length * 36 + 16 > window.innerHeight;
          setPos(pos ? null : { top: up ? r.top - 4 : r.bottom + 4, right: window.innerWidth - r.right, up });
        }}
        className="p-1.5 rounded-md text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
      >
        <Icon name="more" size={14} />
      </button>
      {pos && (
        <>
          <div
            className="fixed inset-0 z-50"
            onClick={(e) => {
              e.stopPropagation();
              setPos(null);
            }}
          />
          <div
            role="menu"
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 min-w-[180px] py-1 bg-slate-900 border border-slate-700 rounded-lg shadow-xl animate-pop"
            style={{ top: pos.top, right: pos.right, transform: pos.up ? "translateY(-100%)" : undefined }}
          >
            {list.map((m) => (
              <button
                key={m.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setPos(null);
                  m.onClick();
                }}
                className={cls(
                  "w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors",
                  m.danger ? "text-red-400 hover:bg-red-500/10 border-t border-slate-800" : "text-slate-200 hover:bg-slate-800",
                )}
              >
                <Icon name={m.icon} size={14} className={m.danger ? "" : "text-slate-400"} />
                {m.label}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/* ---------- Full-page version of a form (same props as Modal) ---------- */
export function PageFrame({
  onClose,
  title,
  subtitle,
  children,
  footer,
  error,
  onSubmit,
}: {
  open?: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: string;
  width?: string;
  children: ReactNode;
  footer?: ReactNode;
  error?: string;
  onSubmit?: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onClose} className="mt-0.5 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Back">
          <Icon name="arrow-left" size={18} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-slate-400 mt-1">{subtitle}</p>}
        </div>
      </div>
      <div
        className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-6 space-y-5"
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
      {(footer || error) && (
        <div className="sticky bottom-0 z-30 -mx-4 sm:mx-0 bg-slate-900 border-t sm:border border-slate-800 sm:rounded-xl px-4 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.35)]">
          {error && (
            <div role="alert" className="mb-2 text-red-300 text-xs flex items-start gap-2">
              <Icon name="alert" size={14} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2.5">{footer}</div>
        </div>
      )}
    </div>
  );
}

/* ---------- Number box: no stuck "0", no leading zeros ---------- */
export function NumInput({
  value,
  onChange,
  placeholder = "0",
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number | "" | null | undefined;
  onChange: (n: number) => void;
}) {
  const num = typeof value === "number" && Number.isFinite(value) ? value : 0;
  const [text, setText] = useState(num ? String(num) : "");
  const [seen, setSeen] = useState(num);
  // The value changed from outside (e.g. a product was picked): show it
  if (num !== seen) {
    setSeen(num);
    if ((text === "" || text === "." ? 0 : Number(text)) !== num) setText(num ? String(num) : "");
  }
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      data-num=""
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        let t = e.target.value.replace(/[^\d.]/g, "");
        const dot = t.indexOf(".");
        if (dot >= 0) t = t.slice(0, dot + 1) + t.slice(dot + 1).replace(/\./g, "");
        t = t.replace(/^0+(?=\d)/, "");
        setText(t);
        onChange(t === "" || t === "." ? 0 : Number(t));
      }}
    />
  );
}
