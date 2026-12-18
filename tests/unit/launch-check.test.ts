import { describe, expect, it } from "vitest";
import { launchFindings, type LaunchInput } from "@/lib/launch-check";

const ready: LaunchInput = {
  site: { privacyContact: "dpo@college.edu.in", privacyReviewed: true, syllabusUrl: "https://college.edu.in/syllabus.pdf", batches: ["E1", "E2"], allowedEmailDomains: ["college.edu.in"], vivaPractice: false },
  env: { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k", SUPABASE_SERVICE_ROLE_KEY: "s", ERROR_WEBHOOK_URL: "https://errors.example/ingest" },
  experiments: [{ subject: "itct", slug: "huffman", title: "Huffman", review: { status: "reviewed", by: "Prof. A", on: "2027-01-10" } }],
  benchConfirmedBy: "Prof. B",
  vivaEvalPassed: false,
  sampleSlotsInDatabase: 0,
};

describe("launch check (Phase 7)", () => {
  it("is clear when everything is supplied", () => {
    expect(launchFindings(ready).filter((f) => f.level === "blocker")).toEqual([]);
  });
  it("blocks on placeholders the team must supply", () => {
    const f = launchFindings({ ...ready, site: { ...ready.site, privacyContact: "privacy-contact@example.invalid", privacyReviewed: false } });
    expect(f.filter((x) => x.level === "blocker").map((x) => x.area)).toEqual(["Privacy", "Privacy"]);
  });
  it("blocks without accounts, because the overview would show the sample timetable", () => {
    const f = launchFindings({ ...ready, env: {} });
    expect(f.some((x) => x.level === "blocker" && x.area === "Accounts")).toBe(true);
  });
  it("blocks while sample timetable rows remain in the database", () => {
    const f = launchFindings({ ...ready, sampleSlotsInDatabase: 3 });
    expect(f.find((x) => x.area === "Timetable")?.level).toBe("blocker");
  });
  it("lists every draft page", () => {
    const f = launchFindings({ ...ready, experiments: [...ready.experiments, { subject: "pege", slug: "scr-vi", title: "SCR", review: { status: "draft" } }] });
    expect(f.filter((x) => x.area === "Draft content").map((x) => x.text)).toEqual(["pege/scr-vi: SCR"]);
  });
  it("blocks the viva unless the evaluation passed", () => {
    const f = launchFindings({ ...ready, site: { ...ready.site, vivaPractice: true } });
    expect(f.some((x) => x.level === "blocker" && x.area === "AI viva")).toBe(true);
    expect(launchFindings({ ...ready, site: { ...ready.site, vivaPractice: true }, vivaEvalPassed: true }).some((x) => x.area === "AI viva" && x.level === "blocker")).toBe(false);
  });
  it("blocks until a teacher confirms the bench", () => {
    expect(launchFindings({ ...ready, benchConfirmedBy: null }).some((x) => x.area === "PEGE bench" && x.level === "blocker")).toBe(true);
  });
});
