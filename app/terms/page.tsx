import { notFound } from "next/navigation";
import { LegalPage } from "@/app/_ui/legal-page";
import { LEGAL_FACTS, legalReady, TERMS_TITLE, termsOfUse } from "@/lib/legal";

export const metadata = { title: TERMS_TITLE, alternates: { canonical: "/terms" } };

export default function Page() {
  if (!legalReady()) notFound();
  return <LegalPage title={TERMS_TITLE} signed={LEGAL_FACTS.signed} sections={termsOfUse(LEGAL_FACTS)} />;
}
