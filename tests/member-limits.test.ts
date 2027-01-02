import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { memberKey, normaliseEmail } from "@/lib/member-key";

// Made up addresses only. The security audit, findings 1 and 3 (the PO, 27 Dec 2026).
const sql = readFileSync("supabase/migrations/20261227010000_member_limits.sql", "utf8");

describe("one person, one key", () => {
  it("reads an email in one form: lower case, no plus tag, and Gmail without dots", () => {
    expect(normaliseEmail("  Sam.Person+new@Example.TEST ")).toBe("sam.person@example.test");
    expect(normaliseEmail("s.a.m+x@googlemail.com")).toBe("sam@gmail.com");
    expect(normaliseEmail("sam@gmail.com")).toBe("sam@gmail.com");
    expect(normaliseEmail("+only@example.test")).toBe("+only@example.test");
  });

  it("gives every form of one email the same key, and other people other keys", () => {
    const k = memberKey("sam@gmail.com")!;
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(memberKey("S.A.M+again@googlemail.com")).toBe(k);
    expect(memberKey("sam@example.test")).not.toBe(k);
    expect(k).not.toContain("sam");
  });

  it("depends on the server secret, and is never made without a long one", () => {
    expect(memberKey("sam@gmail.com", "another-made-up-key-for-tests-0123456789")).not.toBe(memberKey("sam@gmail.com"));
    expect(memberKey("sam@gmail.com", "")).toBeNull();
    expect(memberKey("sam@gmail.com", "short")).toBeNull();
    expect(memberKey("", "another-made-up-key-for-tests-0123456789")).toBeNull();
  });
});

describe("the database limits", () => {
  it("count a person's links by account or by key, so a deleted account's links still count", () => {
    expect(sql.match(/\(created_by = p_viewer or member_key = p_key\)/g)).toHaveLength(3);
    expect(sql).toContain("where (created_by = p_viewer or (p_key is not null and member_key = p_key)) and (status <> 'failed' or ai_used)");
    expect(sql).toContain("grant execute on function public.member_used(uuid, text) to service_role;");
    expect(sql).toContain("insert into public.documents (slug, url, company, created_by, member_key)");
    expect(sql).toContain("member_key = p_key\n  where id = p_document_id");
  });

  it("count toward the site's day only links that used a reading, including those of deleted accounts", () => {
    expect(sql).toContain("and (d.status <> 'failed' or d.ai_used)");
    expect(sql).toContain("(d.member_key is not null");
  });

  it("refuse a member with no key, and keep the key from the public", () => {
    expect(sql.match(/raise exception 'no member key'/g)).toHaveLength(2);
    expect(sql).toContain("raise exception 'member_key is open to the public'");
    expect(sql).not.toMatch(/grant select[^;]*member_key/);
    expect(sql).toMatch(/^begin;$/m);
    expect(sql).toMatch(/^commit;$/m);
  });
});

describe("the site's day counts every reading that reached the AI (the security fixes, fix A, 2 Jan 2027)", () => {
  const cap = readFileSync("supabase/migrations/20270102010000_site_cap_used.sql", "utf8");
  it("adds the readings kept after their document went to the site's daily count, in the database and on the server", () => {
    expect(cap).toContain("select count(*) from public.used_readings u where u.used_at >= now() - interval '24 hours'");
    expect(cap).toContain("raise exception 'site full today'");
    expect(cap).toContain("grant execute on function public.add_document(text, text, text, uuid, int, int, text) to service_role;");
    expect(cap.trim().endsWith("commit;")).toBe(true);
    const js = readFileSync("lib/allowance.ts", "utf8");
    expect(js).toContain('from("used_readings").select("member_key", { count: "exact", head: true }).gte("used_at", since)');
    expect(js).toContain("counted + (kept ?? 0) < siteLimit");
  });

  it("caps a paste at 300,000 characters, set from the longest document we hold", async () => {
    const { MAX_PASTE } = await import("@/lib/questions");
    expect(MAX_PASTE).toBe(300_000);
    expect(readFileSync("app/actions.ts", "utf8")).toContain("if (text.length > MAX_PASTE)");
  });
});
