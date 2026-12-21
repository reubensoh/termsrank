import { DESCRIPTION, SHARE_HEADLINE } from "@/lib/copy";
import { siteCard } from "@/lib/card";

export const dynamic = "force-dynamic";

// The site's own card: the home page, and every page without a card of its own. It says what the share text says
// (the PO, 21 Dec 2026).
export const GET = () => siteCard(SHARE_HEADLINE, DESCRIPTION);
