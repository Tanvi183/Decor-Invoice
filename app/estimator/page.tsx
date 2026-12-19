"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Btn, Field, PageHeader, Panel, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useStore } from "@/lib/store";
import { cls, money, round2, uid } from "@/lib/format";
import type { DB, LineItem, ProductCategory } from "@/lib/types";

type AddFn = (item: Omit<LineItem, "id" | "lineDiscount">) => void;

type CalcId = "WALLPAPER" | "FLOOR" | "PANEL" | "BLIND" | "MOULDING";

const CALCS: { id: CalcId; title: string; desc: string; formula: string; cats: ProductCategory[] }[] = [
  { id: "WALLPAPER", title: "Wallpaper Roll Estimator", desc: "Exact rolls needed from wall dimensions, door deductions and pattern repeat loss.", formula: "Strips = ⌈width ÷ roll width⌉ • Strips/roll = ⌊roll length ÷ (height + repeat)⌋", cats: ["WALLPAPER"] },
  { id: "FLOOR", title: "Flooring (SPC / Wooden / Carpet)", desc: "Billable boxes & sqft with straight (7%) or diagonal (12%) cutting wastage.", formula: "Boxes = ⌈(area × (1 + wastage)) ÷ box coverage⌉", cats: ["FLOOR"] },
  { id: "PANEL", title: "Wall Panels (PU Stone & Louvers)", desc: "Panels needed for feature walls, TV backgrounds and headboards.", formula: "Pieces = ⌈(wall area × 1.05) ÷ panel area⌉", cats: ["WALL_PANEL"] },
  { id: "BLIND", title: "Window Blinds & Glass Paper", desc: "Multi-window calculator with the 12 sqft minimum chargeable area rule.", formula: "Chargeable sqft = max(actual sqft, 12) per window", cats: ["BLIND", "GLASS_PAPER"] },
  { id: "MOULDING", title: "Moulding & Steel PVD Strips", desc: "Converts site running feet (RFT) into 8 ft / 9.5 ft profile pieces.", formula: "Pieces = ⌈(total RFT × 1.10) ÷ piece length⌉", cats: ["OTHERS", "WALL_PANEL"] },
];

const n = (v: string) => Math.max(0, Number(v) || 0);

export default function EstimatorPage() {
  const { db, setDraftSeed } = useStore();
  const router = useRouter();
  const [active, setActive] = useState<CalcId>("WALLPAPER");
  const [basket, setBasket] = useState<LineItem[]>([]);
  const [subject, setSubject] = useState("");
  const calc = CALCS.find((c) => c.id === active)!;

  const add = (item: Omit<LineItem, "id" | "lineDiscount">) => setBasket((b) => [...b, { ...item, id: uid("l"), lineDiscount: 0 }]);

  const create = () => {
    if (!basket.length) return;
    setDraftSeed({ items: basket, subject });
    router.push("/quotations/new");
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Site Measurement Estimators" pill="Field Assistant" subtitle="Turn on-site measurements in feet into billable commercial units — then send them straight into a quotation">
        <Btn variant="amber" icon="plus" disabled={!basket.length} onClick={create}>
          New Quotation ({basket.length})
        </Btn>
      </PageHeader>

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {CALCS.map((c) => (
          <button
            key={c.id}
            onClick={() => setActive(c.id)}
            className={cls(
              "text-left p-4 rounded-2xl border transition-colors",
              active === c.id ? "bg-amber-500/10 border-amber-500/50" : "bg-slate-900/90 border-slate-800 hover:border-slate-700",
            )}
          >
            <Icon name="calculator" size={16} className={active === c.id ? "text-amber-400" : "text-slate-500"} />
            <p className={cls("text-xs font-bold mt-2", active === c.id ? "text-amber-300" : "text-slate-200")}>{c.title}</p>
            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{c.desc}</p>
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Panel title={calc.title} subtitle={calc.formula} icon="calculator" className="lg:col-span-2">
          {active === "WALLPAPER" && <Wallpaper onAdd={add} />}
          {active === "FLOOR" && <Flooring onAdd={add} />}
          {active === "PANEL" && <Panels onAdd={add} />}
          {active === "BLIND" && <Blinds onAdd={add} />}
          {active === "MOULDING" && <Moulding onAdd={add} />}
        </Panel>

        <Panel title="Quotation Basket" subtitle="Lines that will go into the new quotation" icon="file-text" tone="indigo">
          <Field label="Site / Subject">
            <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Bedroom + living room, Banani" />
          </Field>
          {basket.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">Calculate, pick a product, and press “Add to Basket”.</p>
          ) : (
            <ul className="space-y-2">
              {basket.map((b) => (
                <li key={b.id} className="flex justify-between gap-2 p-2.5 rounded-lg bg-slate-950/50 border border-slate-800 text-xs">
                  <div className="min-w-0">
                    <p className="text-slate-200 font-semibold truncate">{b.description}</p>
                    <p className="text-slate-500 font-mono">
                      {b.quantity} {b.unit.toLowerCase()} × {money(b.unitPrice)}
                    </p>
                  </div>
                  <button onClick={() => setBasket((x) => x.filter((y) => y.id !== b.id))} className="text-slate-500 hover:text-red-400" aria-label="Remove">
                    <Icon name="x" size={14} />
                  </button>
                </li>
              ))}
              <li className="flex justify-between text-sm pt-2 border-t border-slate-800">
                <span className="text-slate-400 text-xs">Estimated Total</span>
                <span className="font-mono font-black text-amber-400">{money(basket.reduce((s, b) => s + b.quantity * b.unitPrice, 0))}</span>
              </li>
            </ul>
          )}
          <Btn variant="amber" icon="arrow-right" className="w-full" disabled={!basket.length} onClick={create}>
            Create Quotation from Basket
          </Btn>
        </Panel>
      </div>
      <p className="text-[11px] text-slate-500">Products available: {db.products.length}. Add your own products in the Products page to use them here.</p>
    </div>
  );
}

/* ---------------- calculators ---------------- */

function ProductPick({ cats, value, onChange }: { cats: ProductCategory[]; value: string; onChange: (id: string) => void }) {
  const { db } = useStore();
  const opts = db.products.filter((p) => cats.includes(p.category));
  return (
    <Field label="Bill as product">
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— custom line (no product) —</option>
        {opts.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} — {money(p.price)}/{p.unit.toLowerCase()}
          </option>
        ))}
      </select>
    </Field>
  );
}

function Result({ big, unit, lines, onAdd, disabled }: { big: number; unit: string; lines: string[]; onAdd: () => void; disabled?: boolean }) {
  return (
    <div className="mt-4 p-4 rounded-xl bg-slate-950/60 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Recommended Billable Quantity</p>
        <p className="text-3xl font-black font-mono text-amber-400">
          {big} <span className="text-sm text-slate-300">{unit}</span>
        </p>
        {lines.map((l) => (
          <p key={l} className="text-[11px] text-slate-400">
            {l}
          </p>
        ))}
      </div>
      <Btn variant="amber" icon="plus" onClick={onAdd} disabled={disabled || big <= 0}>
        Add to Basket
      </Btn>
    </div>
  );
}

function lineFor(db: DB, pid: string, qty: number, unit: string, fallback: string) {
  const p = db.products.find((x) => x.id === pid);
  return { productId: p?.id, description: p?.name ?? fallback, quantity: qty, unit: p?.unit ?? unit, unitPrice: p?.price ?? 0 };
}

function Wallpaper({ onAdd }: { onAdd: AddFn }) {
  const { db } = useStore();
  const [w, setW] = useState("12");
  const [h, setH] = useState("9");
  const [door, setDoor] = useState("0");
  const [rep, setRep] = useState("0");
  const [rw, setRw] = useState("1.75");
  const [rl, setRl] = useState("33");
  const [extra, setExtra] = useState("0");
  const [pid, setPid] = useState("");
  const netW = Math.max(0, n(w) - n(door));
  const strips = n(rw) ? Math.ceil(netW / n(rw)) : 0;
  const perRoll = Math.floor(n(rl) / (n(h) + n(rep) / 12 || 1));
  const tooTall = n(h) + n(rep) / 12 > n(rl);
  const rolls = perRoll > 0 ? Math.ceil(strips / perRoll) + Math.round(n(extra)) : 0;
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field label="Wall width (ft)"><input className={inputCls} value={w} onChange={(e) => setW(e.target.value)} /></Field>
        <Field label="Wall height (ft)"><input className={inputCls} value={h} onChange={(e) => setH(e.target.value)} /></Field>
        <Field label="Door/opening width (ft)"><input className={inputCls} value={door} onChange={(e) => setDoor(e.target.value)} /></Field>
        <Field label="Pattern repeat (in)"><input className={inputCls} value={rep} onChange={(e) => setRep(e.target.value)} /></Field>
        <Field label="Roll width (ft)"><input className={inputCls} value={rw} onChange={(e) => setRw(e.target.value)} /></Field>
        <Field label="Roll length (ft)"><input className={inputCls} value={rl} onChange={(e) => setRl(e.target.value)} /></Field>
        <Field label="Extra rolls (buffer)"><input className={inputCls} value={extra} onChange={(e) => setExtra(e.target.value)} /></Field>
      </div>
      <ProductPick cats={["WALLPAPER"]} value={pid} onChange={setPid} />
      {tooTall && <p className="text-xs text-red-400">Wall is taller than one roll length.</p>}
      <Result
        big={tooTall ? 0 : rolls}
        unit="rolls"
        lines={[`Net wall width: ${netW} ft • Wall area: ${round2(netW * n(h))} sqft`, `Strips needed: ${strips} • Strips per roll: ${perRoll}`]}
        onAdd={() => onAdd(lineFor(db, pid, rolls, "ROLL", `Wallpaper (${netW}×${n(h)} ft wall)`))}
      />
    </>
  );
}

function Flooring({ onAdd }: { onAdd: AddFn }) {
  const { db } = useStore();
  const [l, setL] = useState("12");
  const [w, setW] = useState("10");
  const [ded, setDed] = useState("0");
  const [waste, setWaste] = useState(7);
  const [cov, setCov] = useState("24");
  const [pid, setPid] = useState("");
  const area = Math.max(0, n(l) * n(w) - n(ded));
  const need = area * (1 + waste / 100);
  const boxes = n(cov) ? Math.ceil(need / n(cov)) : 0;
  const sqft = n(cov) ? round2(boxes * n(cov)) : Math.ceil(need);
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field label="Length (ft)"><input className={inputCls} value={l} onChange={(e) => setL(e.target.value)} /></Field>
        <Field label="Width (ft)"><input className={inputCls} value={w} onChange={(e) => setW(e.target.value)} /></Field>
        <Field label="Deduction (sqft)"><input className={inputCls} value={ded} onChange={(e) => setDed(e.target.value)} /></Field>
        <Field label="Box coverage (sqft)" hint="0 for carpet / roll"><input className={inputCls} value={cov} onChange={(e) => setCov(e.target.value)} /></Field>
      </div>
      <div className="flex gap-2">
        {[["Straight (7%)", 7], ["Diagonal (12%)", 12], ["None", 0]].map(([t, v]) => (
          <button key={t} onClick={() => setWaste(v as number)} className={cls("px-3 py-1.5 rounded-lg text-[11px] font-bold border", waste === v ? "bg-amber-500 text-slate-950 border-amber-500" : "bg-slate-800 text-slate-300 border-slate-700")}>
            {t}
          </button>
        ))}
      </div>
      <ProductPick cats={["FLOOR"]} value={pid} onChange={setPid} />
      <Result
        big={sqft}
        unit="sqft"
        lines={[`Calculated net area: ${round2(area)} sqft • with wastage: ${round2(need)} sqft`, n(cov) ? `Full boxes: ${boxes} (sold only in whole boxes)` : "Billed by sqft"]}
        onAdd={() => onAdd(lineFor(db, pid, sqft, "SQFT", `Flooring ${n(l)}×${n(w)} ft${n(cov) ? ` (${boxes} boxes)` : ""}`))}
      />
    </>
  );
}

function Panels({ onAdd }: { onAdd: AddFn }) {
  const { db } = useStore();
  const [w, setW] = useState("10");
  const [h, setH] = useState("8");
  const [pw, setPw] = useState("2");
  const [ph, setPh] = useState("8");
  const [pid, setPid] = useState("");
  const area = n(w) * n(h);
  const pa = n(pw) * n(ph);
  const pcs = pa ? Math.ceil((area * 1.05) / pa) : 0;
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field label="Wall width (ft)"><input className={inputCls} value={w} onChange={(e) => setW(e.target.value)} /></Field>
        <Field label="Wall height (ft)"><input className={inputCls} value={h} onChange={(e) => setH(e.target.value)} /></Field>
        <Field label="Panel width (ft)"><input className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Field label="Panel height (ft)"><input className={inputCls} value={ph} onChange={(e) => setPh(e.target.value)} /></Field>
      </div>
      <p className="text-[11px] text-slate-500">PU stone: 4ft × 2ft (8 sqft). Charcoal louver: 8ft × 2ft (16 sqft) or 9.5ft × 0.5ft.</p>
      <ProductPick cats={["WALL_PANEL"]} value={pid} onChange={setPid} />
      <Result big={pcs} unit="pieces" lines={[`Wall area: ${round2(area)} sqft • Panel: ${round2(pa)} sqft • 5% cutting allowance`]} onAdd={() => onAdd(lineFor(db, pid, pcs, "PIECE", `Wall panel ${n(w)}×${n(h)} ft`))} />
    </>
  );
}

function Blinds({ onAdd }: { onAdd: AddFn }) {
  const { db } = useStore();
  const [wins, setWins] = useState([{ id: 1, name: "Living Room Window 1", w: "4", h: "5" }]);
  const [min, setMin] = useState("12");
  const [pid, setPid] = useState("");
  const rows = wins.map((x) => {
    const actual = round2(n(x.w) * n(x.h));
    return { ...x, actual, charge: Math.max(actual, n(min)) };
  });
  const total = round2(rows.reduce((s, r) => s + r.charge, 0));
  return (
    <>
      <div className="space-y-2">
        {wins.map((x, i) => (
          <div key={x.id} className="grid grid-cols-[1fr_80px_80px_32px] gap-2 items-end">
            <Field label={i === 0 ? "Window" : ""}><input className={inputCls} value={x.name} onChange={(e) => setWins((a) => a.map((y) => (y.id === x.id ? { ...y, name: e.target.value } : y)))} /></Field>
            <Field label={i === 0 ? "W (ft)" : ""}><input className={inputCls} value={x.w} onChange={(e) => setWins((a) => a.map((y) => (y.id === x.id ? { ...y, w: e.target.value } : y)))} /></Field>
            <Field label={i === 0 ? "H (ft)" : ""}><input className={inputCls} value={x.h} onChange={(e) => setWins((a) => a.map((y) => (y.id === x.id ? { ...y, h: e.target.value } : y)))} /></Field>
            <button onClick={() => wins.length > 1 && setWins((a) => a.filter((y) => y.id !== x.id))} className="h-9 text-slate-500 hover:text-red-400" aria-label="Remove window">
              <Icon name="trash" size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="flex gap-3 items-end">
        <Btn size="sm" icon="plus" onClick={() => setWins((a) => [...a, { id: Date.now(), name: `Window ${a.length + 1}`, w: "4", h: "5" }])}>
          Add Window
        </Btn>
        <Field label="Minimum sq ft / window" className="w-44"><input className={inputCls} value={min} onChange={(e) => setMin(e.target.value)} /></Field>
      </div>
      <ProductPick cats={["BLIND", "GLASS_PAPER"]} value={pid} onChange={setPid} />
      <Result big={total} unit="sqft" lines={rows.map((r) => `${r.name}: actual ${r.actual} → chargeable ${r.charge} sqft`)} onAdd={() => onAdd(lineFor(db, pid, total, "SQFT", `Window blinds (${wins.length} windows)`))} />
    </>
  );
}

function Moulding({ onAdd }: { onAdd: AddFn }) {
  const { db } = useStore();
  const [rft, setRft] = useState("40");
  const [len, setLen] = useState("8");
  const [pid, setPid] = useState("");
  const pcs = n(len) ? Math.ceil((n(rft) * 1.1) / n(len)) : 0;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Total running feet (RFT)"><input className={inputCls} value={rft} onChange={(e) => setRft(e.target.value)} /></Field>
        <Field label="Piece length (ft)"><input className={inputCls} value={len} onChange={(e) => setLen(e.target.value)} /></Field>
      </div>
      <ProductPick cats={["OTHERS", "WALL_PANEL"]} value={pid} onChange={setPid} />
      <Result big={pcs} unit="pieces" lines={[`10% joint & cutting allowance • Offcut spare: ${round2(pcs * n(len) - n(rft))} ft`]} onAdd={() => onAdd(lineFor(db, pid, pcs, "PIECE", `Moulding / strip (${n(rft)} RFT)`))} />
    </>
  );
}
