"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { inputCls } from "./ui";
import { cls } from "@/lib/format";

/* ------------------------------------------------------------------ */
/* Tiny external store so toast() / confirmDialog() work from anywhere  */
/* (components, event handlers, even the data store).                   */
/* ------------------------------------------------------------------ */

export type ToastKind = "success" | "error" | "info" | "warn";
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  action?: { label: string; run: () => void };
}
type DialogReq =
  | { id: number; type: "confirm"; title: string; message: string; confirmLabel: string; danger: boolean; resolve: (v: boolean) => void }
  | { id: number; type: "prompt"; title: string; message: string; label: string; defaultValue: string; confirmLabel: string; mustMatch?: string; resolve: (v: string | null) => void };

const EMPTY: ToastItem[] = [];
let toasts = EMPTY;
let dialog: DialogReq | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function dismiss(id: number) {
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Non-blocking message in the corner. Errors stay longer. */
export function toast(message: string, kind: ToastKind = "info", action?: ToastItem["action"]) {
  const id = nextId++;
  toasts = [...toasts.slice(-3), { id, kind, message, action }];
  emit();
  setTimeout(() => dismiss(id), kind === "error" ? 8000 : action ? 7000 : 4000);
}

function openDialog(req: DialogReq) {
  if (dialog) {
    if (dialog.type === "confirm") dialog.resolve(false);
    else dialog.resolve(null);
  }
  dialog = req;
  emit();
}

/** Replacement for window.confirm — resolves true when the user confirms. */
export function confirmDialog(message: string, opts: { title?: string; confirmLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) =>
    openDialog({
      id: nextId++,
      type: "confirm",
      title: opts.title ?? "Are you sure?",
      message,
      confirmLabel: opts.confirmLabel ?? "Confirm",
      danger: opts.danger ?? false,
      resolve,
    }),
  );
}

/** Replacement for window.prompt — resolves the typed text, or null if cancelled. */
export function promptDialog(opts: { title: string; message?: string; label?: string; defaultValue?: string; confirmLabel?: string; mustMatch?: string }): Promise<string | null> {
  return new Promise((resolve) =>
    openDialog({
      id: nextId++,
      type: "prompt",
      title: opts.title,
      message: opts.message ?? "",
      label: opts.label ?? "",
      defaultValue: opts.defaultValue ?? "",
      confirmLabel: opts.confirmLabel ?? "OK",
      mustMatch: opts.mustMatch,
      resolve,
    }),
  );
}

/* ------------------------------------------------------------------ */
/* Host (mounted once in the layout)                                   */
/* ------------------------------------------------------------------ */

const TOAST_STYLE: Record<ToastKind, { bar: string; icon: string; name: string }> = {
  success: { bar: "bg-emerald-400", icon: "text-emerald-400", name: "check" },
  error: { bar: "bg-red-400", icon: "text-red-400", name: "alert" },
  warn: { bar: "bg-orange-400", icon: "text-orange-400", name: "alert" },
  info: { bar: "bg-sky-400", icon: "text-sky-400", name: "circle" },
};

export function DialogHost() {
  const items = useSyncExternalStore(subscribe, () => toasts, () => EMPTY);
  const d = useSyncExternalStore(subscribe, () => dialog, () => null);
  return (
    <>
      {d && <DialogView key={d.id} req={d} />}
      <div aria-live="polite" className="fixed z-[70] bottom-4 inset-x-4 sm:inset-x-auto sm:right-4 sm:w-96 flex flex-col gap-2 pointer-events-none print:hidden">
        {items.map((t) => {
          const st = TOAST_STYLE[t.kind];
          return (
            <div key={t.id} role={t.kind === "error" ? "alert" : "status"} className="animate-toast pointer-events-auto flex items-stretch overflow-hidden rounded-xl bg-slate-900 border border-slate-700 shadow-2xl shadow-slate-950/60">
              <span className={cls("w-1 shrink-0", st.bar)} />
              <div className="flex items-start gap-2.5 p-3 flex-1 min-w-0">
                <Icon name={st.name} size={16} className={cls("shrink-0 mt-0.5", st.icon)} />
                <p className="text-xs text-slate-200 leading-relaxed flex-1 break-words">{t.message}</p>
                {t.action && (
                  <button
                    onClick={() => {
                      t.action!.run();
                      dismiss(t.id);
                    }}
                    className="text-xs font-bold text-amber-400 hover:text-amber-300 whitespace-nowrap"
                  >
                    {t.action.label}
                  </button>
                )}
                <button onClick={() => dismiss(t.id)} className="text-slate-500 hover:text-white" aria-label="Dismiss">
                  <Icon name="x" size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function DialogView({ req }: { req: DialogReq }) {
  const [value, setValue] = useState(req.type === "prompt" ? req.defaultValue : "");
  const panelRef = useRef<HTMLDivElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const danger = req.type === "confirm" && req.danger;
  const canOk = req.type !== "prompt" || !req.mustMatch || value === req.mustMatch;

  const finish = (ok: boolean) => {
    dialog = null;
    emit();
    if (req.type === "confirm") req.resolve(ok);
    else req.resolve(ok ? value : null);
  };

  useEffect(() => {
    (req.type === "prompt" ? inputRef : danger ? cancelRef : okRef).current?.focus();
  }, [req, danger]);

  useEffect(() => {
    // Capture phase on window so Escape/Tab never reach a form modal underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finish(false);
      } else if (e.key === "Tab" && panelRef.current) {
        const f = Array.from(panelRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), input")).filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm print:hidden" onMouseDown={(e) => e.target === e.currentTarget && finish(false)}>
      <div
        ref={panelRef}
        role={danger ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby="dlg-title"
        className="animate-pop w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl shadow-slate-950/60 p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className={cls("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", danger ? "bg-red-500/10 text-red-400" : "bg-amber-500/10 text-amber-400")}>
            <Icon name={danger ? "alert" : req.type === "prompt" ? "edit" : "circle"} size={18} />
          </div>
          <div className="min-w-0">
            <h3 id="dlg-title" className="text-sm font-bold text-white">
              {req.title}
            </h3>
            {req.message && <p className="text-xs text-slate-400 mt-1 leading-relaxed whitespace-pre-line">{req.message}</p>}
          </div>
        </div>
        {req.type === "prompt" && (
          <div className="space-y-1.5">
            {req.label && <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{req.label}</span>}
            <input
              ref={inputRef}
              className={inputCls}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canOk) {
                  e.preventDefault();
                  finish(true);
                }
              }}
            />
          </div>
        )}
        <div className="flex justify-end gap-2.5 pt-1">
          <button ref={cancelRef} type="button" onClick={() => finish(false)} className="px-4 py-2.5 rounded-xl text-xs bg-slate-800 text-slate-200 border border-slate-700/80 font-semibold hover:bg-slate-700 hover:text-white transition-colors">
            Cancel
          </button>
          <button
            ref={okRef}
            type="button"
            disabled={!canOk}
            onClick={() => finish(true)}
            className={cls(
              "px-4 py-2.5 rounded-xl text-xs font-bold transition-all disabled:opacity-40 disabled:pointer-events-none",
              danger ? "bg-red-500 text-white hover:bg-red-400 shadow-lg shadow-red-500/25" : "bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-lg shadow-amber-500/25",
            )}
          >
            {req.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
