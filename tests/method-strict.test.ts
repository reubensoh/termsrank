import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { METHOD_STRICT } from "@/lib/copy";
import { PROMPT_VERSION } from "@/lib/versions";

const { default: Method } = await import("@/app/method/page");

describe("the method page", () => {
  it("says the stricter rules, under the prompt that uses them", () => {
    const html = renderToStaticMarkup(Method());
    expect(html).toContain("<h2>Opt-outs and licences</h2>");
    for (const line of METHOD_STRICT) expect(html).toContain(line);
    expect(html).toContain(`Prompt ${PROMPT_VERSION}.`);
    expect(PROMPT_VERSION).toBe("event-7");
  });
});
