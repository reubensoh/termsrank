import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deleteOrphans, deleteUnseen } from "@/lib/delete-unseen";
import { ACCOUNT_PAGE } from "@/lib/copy";
import { LEGAL_FACTS, privacyNotice } from "@/lib/legal";

// Register item 3 (28 Dec 2026): deleting an account deletes the readings only its owner could see.
const SQL = readFileSync("supabase/migrations/20261228050000_delete_with_account.sql", "utf8");
const SECRET = "x".repeat(40);

function fakeDb(users: { email?: string }[] = []) {
  const calls: { fn: string; args: unknown }[] = [];
  const db = {
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn, args });
      return { data: 2, error: null };
    },
    auth: { admin: { listUsers: async () => ({ data: { users }, error: null }) } },
  };
  return { db: db as never, calls };
}

describe("delete with account", () => {
  it("deletes by owner and key before the account goes, and stops the deletion if it fails", async () => {
    process.env.MEMBER_KEY_SECRET = SECRET;
    const { db, calls } = fakeDb();
    expect(await deleteUnseen(db, { id: "u1", email: "someone@example.com" })).toBe(2);
    expect(calls[0].fn).toBe("delete_unseen");
    expect(calls[0].args).toMatchObject({ p_owner: "u1" });
    expect((calls[0].args as { p_key: string }).p_key).toMatch(/^[0-9a-f]{64}$/);
    const actions = readFileSync("app/account/actions.ts", "utf8");
    expect(actions.indexOf("deleteUnseen(")).toBeLessThan(actions.indexOf("auth.admin.deleteUser("));
    expect(actions).toContain('if (!gone) redirect("/account?problem=delete-failed#data");');
  });

  it("refuses with no key, so the account stays and no used reading is lost", async () => {
    const { db, calls } = fakeDb();
    await expect(deleteUnseen(db, { id: "u1", email: "someone@example.com" }, "")).rejects.toThrow("No member key");
    expect(calls).toHaveLength(0);
    expect(SQL).toContain("if p_key is null then\n    raise exception 'no member key';");
  });

  it("gives documents added before keys the owner's key first, so those that stay keep counting", () => {
    expect(SQL).toContain("update public.documents set member_key = p_key where created_by = p_owner and member_key is null;");
  });

  it("stops the nightly sweep when no members are listed", async () => {
    const { db, calls } = fakeDb([]);
    expect(await deleteOrphans(db, SECRET)).toBeNull();
    expect(calls).toHaveLength(0);
    expect(SQL).toContain("if p_live_keys is null or cardinality(p_live_keys) = 0 then");
  });

  it("sweeps orphans with every live member's key, and does nothing without the secret", async () => {
    const { db, calls } = fakeDb([{ email: "a@example.com" }, { email: "b@example.com" }, {}]);
    expect(await deleteOrphans(db, SECRET)).toBe(2);
    expect((calls[0].args as { p_live_keys: string[] }).p_live_keys).toHaveLength(2);
    const none = fakeDb([{ email: "a@example.com" }]);
    expect(await deleteOrphans(none.db, "")).toBeNull();
    expect(none.calls).toHaveLength(0);
  });

  it("tests what the public can see at that moment, as the row rule does", () => {
    expect(SQL).toContain("coalesce(regexp_replace(lower(d.industry), '\\s', '', 'g'), '') = 'held'");
    expect(SQL).toContain("or coalesce(d.awaiting_check, false)");
    expect(SQL).toContain("or (d.status <> 'done' and not coalesce(d.site_refused, false))");
    expect(SQL).toContain("select not d.dispute_hold");
  });

  it("skips shared documents, another member's paste, and orphans with no key", () => {
    expect(SQL.match(/and not exists \(select 1 from public\.documents o where o\.same_as = d\.id\)/g)).toHaveLength(2);
    expect(SQL).toContain("      and d.member_key = p_key\n");
    expect(SQL).toContain("where d.created_by is null\n      and d.member_key is not null");
  });

  it("keeps each used reading so free readings never restart, and counts it in every limit", () => {
    expect(SQL.match(/insert into public\.used_readings/g)).toHaveLength(3);
    expect(SQL.match(/from public\.used_readings u where u\.member_key = p_key/g)?.length).toBe(3);
    expect(SQL).toContain("select used_at from public.used_readings where p_key is not null and member_key = p_key");
    expect(SQL).toContain("revoke all on public.used_readings from anon, authenticated;");
    expect(SQL).toMatch(/revoke execute on function public\.delete_unseen\(uuid, text\) from public, anon, authenticated;/);
    expect(SQL).toMatch(/revoke execute on function public\.delete_orphans\(text\[\]\) from public, anon, authenticated;/);
  });

  it("a paste tried again after the AI answered counts each try", () => {
    expect(SQL).toContain("if spent.ai_used and spent.member_key is not null then");
    expect(SQL).toContain("values (spent.member_key, spent.created_at);");
    expect(SQL).toContain("member_key = p_key, ai_used = false");
  });

  it("says so on the account page and in the privacy notice (PENDING the PO's signature)", () => {
    expect(ACCOUNT_PAGE.deleteLines).toContain("Published documents you added stay on the site.");
    expect(ACCOUNT_PAGE.deleteLines).toContain("Readings only you can see are deleted.");
    const notice = JSON.stringify(privacyNotice(LEGAL_FACTS));
    expect(notice).toContain('"Deleting your account deletes readings only you can see.","We still keep the scrambled email for its two years."');
  });
});
