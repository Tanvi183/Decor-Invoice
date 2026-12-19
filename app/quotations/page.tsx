"use client";


import { confirmDialog, promptDialog, toast } from "@/components/dialogs";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useHandoff } from "@/lib/handoff";
import { Badge, Btn, EmptyState, FilterPills, IconBtn, PageHeader, SearchBox, Table, inputCls, usePaged, tdCls, RowMenu } from "@/components/ui";
import { DocumentForm } from "@/components/DocumentForm";
import { QuotationViewer } from "@/components/viewers";
import { customerName, docTotals, useStore } from "@/lib/store";
import { cls, daysBetween, money, prettyDate } from "@/lib/format";
import type { LineItem, Quotation, QuoteKind, QuoteStatus } from "@/lib/types";

type Filter = "ALL" | QuoteStatus;

export default function QuotationsPage() {
  const store = useStore();
  const { db, me, today, draftSeed, setDraftSeed, setQuotationStatus, duplicateQuotation, promoteToProforma, convertToInvoice, deleteQuotation } = store;
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [kindFilter, setKindFilter] = useState<"ALL" | QuoteKind>("ALL");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ kind: QuoteKind; quote?: Quotation; seed?: LineItem[]; subject?: string } | null>(() =>
    draftSeed ? { kind: draftSeed.kind ?? "QUOTATION", seed: draftSeed.items, subject: draftSeed.subject } : null,
  );
  const [view, setView] = useState<string | null>(null);

  // Consume the estimator seed once (the form state above already captured it)
  useEffect(() => {
    if (draftSeed) setDraftSeed(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canApprove = me.role === "OWNER" || me.role === "MANAGER";
  const expired = (x: Quotation) => x.status !== "CONVERTED" && x.status !== "ACCEPTED" && x.validUntil < today;

  const list = db.quotations.filter((x) => {
    if (filter !== "ALL" && x.status !== filter) return false;
    if (kindFilter !== "ALL" && x.kind !== kindFilter) return false;
    if (q) {
      const hay = `${x.number} ${customerName(db, x.customerId)} ${x.subject} ${x.items.map((i) => i.description).join(" ")}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const count = (s: Filter) => (s === "ALL" ? db.quotations.length : db.quotations.filter((x) => x.status === s).length);
  const viewing = view ? db.quotations.find((x) => x.id === view) : undefined;

  const toInvoice = async (x: Quotation) => {
    if (x.status === "PENDING_APPROVAL") return toast("This quotation needs discount approval first.", "warn");
    if (!(await confirmDialog("It becomes an official invoice with a new number.", { title: `Convert ${x.number} to invoice?`, confirmLabel: "Convert" }))) return;
    const inv = convertToInvoice(x.id);
    if (inv) {
      toast(`Converted to Invoice ${inv.number}`, "success");
      setView(null);
      router.push("/invoices");
    }
  };
  const toPI = async (x: Quotation) => {
    const v = await promptDialog({ title: "Promote to Proforma Invoice", label: "Advance amount (৳) — leave 0 if none", defaultValue: "0", confirmLabel: "Promote" });
    if (v === null) return;
    const pi = promoteToProforma(x.id, Math.max(0, Number(v.replace(/[^\d.]/g, "")) || 0));
    if (pi) {
      toast(`Promoted to Proforma Invoice ${pi.number}`, "success");
      setView(pi.id);
    }
  };

  const actions = (x: Quotation) => (
    <>
      {x.status === "PENDING_APPROVAL" && canApprove && (
        <button onClick={() => setQuotationStatus(x.id, "DRAFT")} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 text-slate-950 text-xs font-bold hover:bg-orange-400">
          Approve
        </button>
      )}
      {x.kind === "QUOTATION" && x.status !== "CONVERTED" && (
        <button onClick={() => toPI(x)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500">
          To PI
        </button>
      )}
      {x.status !== "CONVERTED" && (
        <button onClick={() => toInvoice(x)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500">
          Convert to Invoice
        </button>
      )}
    </>
  );

  const paged = usePaged(list);
  useHandoff("quotations", (h) => {
    if (h.search !== undefined) setQ(h.search);
    if (h.open === "QT") router.push("/quotations/new");
    if (h.open === "PI") router.push("/quotations/new?kind=PROFORMA");
    if (h.view) setView(h.view);
  });

  return (
    <div className="space-y-6 pb-12">
      <PageHeader title="Quotations & Proforma Invoices" pill={`${db.quotations.length} Documents`} subtitle="Site estimates, revisions, corporate proforma invoices and work order approvals">
        <Btn variant="amber" icon="plus" onClick={() => router.push("/quotations/new")}>
          New Estimate (QT)
        </Btn>
        <Btn variant="indigo" icon="file-text" onClick={() => router.push("/quotations/new?kind=PROFORMA")}>
          New Proforma Invoice (PI)
        </Btn>
      </PageHeader>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <FilterPills<Filter>
            value={filter}
            onChange={setFilter}
            options={(["ALL", "DRAFT", "PENDING_APPROVAL", "SENT", "ACCEPTED", "REJECTED", "CONVERTED"] as Filter[]).map((s) => ({ value: s, label: s.replace("_", " "), count: count(s) }))}
          />
          <div className="flex gap-2 lg:w-[420px]">
            <select className={cls(inputCls, "w-40")} value={kindFilter} onChange={(e) => setKindFilter(e.target.value as "ALL" | QuoteKind)}>
              <option value="ALL">All Kinds</option>
              <option value="QUOTATION">Estimates (QT)</option>
              <option value="PROFORMA">Proforma (PI)</option>
            </select>
            <SearchBox value={q} onChange={setQ} placeholder="Search quotes..." />
          </div>
        </div>

        {list.length === 0 ? (
          <EmptyState title="No quotations found matching your criteria." hint='Click "+ New Estimate (QT)" to create one.' />
        ) : (
          <Table head={["Doc #", "Customer", "Site / Project Ref", "Dates", "Grand Total (৳)", "Status", "Actions"]}>
            {paged.shown.map((x) => {
              const t = docTotals(x);
              const exp = expired(x);
              const left = daysBetween(today, x.validUntil);
              return (
                <tr key={x.id} onClick={(e) => !(e.target as HTMLElement).closest("button,a,input,select") && setView(x.id)} className="hover:bg-slate-800/30 cursor-pointer">
                  <td className={tdCls}>
                    <button onClick={() => setView(x.id)} className="font-mono text-xs font-bold text-amber-300 hover:underline">
                      {x.number}
                    </button>
                    <div className="flex gap-1 mt-1">
                      <Badge status={x.kind} label={x.kind === "PROFORMA" ? "PI" : "QT"} />
                      {x.revision > 0 && <Badge status="DRAFT" label={`REV ${x.revision}`} />}
                    </div>
                  </td>
                  <td className={cls(tdCls, "text-slate-200 text-xs font-semibold")}>{customerName(db, x.customerId)}</td>
                  <td className={cls(tdCls, "text-slate-400 text-xs max-w-[220px] truncate")}>{x.subject || "—"}</td>
                  <td className={cls(tdCls, "text-[11px] text-slate-400 whitespace-nowrap font-mono")}>
                    <div>Created: {prettyDate(x.date)}</div>
                    <div className={exp ? "text-red-400" : left <= 3 ? "text-amber-300" : ""}>Valid: {prettyDate(x.validUntil)}</div>
                  </td>
                  <td className={cls(tdCls, "font-mono font-bold text-white whitespace-nowrap")}>
                    {money(t.grandTotal)}
                    {t.discountTotal > 0 && <div className="text-[10px] text-emerald-400 font-normal">Disc: −{money(t.discountTotal)}</div>}
                  </td>
                  <td className={tdCls}>
                    <div className="flex flex-col gap-1 items-start">
                      <Badge status={x.status} />
                      {exp && <Badge status="EXPIRED" />}
                    </div>
                  </td>
                  <td className={tdCls}>
                    <div className="flex items-center gap-1">
                      <IconBtn icon="eye" title="View / Print" onClick={() => setView(x.id)} />
                      {x.status !== "CONVERTED" && <IconBtn icon="edit" title="Revise" onClick={() => setForm({ kind: x.kind, quote: x })} />}
                      <RowMenu
                        items={[
                          x.status === "PENDING_APPROVAL" && canApprove && { label: "Approve discount", icon: "shield", onClick: () => setQuotationStatus(x.id, "DRAFT") },
                          x.status === "DRAFT" && { label: "Mark as sent", icon: "send", onClick: () => setQuotationStatus(x.id, "SENT") },
                          (x.status === "SENT" || x.status === "DRAFT") && { label: "Mark as accepted", icon: "check", onClick: () => setQuotationStatus(x.id, "ACCEPTED") },
                          x.status !== "CONVERTED" && x.status !== "REJECTED" && { label: "Mark as lost", icon: "x", onClick: () => setQuotationStatus(x.id, "REJECTED") },
                          x.status !== "CONVERTED" && { label: "Convert to invoice", icon: "receipt", onClick: () => void toInvoice(x) },
                          {
                            label: "Duplicate",
                            icon: "copy",
                            onClick: () => {
                              const c = duplicateQuotation(x.id);
                              if (c) setForm({ kind: c.kind, quote: c });
                            },
                          },
                          x.status !== "CONVERTED" &&
                            (me.role === "OWNER" || me.role === "MANAGER") && {
                              label: "Delete",
                              icon: "trash",
                              danger: true,
                              onClick: async () => {
                                if (!(await confirmDialog("This cannot be undone.", { title: `Delete ${x.number}?`, confirmLabel: "Delete", danger: true }))) return;
                                deleteQuotation(x.id);
                                toast(`${x.number} deleted`, "success");
                              },
                            },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
        {paged.footer}
      </div>

      {form && (
        <DocumentForm
          mode="QUOTE"
          kind={form.kind}
          quote={form.quote}
          seedItems={form.seed}
          seedSubject={form.subject}
          onClose={() => setForm(null)}
          onSaved={(id) => id && setView(id)}
        />
      )}
      {viewing && <QuotationViewer q={viewing} onClose={() => setView(null)} actions={actions(viewing)} />}
    </div>
  );
}
