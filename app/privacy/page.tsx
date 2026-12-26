import { notFound } from "next/navigation";
import { LegalPage } from "@/app/_ui/legal-page";
import { LEGAL_FACTS, legalReady, PRIVACY_TITLE, privacyNotice } from "@/lib/legal";

export const metadata = { title: PRIVACY_TITLE, alternates: { canonical: "/privacy" } };

export default function Page() {
  if (!legalReady()) notFound();
  return <LegalPage title={PRIVACY_TITLE} signed={LEGAL_FACTS.signed} sections={privacyNotice(LEGAL_FACTS)} />;
}
