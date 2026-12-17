import { HOME_HEADLINE, HOME_SUBHEAD } from "@/lib/copy";
import { siteCard } from "@/lib/card";

export const dynamic = "force-dynamic";

// The site's own card: the home page, and every page without a card of its own.
export const GET = () => siteCard(HOME_HEADLINE, HOME_SUBHEAD);
