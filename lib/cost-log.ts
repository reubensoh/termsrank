import { tokens, type Usage } from "./draws";
import { serverClient } from "./supabase/server";

// What a small AI call costs, kept in reading_log beside the readings' own costs (the PO, 28 Dec 2026), so the tables
// can be set beside the bill. A failure here never fails the call it records.
export async function logCost(documentId: string, why: "facts", usage: Usage) {
  try {
    const { error } = await serverClient().from("reading_log").insert({ document_id: documentId, why, ...tokens(usage) });
    if (error) console.error("cost log failed", error.message);
  } catch (e) {
    console.error("cost log failed", e);
  }
}
