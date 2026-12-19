"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DocumentForm } from "@/components/DocumentForm";
import { useStore } from "@/lib/store";
import { sendHandoff } from "@/lib/handoff";

/** New Quotation / Proforma as a full page: /quotations/new  (?kind=PROFORMA for a PI) */
export default function NewQuotationPage() {
  return (
    <Suspense fallback={<div className="skeleton h-96" />}>
      <NewQuotation />
    </Suspense>
  );
}

function NewQuotation() {
  const router = useRouter();
  const params = useSearchParams();
  const { draftSeed, setDraftSeed } = useStore();
  // The estimator hands over its basket through draftSeed; capture it once.
  const [seed] = useState(draftSeed);
  const kind = seed?.kind ?? (params.get("kind") === "PROFORMA" ? "PROFORMA" : "QUOTATION");
  const saved = useRef<string | null>(null);

  useEffect(() => {
    if (draftSeed) setDraftSeed(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <DocumentForm
      key={kind}
      asPage
      mode="QUOTE"
      kind={kind}
      seedItems={seed?.items}
      seedSubject={seed?.subject}
      onSaved={(id) => {
        saved.current = id;
      }}
      onClose={() => {
        if (saved.current !== null) {
          // Saved: go to the list and open the document if "Save & Preview" was used
          if (saved.current) sendHandoff({ page: "quotations", view: saved.current });
          router.push("/quotations");
        } else if (window.history.length > 1) router.back();
        else router.push("/quotations");
      }}
    />
  );
}
