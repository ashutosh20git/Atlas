import { describe, expect, it } from "vitest";
import { parseTimetableCsv } from "@/lib/timetable-csv";
import { sniffFile, MAX_UPLOAD_BYTES } from "@/lib/file-type";
import { buildIndex, search } from "@/lib/search";
import { createLimiter } from "@/lib/rate-limit";

const known = new Set(["itct/huffman", "itct/dmc"]);

describe("timetable CSV import", () => {
  it("reads IST times and ISO times", () => {
    const r = parseTimetableCsv(
      "batch,subject,experiment_slug,starts_at,ends_at\nB1,itct,huffman,2027-01-11 10:15,2027-01-11 12:15\nB2,itct,dmc,2027-01-12T04:45:00Z,2027-01-12T06:45:00Z\n",
      known,
    );
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { batch: "B1", subject: "itct", experiment_slug: "huffman", starts_at: "2027-01-11T04:45:00.000Z", ends_at: "2027-01-11T06:45:00.000Z" },
      { batch: "B2", subject: "itct", experiment_slug: "dmc", starts_at: "2027-01-12T04:45:00.000Z", ends_at: "2027-01-12T06:45:00.000Z" },
    ]);
  });
  it("accepts quoted fields, a BOM, CRLF and blank lines", () => {
    const r = parseTimetableCsv('﻿batch,subject,experiment_slug,starts_at,ends_at\r\n"B1","itct","huffman","2027-01-11 10:15","2027-01-11 12:15"\r\n\r\n', known);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(1);
  });
  it("reports every bad row with its line number and imports nothing", () => {
    const r = parseTimetableCsv(
      [
        "batch,subject,experiment_slug,starts_at,ends_at",
        "B1,itct,nope,2027-01-11 10:15,2027-01-11 12:15",
        "B1,itct,huffman,2027-01-11 12:15,2027-01-11 10:15",
        "B 1,itct,dmc,2027-01-11 10:15,2027-01-11 12:15",
        "B2,itct,dmc,11/01/2027,2027-01-11 12:15",
        "B3,itct,dmc,2027-01-11 10:15,2027-01-11 12:15",
        "B3,itct,dmc,2027-01-18 10:15,2027-01-18 12:15",
      ].join("\n"),
      known,
    );
    expect(r.rows).toEqual([]);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4, 5, 7]);
    expect(r.errors[0].message).toMatch(/itct\/nope/);
    expect(r.errors[1].message).toMatch(/after/);
    expect(r.errors[4].message).toMatch(/twice/);
  });
  it("needs the header", () => {
    expect(parseTimetableCsv("B1,itct,huffman,2027-01-11 10:15,2027-01-11 12:15", known).errors[0].line).toBe(1);
  });
  it("limits the number of rows", () => {
    const body = Array.from({ length: 501 }, (_, i) => `B${i},itct,huffman,2027-01-11 10:15,2027-01-11 12:15`).join("\n");
    expect(parseTimetableCsv(`batch,subject,experiment_slug,starts_at,ends_at\n${body}`, known).errors[0].message).toMatch(/500/);
  });
});

describe("upload type check", () => {
  const bytes = (...parts: (string | number[])[]) =>
    new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...new TextEncoder().encode(p)] : p)));
  it("recognises PDF, PNG and PPTX by content", () => {
    expect(sniffFile(bytes("%PDF-1.7\n..."))).toBe("pdf");
    expect(sniffFile(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "rest"))).toBe("png");
    expect(sniffFile(bytes([0x50, 0x4b, 0x03, 0x04], "....[Content_Types].xml....ppt/presentation.xml"))).toBe("pptx");
  });
  it("rejects other files, including a renamed DOCX and a fake PDF", () => {
    expect(sniffFile(bytes([0x50, 0x4b, 0x03, 0x04], "[Content_Types].xml word/document.xml"))).toBeNull();
    expect(sniffFile(bytes("<html>%PDF-"))).toBeNull();
    expect(sniffFile(bytes("MZ\x90\x00"))).toBeNull();
    expect(sniffFile(new Uint8Array())).toBeNull();
  });
  it("allows 20 MB", () => expect(MAX_UPLOAD_BYTES).toBe(20 * 1024 * 1024));
});

describe("search", () => {
  const index = buildIndex([
    { kind: "experiment", title: "Convolutional codes: Viterbi decoding", href: "/labs/itct/viterbi", text: "trellis path metric survivor" },
    { kind: "experiment", title: "Linear block codes", href: "/labs/itct/linear-block-codes", text: "syndrome decoding Hamming code" },
    { kind: "topic", title: "Module II: Linear block codes and cyclic codes", href: "/labs/itct#module-2", text: "Galois field generator polynomial" },
  ]);
  it("finds by title and by text, title matches first", () => {
    expect(search(index, "viterbi")[0].href).toBe("/labs/itct/viterbi");
    expect(search(index, "syndrome").map((r) => r.href)).toEqual(["/labs/itct/linear-block-codes"]);
    expect(search(index, "linear block")[0].kind).toBe("experiment");
  });
  it("ignores case, accents of punctuation and word order", () => {
    expect(search(index, "  PATH   metric ")).toHaveLength(1);
    expect(search(index, "galois-field")).toHaveLength(1);
  });
  it("needs every word to match", () => expect(search(index, "viterbi galois")).toEqual([]));
  it("returns nothing for an empty or one-letter query", () => {
    expect(search(index, "")).toEqual([]);
    expect(search(index, "a")).toEqual([]);
  });
});

describe("rate limiter", () => {
  it("allows the limit within the window, then blocks, then recovers", () => {
    const l = createLimiter({ limit: 3, windowMs: 1000 });
    expect([0, 10, 20, 30].map((t) => l.check("ip", t))).toEqual([true, true, true, false]);
    expect(l.check("other", 30)).toBe(true);
    expect(l.check("ip", 1001)).toBe(true);
  });
  it("is not reset by flooding it with new keys", () => {
    const l = createLimiter({ limit: 2, windowMs: 60_000 });
    l.check("attacker", 0);
    l.check("attacker", 1);
    for (let i = 0; i < 10_500; i++) l.check(`spray-${i}`, 2);
    expect(l.check("attacker", 3)).toBe(false);
  });
});
