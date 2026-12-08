"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { inputCls } from "./ui";
import { cls } from "@/lib/format";

export interface ComboOption {
  value: string;
  label: string;
  sub?: string;
}

/** Searchable drop-down with full keyboard support (type to filter, ↑ ↓ Enter, Esc). */
export function Combobox({
  value,
  onChange,
  options,
  placeholder = "Select…",
  searchPlaceholder = "Type to search…",
  disabled,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: ComboOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? options.filter((o) => `${o.label} ${o.sub ?? ""}`.toLowerCase().includes(t)) : options;
  }, [options, q]);

  const selected = options.find((o) => o.value === value);

  const show = () => {
    if (disabled) return;
    setQ("");
    setHi(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
    setTimeout(() => search.current?.focus(), 0);
  };
  const pick = (o?: ComboOption) => {
    if (!o) return;
    onChange(o.value);
    setOpen(false);
  };

  return (
    <div ref={root} className="relative flex-1 min-w-0">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : show())}
        className={cls(inputCls, "flex items-center justify-between gap-2 text-left disabled:opacity-50")}
      >
        <span className={cls("truncate", !selected && "text-slate-500")}>
          {selected ? (
            <>
              {selected.label}
              {selected.sub && <span className="text-slate-500"> — {selected.sub}</span>}
            </>
          ) : (
            placeholder
          )}
        </span>
        <Icon name="search" size={14} className="text-slate-500 shrink-0" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[240px] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl shadow-slate-950/70 overflow-hidden">
          <input
            ref={search}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setHi(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHi((h) => Math.min(filtered.length - 1, h + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHi((h) => Math.max(0, h - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                pick(filtered[hi]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              }
            }}
            placeholder={searchPlaceholder}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            className="w-full bg-slate-950/60 border-b border-slate-800 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <ul id={listId} role="listbox" className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 && <li className="px-3 py-3 text-xs text-slate-500">No match</li>}
            {filtered.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                ref={(el) => {
                  if (el && i === hi) el.scrollIntoView({ block: "nearest" });
                }}
                onMouseEnter={() => setHi(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(o);
                }}
                className={cls("px-3 py-2 text-xs cursor-pointer flex justify-between gap-3", i === hi ? "bg-amber-500/15 text-white" : "text-slate-300", o.value === value && "font-bold")}
              >
                <span className="truncate">{o.label}</span>
                {o.sub && <span className="text-slate-500 font-mono shrink-0">{o.sub}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
