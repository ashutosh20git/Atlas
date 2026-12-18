import { describe, expect, it } from "vitest";
import { isUnknownContentPath } from "@/lib/known-paths";

describe("isUnknownContentPath (proxy 404 check)", () => {
  it("lets real subject, experiment and library pages through", () => {
    for (const p of ["/", "/labs", "/labs/itct", "/labs/pege/", "/labs/itct/huffman", "/labs/pege/pv-array", "/library", "/library/pege", "/library/eta", "/library/ml", "/search", "/privacy"]) {
      expect(isUnknownContentPath(p), p).toBe(false);
    }
  });
  it("flags unknown subjects, experiments and library courses", () => {
    for (const p of ["/labs/nope", "/labs/itct/nope", "/labs/nope/huffman", "/labs/itct/scr-vi", "/library/nope", "/labs/eta", "/library/itct-lab"]) {
      expect(isUnknownContentPath(p), p).toBe(true);
    }
  });
  it("leaves other routes to Next.js", () => {
    for (const p of ["/viva/itct/nope", "/api/x", "/labs/itct/huffman/extra", "/nope"]) {
      expect(isUnknownContentPath(p), p).toBe(false);
    }
  });
});
