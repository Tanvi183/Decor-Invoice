"use client";


import { confirmDialog, toast } from "@/components/dialogs";
import { useState } from "react";
import { useHandoff } from "@/lib/handoff";
import { Btn, EmptyState, Field, IconBtn, Modal, PageHeader, SearchBox, Table, inputCls, tdCls } from "@/components/ui";
import { useStore } from "@/lib/store";
import { cls, money } from "@/lib/format";
import type { Product, ProductCategory, Unit } from "@/lib/types";

export const CATEGORY: Record<ProductCategory, string> = {
  WALLPAPER: "Wallpaper",
  WALL_PANEL: "Wall Panels",
  FLOOR: "Flooring (SPC/Wooden)",
  BLIND: "Window Blinds",
  GLASS_PAPER: "Glass Film",
  KITCHEN: "Kitchen Items",
  OTHERS: "Moulding & Steel",
  SERVICE: "Services",
};
const UNITS: Unit[] = ["PIECE", "ROLL", "SQFT", "BOX", "RFT", "JOB", "TRIP", "SET"];

export default function ProductsPage() {
  const { db, me, deleteProduct } = useStore();
  const [cat, setCat] = useState<"ALL" | ProductCategory>("ALL");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ p?: Product } | null>(null);
  const canEdit = me.role === "OWNER" || me.role === "MANAGER";

  const list = db.products.filter((p) => {
    if (cat !== "ALL" && p.category !== cat) return false;
    return !q || `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase());
  });

  const exportCsv = () => {
    const head = ["Name", "SKU", "Category", "Unit", "List Price", "Dealer Price", "VAT %", "Spec", "Returnable", "Warranty (yrs)"];
    const rows = db.products.map((p) => [p.name, p.sku, p.category, p.unit, p.price, p.dealerPrice, p.vatRate, p.spec, p.returnable ? "Yes" : "No", p.warrantyYears]);
    const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = "price-list.csv";
    a.click();
  };

  useHandoff("products", (h) => {
    if (h.search !== undefined) setQ(h.search);
    if (h.open === "PROD") setForm({});
  });

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Product Catalog & Specs" pill={`${db.products.length} Products`} subtitle="Inventory catalog, packaging specifications, unit pricing, dealer rates and VAT rules">
        {canEdit && (
          <Btn variant="amber" icon="plus" onClick={() => setForm({})}>
            Add Product
          </Btn>
        )}
        <Btn icon="download" iconClass="text-amber-400" onClick={exportCsv}>
          Export Price List (CSV)
        </Btn>
      </PageHeader>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", ...Object.keys(CATEGORY)] as ("ALL" | ProductCategory)[]).map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={cls(
                "px-3 py-1.5 rounded-lg text-[11px] font-bold tracking-wide transition-all",
                cat === c ? "bg-amber-500 text-slate-950" : "bg-slate-800/80 text-slate-300 border border-slate-700/60 hover:text-white",
              )}
            >
              {c === "ALL" ? "All Products" : CATEGORY[c]}
            </button>
          ))}
        </div>
        <SearchBox value={q} onChange={setQ} placeholder="Search catalog by name or SKU..." />
        {list.length === 0 ? (
          <EmptyState icon="package" title="No products found" />
        ) : (
          <Table head={["Product Name & Spec", "Category", "Unit", "List Price (৳)", "Dealer Price (৳)", "VAT", "Return / Warranty", ""]}>
            {list.map((p) => (
              <tr key={p.id} className="hover:bg-slate-800/30">
                <td className={tdCls}>
                  <p className="text-xs font-semibold text-slate-100">{p.name}</p>
                  <p className="text-[11px] text-slate-500">
                    SKU: <span className="font-mono">{p.sku || "—"}</span>
                    {p.spec && ` • ${p.spec}`}
                  </p>
                </td>
                <td className={cls(tdCls, "text-[11px] font-mono text-slate-400")}>{p.category}</td>
                <td className={cls(tdCls, "text-[11px] font-mono text-slate-400")}>{p.unit}</td>
                <td className={cls(tdCls, "font-mono font-bold text-white whitespace-nowrap")}>{money(p.price)}</td>
                <td className={cls(tdCls, "font-mono text-amber-300 whitespace-nowrap")}>{p.dealerPrice ? money(p.dealerPrice) : "—"}</td>
                <td className={cls(tdCls, "text-xs text-slate-400")}>{p.vatRate ? `${p.vatRate}%` : "0% (Ex)"}</td>
                <td className={cls(tdCls, "text-[11px]")}>
                  <span className={p.returnable ? "text-emerald-400" : "text-red-300"}>{p.returnable ? "Returnable (7d)" : "Non-returnable"}</span>
                  {p.warrantyYears > 0 && <div className="text-slate-400">{p.warrantyYears} Year Warranty</div>}
                </td>
                <td className={tdCls}>
                  {canEdit && (
                    <div className="flex gap-1">
                      <IconBtn icon="edit" title="Edit" tone="amber" onClick={() => setForm({ p })} />
                      <IconBtn icon="trash" title="Delete" tone="red" onClick={async () => {
                        if (!(await confirmDialog("This cannot be undone.", { title: `Delete ${p.name}?`, confirmLabel: "Delete", danger: true }))) return;
                        deleteProduct(p.id);
                        toast("Product deleted", "success");
                      }} />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </div>
      {form && <ProductForm initial={form.p} onClose={() => setForm(null)} />}
    </div>
  );
}

function ProductForm({ initial, onClose }: { initial?: Product; onClose: () => void }) {
  const { saveProduct } = useStore();
  const [p, setP] = useState<Partial<Product>>(
    initial ?? { name: "", sku: "", category: "OTHERS", unit: "PIECE", price: 0, dealerPrice: 0, vatRate: 0, spec: "", returnable: true, warrantyYears: 0, stock: null },
  );
  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((x) => ({ ...x, [k]: v }));
  const [error, setError] = useState("");
  const save = () => {
    if (!p.name?.trim()) return setError("Product name is required.");
    saveProduct(p as Product);
    toast(initial ? "Product updated" : "Product added", "success");
    onClose();
  };
  return (
    <Modal
      open
      error={error}
      onSubmit={save}
      onClose={onClose}
      title={initial ? "Edit Product" : "Add Product"}
      icon="package"
      width="max-w-2xl"
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="amber" icon="save" onClick={save}>
            Save Product
          </Btn>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Product Name *" className="sm:col-span-2">
          <input autoFocus className={inputCls} value={p.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="SKU / Code">
          <input className={inputCls} value={p.sku} onChange={(e) => set("sku", e.target.value)} />
        </Field>
        <Field label="Spec / Size">
          <input className={inputCls} value={p.spec} onChange={(e) => set("spec", e.target.value)} placeholder="e.g. 1.75 ft × 33 ft" />
        </Field>
        <Field label="Category">
          <select className={inputCls} value={p.category} onChange={(e) => set("category", e.target.value as ProductCategory)}>
            {Object.entries(CATEGORY).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Unit">
          <select className={inputCls} value={p.unit} onChange={(e) => set("unit", e.target.value as Unit)}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Field>
        <Field label="List Price (৳)">
          <input type="number" min={0} className={inputCls} value={p.price} onChange={(e) => set("price", Number(e.target.value))} />
        </Field>
        <Field label="Dealer Price (৳)" hint="0 = same as list price">
          <input type="number" min={0} className={inputCls} value={p.dealerPrice} onChange={(e) => set("dealerPrice", Number(e.target.value))} />
        </Field>
        <Field label="VAT %">
          <select className={inputCls} value={p.vatRate} onChange={(e) => set("vatRate", Number(e.target.value))}>
            {[0, 5, 7.5, 10, 15].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
        </Field>
        <Field label="Warranty (years)">
          <input type="number" min={0} className={inputCls} value={p.warrantyYears} onChange={(e) => set("warrantyYears", Number(e.target.value))} />
        </Field>
        <label className="flex items-center gap-2 text-xs text-slate-300 sm:col-span-2">
          <input type="checkbox" checked={p.returnable} onChange={(e) => set("returnable", e.target.checked)} className="accent-amber-500" />
          Returnable within 7 days (unused, boxed)
        </label>
      </div>
    </Modal>
  );
}
