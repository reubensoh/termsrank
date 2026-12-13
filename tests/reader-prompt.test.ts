import { describe, expect, it, vi } from "vitest";

// No model is called: the client is faked and records what it would have sent.
const sent = vi.hoisted(() => ({ request: null as null | { system: string; output_config: { format: unknown } } }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      parse: async (request: typeof sent.request) => {
        sent.request = request;
        return { stop_reason: "refusal", parsed_output: null };
      },
    };
  },
}));

const { readDocument } = await import("@/lib/reading");
const { PROMPT_VERSION } = await import("@/lib/versions");

describe("the reader's instructions", async () => {
  await readDocument("Made up terms.", "https://example.com/terms").catch(() => null);
  const request = sent.request!;
  const schema = JSON.stringify(request.output_config.format);

  it("tell it to answer Gambling for betting, casino and lottery businesses, in counsel's words", () => {
    expect(request.system).toContain(
      "If the business offers betting, casino or lottery services, answer Gambling, whatever else it does and whatever this document covers.",
    );
  });

  it("offer Gambling, and never Government or Held", () => {
    expect(schema).toContain('"Gambling"');
    expect(schema).not.toContain('"Government"');
    expect(schema).not.toContain('"Held"');
  });

  it("carry a new prompt version, so older readings show their own", () => {
    expect(PROMPT_VERSION).toBe("event-2");
  });
});
