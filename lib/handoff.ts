"use client";

import { useEffect, useRef } from "react";

/**
 * Lets the command palette tell a page what to do after navigating
 * (pre-fill the search box, open the "new" form). Works whether the target page
 * is already open or is about to mount.
 */
export interface Handoff {
  page: "quotations" | "invoices" | "payments" | "customers" | "products";
  search?: string;
  open?: "QT" | "PI" | "INV" | "PAY" | "CUST" | "PROD";
  /** id of a document to open in the viewer */
  view?: string;
}

let pending: Handoff | null = null;
const subs = new Set<(h: Handoff) => void>();

export function sendHandoff(h: Handoff) {
  pending = h;
  subs.forEach((s) => s(h));
}

export function useHandoff(page: Handoff["page"], cb: (h: Handoff) => void) {
  const ref = useRef(cb);
  useEffect(() => {
    ref.current = cb;
  });
  useEffect(() => {
    const run = (h: Handoff) => {
      if (h.page !== page || pending !== h) return;
      pending = null;
      ref.current(h);
    };
    if (pending) run(pending);
    subs.add(run);
    return () => void subs.delete(run);
  }, [page]);
}
