import { notFound } from "next/navigation";
import { LegalPage } from "@/app/_ui/legal-page";
import { LEGAL_FACTS, legalShown, PRIVACY_TITLE, privacyNotice } from "@/lib/legal";

export const metadata = { title: PRIVACY_TITLE };

export default function Page() {
  if (!legalShown()) notFound();
  return <LegalPage title={PRIVACY_TITLE} signed={LEGAL_FACTS.signed || "not signed yet"} sections={privacyNotice(LEGAL_FACTS)} />;
}
