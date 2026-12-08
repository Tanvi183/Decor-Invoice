"use client";


import { confirmDialog, promptDialog, toast } from "@/components/dialogs";
import { useRef, useState } from "react";
import { Btn, Field, PageHeader, Panel, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ShopLogo } from "@/components/AppShell";
import { DocViewer } from "@/components/DocSheet";
import { TeamPanel } from "@/components/TeamPanel";
import { useStore } from "@/lib/store";
import { cls, todayISO } from "@/lib/format";
import type { DB, Role, Settings, Staff } from "@/lib/types";

const ROLES: Role[] = ["OWNER", "MANAGER", "SALES", "ACCOUNTANT"];

async function shrinkImage(file: File, max = 480): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
    img.src = url;
  });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/png");
}

export default function SettingsPage() {
  const { db, me, updateSettings, replaceDB, clearTransactions, factoryReset, cloud } = useStore();
  const [s, setS] = useState<Settings>(structuredClone(db.settings));
  const [preview, setPreview] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);
  const stampRef = useRef<HTMLInputElement>(null);
  const isOwner = me.role === "OWNER";
  const dirty = JSON.stringify(s) !== JSON.stringify(db.settings);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));
  const setStaff = (id: string, patch: Partial<Staff>) => setS((x) => ({ ...x, staff: x.staff.map((u) => (u.id === id ? { ...u, ...patch } : u)) }));

  const save = () => {
    if (!s.shopName.trim()) return toast("Shop name is required.", "error");
    if (!s.staff.some((u) => u.role === "OWNER")) return toast("Keep at least one OWNER.", "error");
    updateSettings(s);
    toast("Settings saved", "success");
  };

  const backup = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: "application/json" }));
    a.download = `billing-backup-${todayISO()}.json`;
    a.click();
  };

  const restore = async (f: File) => {
    try {
      const data = JSON.parse(await f.text()) as DB;
      if (!data.settings || !Array.isArray(data.invoices)) throw new Error("bad");
      if (!(await confirmDialog("This REPLACES all current data in this browser.", { title: `Restore backup "${f.name}"?`, confirmLabel: "Restore", danger: true }))) return;
      replaceDB(data);
      setS(structuredClone({ ...db.settings, ...data.settings }));
      toast("Backup restored", "success");
    } catch {
      toast("That file is not a valid backup.", "error");
    }
  };

  const T = (k: keyof Settings, label: string, ph = "", cls2 = "") => (
    <Field label={label} className={cls2}>
      <input className={inputCls} value={String(s[k] ?? "")} placeholder={ph} onChange={(e) => set(k, e.target.value as never)} disabled={!isOwner} />
    </Field>
  );

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Shop Settings" pill="Business Profile" subtitle="Everything printed on your quotations, invoices and receipts — plus staff limits and data backup">
        <Btn icon="eye" onClick={() => setPreview(true)}>
          Preview Document
        </Btn>
        <Btn variant="amber" icon="save" onClick={save} disabled={!dirty || !isOwner}>
          {dirty ? "Save Changes" : "Saved"}
        </Btn>
      </PageHeader>
      {!isOwner && <p className="text-xs text-orange-300">Only the OWNER can change settings. Switch user from the top bar.</p>}

      <div className="grid lg:grid-cols-2 gap-6">
        <Panel title="Shop Identity" subtitle="Header of every printed document" icon="building">
          <div className="flex items-center gap-4">
            <div className="p-2 rounded-xl bg-white">
              <ShopLogoPreview logo={s.logo} name={s.shopName} />
            </div>
            <div className="space-y-2">
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => e.target.files?.[0] && set("logo", await shrinkImage(e.target.files[0]))} />
              <Btn size="sm" icon="upload" onClick={() => fileRef.current?.click()} disabled={!isOwner}>
                Upload Logo
              </Btn>
              {s.logo && (
                <Btn size="sm" variant="red" icon="trash" onClick={() => set("logo", "")} disabled={!isOwner}>
                  Remove
                </Btn>
              )}
              <p className="text-[11px] text-slate-500">PNG with transparent background works best.</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {T("shopName", "Shop Name *", "e.g. Decor House")}
            {T("shortName", "Short Name (stamp / signature)", "e.g. Decor House")}
            {T("tagline", "Tagline", "", "sm:col-span-2")}
            {T("address", "Address", "Shop-12, Level-2, Market, Area, Dhaka", "sm:col-span-2")}
            {T("phones", "Phone(s)", "01XXXXXXXXX, 01XXXXXXXXX")}
            {T("email", "Email")}
            {T("website", "Website", "www.yourshop.com")}
            {T("vatBin", "VAT BIN", "optional")}
          </div>
        </Panel>

        <Panel title="Payment & Signature" subtitle="Bank block, mobile banking and signatory" icon="card" tone="emerald">
          <div className="grid sm:grid-cols-2 gap-4">
            {T("bankName", "Bank Name", "e.g. IFIC Bank")}
            {T("bankAccName", "Account Name")}
            {T("bankAccNo", "Account Number")}
            {T("bankBranch", "Branch")}
            {T("mfsNumbers", "bKash / Nagad Number(s)", "01XXXXXXXXX (Merchant)", "sm:col-span-2")}
            {T("signatoryName", "Signatory Name")}
            {T("signatoryTitle", "Signatory Title", "Project Manager")}
            {T("signatoryPhone", "Signatory Phone")}
            {T("stampCity", "Stamp City", "Dhaka")}
          </div>
          <div className="flex items-center gap-4">
            <div className="p-2 rounded-xl bg-white h-20 w-20 flex items-center justify-center">
              {s.stampImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.stampImage} alt="Seal" className="max-h-16 max-w-16 object-contain" />
              ) : (
                <span className="text-[10px] text-slate-500 text-center">Drawn seal</span>
              )}
            </div>
            <div className="space-y-2">
              <input ref={stampRef} type="file" accept="image/*" hidden onChange={async (e) => e.target.files?.[0] && set("stampImage", await shrinkImage(e.target.files[0], 300))} />
              <div className="flex gap-2">
                <Btn size="sm" icon="upload" onClick={() => stampRef.current?.click()} disabled={!isOwner}>
                  Upload Seal + Signature
                </Btn>
                {s.stampImage && (
                  <Btn size="sm" variant="red" icon="trash" onClick={() => set("stampImage", "")} disabled={!isOwner}>
                    Remove
                  </Btn>
                )}
              </div>
              <p className="text-[11px] text-slate-500">Scan or photograph your real round seal with signature (PNG, transparent background is best). It prints above “For {s.shortName || s.shopName}”.</p>
            </div>
          </div>
        </Panel>

        <Panel title="Document Defaults" subtitle="Validity, due dates, VAT and printed terms" icon="file-text" tone="indigo">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Field label="Quote valid (days)">
              <input type="number" min={1} className={inputCls} value={s.quoteValidityDays} onChange={(e) => set("quoteValidityDays", Number(e.target.value))} disabled={!isOwner} />
            </Field>
            <Field label="Invoice due (days)">
              <input type="number" min={0} className={inputCls} value={s.invoiceDueDays} onChange={(e) => set("invoiceDueDays", Number(e.target.value))} disabled={!isOwner} />
            </Field>
            <Field label="Default VAT %">
              <select className={inputCls} value={s.defaultVatRate} onChange={(e) => set("defaultVatRate", Number(e.target.value))} disabled={!isOwner}>
                {[0, 5, 7.5, 10, 15].map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Table rows on print">
              <input type="number" min={1} max={20} className={inputCls} value={s.tableRows} onChange={(e) => set("tableRows", Number(e.target.value))} disabled={!isOwner} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-amber-500" checked={s.showStamp} onChange={(e) => set("showStamp", e.target.checked)} disabled={!isOwner} /> Show round seal / stamp
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-amber-500" checked={s.showAmountInWords} onChange={(e) => set("showAmountInWords", e.target.checked)} disabled={!isOwner} /> Print amount in words
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-amber-500" checked={s.showDocTitle} onChange={(e) => set("showDocTitle", e.target.checked)} disabled={!isOwner} /> Print document title &amp; number (QUOTATION / INVOICE)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-amber-500" checked={s.showBankOnPrint} onChange={(e) => set("showBankOnPrint", e.target.checked)} disabled={!isOwner} /> Print bank / bKash details
            </label>
          </div>
          <Field label="Default Quotation Terms">
            <textarea rows={4} className={inputCls} value={s.quoteTerms} onChange={(e) => set("quoteTerms", e.target.value)} disabled={!isOwner} />
          </Field>
          <Field label="Default Invoice Terms">
            <textarea rows={3} className={inputCls} value={s.invoiceTerms} onChange={(e) => set("invoiceTerms", e.target.value)} disabled={!isOwner} />
          </Field>
        </Panel>

        <Panel
          title={cloud ? "Team & Discount Limits" : "Staff & Discount Limits"}
          subtitle={cloud ? "Staff log in with their own e-mail and password" : "Quotes above a role's limit need Owner/Manager approval"}
          icon="shield"
          tone="red"
        >
          {cloud ? (
            <TeamPanel />
          ) : (
          <div className="space-y-2">
            {s.staff.map((u) => (
              <div key={u.id} className="grid grid-cols-[1fr_130px_32px] gap-2 items-center">
                <input aria-label="Staff name" className={inputCls} value={u.name} onChange={(e) => setStaff(u.id, { name: e.target.value })} disabled={!isOwner} />
                <select aria-label="Staff role" className={inputCls} value={u.role} onChange={(e) => setStaff(u.id, { role: e.target.value as Role })} disabled={!isOwner}>
                  {ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <button
                  onClick={() => s.staff.length > 1 && setS((x) => ({ ...x, staff: x.staff.filter((y) => y.id !== u.id) }))}
                  disabled={!isOwner || u.id === me.id}
                  className="text-slate-500 hover:text-red-400 disabled:opacity-30"
                  aria-label="Remove staff"
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            ))}
            <Btn size="sm" icon="plus" disabled={!isOwner} onClick={() => setS((x) => ({ ...x, staff: [...x.staff, { id: `u-${Date.now()}`, name: "New Staff", role: "SALES", title: "Sales Executive" }] }))}>
              Add Staff
            </Btn>
          </div>
          )}
          <div className="grid grid-cols-4 gap-2 pt-2">
            {ROLES.map((r) => (
              <Field key={r} label={`${r} max %`}>
                <input aria-label={`${r} discount limit (%)`} type="number" min={0} max={100} className={inputCls} value={s.discountCaps[r]} onChange={(e) => set("discountCaps", { ...s.discountCaps, [r]: Number(e.target.value) })} disabled={!isOwner} />
              </Field>
            ))}
          </div>
          {!cloud && <p className="text-[11px] text-slate-500">Note: the staff switcher is for convenience, not security. Anyone with this browser can switch users. Connect Supabase for real logins.</p>}
        </Panel>
      </div>

      <Panel title="Data & Backup" subtitle={cloud ? "Your data is stored online in Supabase — a backup file is still a good idea" : "Your data lives in this browser only — download a backup regularly"} icon="save" tone="sky">
        <div className="flex flex-wrap gap-2.5">
          <Btn variant="emerald" icon="download" onClick={backup}>
            Download Backup (.json)
          </Btn>
          <input ref={backupRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
          <Btn icon="upload" onClick={() => backupRef.current?.click()} disabled={!isOwner}>
            Restore Backup
          </Btn>
          <Btn variant="red" icon="trash" disabled={!isOwner} onClick={async () => {
              if (!(await confirmDialog("Customers, products and settings are kept.", { title: "Delete ALL quotations, invoices, payments and credit notes?", confirmLabel: "Delete all", danger: true }))) return;
              clearTransactions();
              toast("Transactions cleared", "success");
            }}>
            Clear Transactions
          </Btn>
          {!cloud && (
          <Btn
            variant="red"
            icon="alert"
            disabled={!isOwner}
            onClick={async () => {
              const v = await promptDialog({ title: "Factory reset", message: "Erases everything: settings, customers, products and transactions.", label: "Type RESET to confirm", mustMatch: "RESET", confirmLabel: "Erase everything" });
              if (v === "RESET") {
                factoryReset();
                location.reload();
              }
            }}
          >
            Factory Reset
          </Btn>
          )}
        </div>
        <p className={cls("text-[11px]", db.invoices.length ? "text-amber-300/80" : "text-slate-500")}>
          {db.quotations.length} quotations • {db.invoices.length} invoices • {db.payments.length} receipts • {db.customers.length} customers • {db.products.length} products
        </p>
      </Panel>

      {preview && (
        <PreviewSample settings={s} onClose={() => setPreview(false)} />
      )}
    </div>
  );
}

function ShopLogoPreview({ logo, name }: { logo: string; name: string }) {
  if (logo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt={name} className="h-16 w-auto max-w-[160px] object-contain" />;
  return <ShopLogo className="h-16 w-16" textSize="text-2xl" />;
}

function PreviewSample({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const { db, today } = useStore();
  // Preview uses the *saved* settings via the store; show a hint if there are unsaved edits.
  const dirty = JSON.stringify(settings) !== JSON.stringify(db.settings);
  return (
    <DocViewer
      open
      onClose={onClose}
      shareText="Sample"
      actions={dirty ? <span className="text-[11px] text-amber-300">Save to see unsaved changes</span> : undefined}
      sheet={{
        docTitle: "Quotation",
        number: "QT-SAMPLE-00001",
        date: today,
        meta: [{ label: "Valid until", value: "—" }],
        customer: db.customers[0],
        subject: "",
        items: [
          { id: "a", description: "SPC Floor with fitting", quantity: 700, unit: "SQFT", unitPrice: 210, lineDiscount: 0 },
          { id: "b", description: "Transport cost", quantity: 0, unit: "TRIP", unitPrice: 0, lineDiscount: 0 },
        ],
        summary: [
          { label: "Total Tk", value: "147,000 tk", tone: "bold" },
          { label: "Advance Tk", value: "", tone: "bold" },
          { label: "Balance Tk", value: "", tone: "bold" },
        ],
        wordsAmount: 147000,
        terms: db.settings.quoteTerms,
        // sample mirrors the shop pad: one product line + transport placeholder
      }}
    />
  );
}
