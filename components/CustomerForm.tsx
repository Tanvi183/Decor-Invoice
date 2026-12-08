"use client";

import { useState } from "react";
import { Btn, Field, Modal, inputCls } from "./ui";
import { confirmDialog, toast } from "./dialogs";
import { useStore } from "@/lib/store";
import type { Customer } from "@/lib/types";

export const CATEGORY_LABEL: Record<Customer["category"], string> = {
  RETAIL: "Retail (Walk-in / Homeowner)",
  CORPORATE: "Corporate (Office / Enterprise)",
  DESIGNER: "Interior Designer / Contractor",
  DEALER: "Dealer / Reseller",
};

export function CustomerForm({ initial, onClose, onSaved }: { initial?: Customer; onClose: () => void; onSaved?: (c: Customer) => void }) {
  const { saveCustomer, db } = useStore();
  const [c, setC] = useState<Partial<Customer>>(
    initial ?? { name: "", phone: "", email: "", address: "", category: "RETAIL", bin: "", creditLimit: 0, termsDays: 0, notes: "" },
  );
  const [error, setError] = useState("");
  const set = <K extends keyof Customer>(k: K, v: Customer[K]) => setC((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setError("");
    if (!c.name?.trim()) return setError("Please enter the customer's name.");
    if (!c.phone?.trim()) return setError("Please enter a phone number.");
    const dup = db.customers.find((x) => x.phone.replace(/\D/g, "") === c.phone!.replace(/\D/g, "") && x.id !== c.id);
    if (dup && !(await confirmDialog(`${dup.name} already uses this phone number. Save anyway?`, { title: "Duplicate phone number", confirmLabel: "Save anyway" }))) return;
    const saved = saveCustomer({ ...c, name: c.name.trim() } as Customer);
    toast(`Customer “${saved.name}” saved`, "success");
    onSaved?.(saved);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={initial ? "Edit Customer" : "Add New Customer"}
      subtitle="Retail buyers, corporate clients with BIN, interior designers and dealers"
      icon="users"
      width="max-w-2xl"
      error={error}
      onSubmit={save}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="amber" icon="save" onClick={save}>
            Save Customer
          </Btn>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Full Name *">
          <input autoFocus className={inputCls} value={c.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Rahim Uddin" />
        </Field>
        <Field label="Phone Number *">
          <input className={inputCls} value={c.phone} onChange={(e) => set("phone", e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" />
        </Field>
        <Field label="Customer Category">
          <select className={inputCls} value={c.category} onChange={(e) => set("category", e.target.value as Customer["category"])}>
            {Object.entries(CATEGORY_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Email">
          <input className={inputCls} value={c.email} onChange={(e) => set("email", e.target.value)} placeholder="optional" />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <input className={inputCls} value={c.address} onChange={(e) => set("address", e.target.value)} placeholder="House, Road, Area, City" />
        </Field>
        <Field label="Government VAT BIN (for Corporate)">
          <input className={inputCls} value={c.bin} onChange={(e) => set("bin", e.target.value)} placeholder="optional" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Credit Limit (৳)" hint="0 = cash only">
            <input type="number" min={0} className={inputCls} value={c.creditLimit} onChange={(e) => set("creditLimit", Number(e.target.value))} />
          </Field>
          <Field label="Terms (Days)">
            <input type="number" min={0} className={inputCls} value={c.termsDays} onChange={(e) => set("termsDays", Number(e.target.value))} />
          </Field>
        </div>
        <Field label="Notes" className="sm:col-span-2">
          <textarea rows={2} className={inputCls} value={c.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Preferences, referral, site details…" />
        </Field>
      </div>
      {c.category !== "RETAIL" && (
        <p className="text-[11px] text-amber-300/80">Designers and dealers automatically get the product&apos;s Dealer Price (when set) on new quotations.</p>
      )}
    </Modal>
  );
}
