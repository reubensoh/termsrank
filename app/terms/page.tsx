import { notFound } from "next/navigation";
import { LegalPage } from "@/app/_ui/legal-page";
import { LEGAL_FACTS, legalShown, TERMS_TITLE, termsOfUse } from "@/lib/legal";

export const metadata = { title: TERMS_TITLE };

export default function Page() {
  if (!legalShown()) notFound();
  return <LegalPage title={TERMS_TITLE} signed={LEGAL_FACTS.signed || "not signed yet"} sections={termsOfUse(LEGAL_FACTS)} />;
}
