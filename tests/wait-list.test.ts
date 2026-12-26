import { describe, expect, it } from "vitest";
import { APIError } from "@anthropic-ai/sdk";
import { isWaiting, spendLimitReached, WAITING_MARK } from "@/lib/wait-list";

// The wait list for readings (the PO, 26 Dec 2026). Made up errors only.
const api = (status: number, type: string, message: string) => new APIError(status, { type: "error", error: { type, message } }, message, new Headers());

describe("the spending limit", () => {
  it("is reached on a billing error, a payment error, or a message about the usage limit or credit balance", () => {
    expect(spendLimitReached(api(400, "invalid_request_error", "You have reached your specified API usage limits."))).toBe(true);
    expect(spendLimitReached(api(400, "invalid_request_error", "Your credit balance is too low to access the API."))).toBe(true);
    expect(spendLimitReached(api(402, "billing_error", "Payment required"))).toBe(true);
    expect(spendLimitReached(api(403, "billing_error", "Billing problem"))).toBe(true);
  });

  it("is not reached on a rate limit, an overload, a bad request or an ordinary error", () => {
    expect(spendLimitReached(api(429, "rate_limit_error", "Number of requests has exceeded your rate limit."))).toBe(false);
    expect(spendLimitReached(api(529, "overloaded_error", "Overloaded"))).toBe(false);
    expect(spendLimitReached(api(400, "invalid_request_error", "max_tokens is too large"))).toBe(false);
    expect(spendLimitReached(new Error("usage limits"))).toBe(false);
  });

  it("marks a waiting document apart from a new link about to start", () => {
    expect(isWaiting({ status: "queued", error: WAITING_MARK })).toBe(true);
    expect(isWaiting({ status: "queued", error: null })).toBe(false);
    expect(isWaiting({ status: "failed", error: WAITING_MARK })).toBe(false);
  });
});
