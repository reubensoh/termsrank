import { siteCard } from "@/lib/card";

export const dynamic = "force-dynamic";

// The site's own card: the home page, and every page without a card of its own (lib/card.tsx).
export const GET = () => siteCard();
