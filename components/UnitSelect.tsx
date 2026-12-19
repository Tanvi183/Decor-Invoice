"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { cls } from "@/lib/format";

/** Units, grouped, with the short form that prints on the document. */
const GROUPS: { title: string; units: { value: string; short: string; name: string }[] }[] = [
  {
    title: "Measure",
    units: [
      { value: "SQFT", short: "sft", name: "Square feet" },
      { value: "RFT", short: "rft", name: "Running feet" },
    ],
  },
  {
    title: "Count",
    units: [
      { value: "PIECE", short: "pcs", name: "Pieces" },
      { value: "ROLL", short: "roll", name: "Rolls" },
      { value: "BOX", short: "box", name: "Boxes" },
      { value: "SET", short: "set", name: "Sets" },
    ],
  },
  {
    title: "Service",
    units: [
      { value: "JOB", short: "job", name: "Whole job" },
      { value: "TRIP", short: "trip", name: "Trips" },
    ],
  },
];
const LUMP = { value: "LUMP", short: "amount", name: "Amount only — no quantity" };

export function unitShortLabel(u: string) {
  if (u === "LUMP") return LUMP.short;
  for (const g of GROUPS) for (const x of g.units) if (x.value === u) return x.short;
  return u.toLowerCase();
}

export function UnitSelect({
  value,
  onChange,
  allowLump = false,
  className,
  ariaLabel = "Unit",
}: {
  value: string;
  onChange: (unit: string) => void;
  allowLump?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const options = [...GROUPS.flatMap((g) => g.units), ...(allowLump ? [LUMP] : [])];
  const [pos, setPos] = useState<{ top: number; left: number; width: number; up: boolean } | null>(null);
  const [hi, setHi] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const open = () => {
    const r = btn.current!.getBoundingClientRect();
    const height = 40 + options.length * 34 + (allowLump ? 12 : 0);
    const up = r.bottom + height > window.innerHeight && r.top > height;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: Math.min(r.left, window.innerWidth - 232), width: Math.max(r.width, 224), up });
    setHi(Math.max(0, options.findIndex((o) => o.value === value)));
  };
  const close = (refocus = true) => {
    setPos(null);
    if (refocus) btn.current?.focus();
  };
  const pick = (v: string) => {
    onChange(v);
    close();
  };

  useEffect(() => {
    if (!pos) return;
    menu.current?.focus();
    const shut = () => setPos(null);
    window.addEventListener("resize", shut);
    window.addEventListener("scroll", shut, true);
    return () => {
      window.removeEventListener("resize", shut);
      window.removeEventListener("scroll", shut, true);
    };
  }, [pos]);

  const item = (o: (typeof options)[number]) => {
    const i = options.indexOf(o);
    const selected = o.value === value;
    return (
      <button
        key={o.value}
        type="button"
        role="option"
        aria-selected={selected}
        onMouseEnter={() => setHi(i)}
        onClick={() => pick(o.value)}
        className={cls("w-full flex items-center gap-3 px-3 py-1.5 text-left text-sm rounded-md", i === hi ? "bg-slate-800" : "", selected ? "text-white" : "text-slate-300")}
      >
        <span className={cls("w-14 font-mono text-xs", selected ? "text-amber-400 font-semibold" : "text-slate-400")}>{o.short}</span>
        <span className="flex-1 text-xs">{o.name}</span>
        {selected && <Icon name="check" size={13} className="text-amber-400" />}
      </button>
    );
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={!!pos}
        data-unit={value}
        onClick={() => (pos ? close() : open())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            open();
          }
        }}
        className={cls(
          "w-full flex items-center justify-between gap-1 bg-slate-950/60 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100 hover:border-slate-600 focus:outline-none focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 transition-colors",
          className,
        )}
      >
        <span className={cls("font-mono truncate", value === "LUMP" && "text-slate-400")}>{unitShortLabel(value)}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-slate-500 shrink-0">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {pos && (
        <>
          <div
            className="fixed inset-0 z-[55]"
            onClick={(e) => {
              e.stopPropagation();
              close(false);
            }}
          />
          <div
            ref={menu}
            role="listbox"
            aria-label={ariaLabel}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHi((h) => Math.min(options.length - 1, h + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHi((h) => Math.max(0, h - 1));
              } else if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick(options[hi].value);
              } else if (e.key === "Escape") {
                e.preventDefault(); // keep an enclosing popup open
                e.stopPropagation();
                close();
              } else if (e.key === "Tab") {
                close();
              }
            }}
            className="fixed z-[56] p-1.5 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl outline-none animate-pop"
            style={{ top: pos.top, left: pos.left, width: pos.width, transform: pos.up ? "translateY(-100%)" : undefined }}
          >
            {GROUPS.map((g) => (
              <div key={g.title} className="pb-1">
                <p className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{g.title}</p>
                {g.units.map(item)}
              </div>
            ))}
            {allowLump && <div className="border-t border-slate-800 mt-1 pt-1">{item(LUMP)}</div>}
          </div>
        </>
      )}
    </>
  );
}
