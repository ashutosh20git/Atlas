import { describe, expect, it } from "vitest";
import { getLibraryCourse, libraryCourses } from "@content/library";
import { ResourceInput } from "@/lib/resource-input";
import { isUnknownContentPath } from "@/lib/known-paths";

describe("Semester 6 library courses", () => {
  it("has the three core courses in syllabus order, then the six Program Elective II courses", () => {
    expect(libraryCourses.map((c) => c.code)).toEqual(["2626PC11", "2626PC12", "2626PC13", "2626PE11", "2626PE12", "2626PE13", "2626PE14", "2626PE15", "2626PE16"]);
    expect(libraryCourses.filter((c) => c.group === "core").map((c) => c.slug)).toEqual(["eta", "itct", "pege"]);
  });
  it("every course has a unique slug, four numbered modules, books and https links", () => {
    expect(new Set(libraryCourses.map((c) => c.slug)).size).toBe(libraryCourses.length);
    for (const c of libraryCourses) {
      expect(c.slug, c.name).toMatch(/^[a-z0-9-]{2,40}$/);
      expect(c.modules.map((m) => m.number), c.name).toEqual([1, 2, 3, 4]);
      for (const m of c.modules) expect(m.topics.length, `${c.name} ${m.number}`).toBeGreaterThan(40);
      expect(c.textbooks.length, c.name).toBeGreaterThan(0);
      for (const l of c.courses) expect(l.href, c.name).toMatch(/^https:\/\//);
    }
  });
  it("every course has a library URL and accepts resources", () => {
    for (const c of libraryCourses) {
      expect(isUnknownContentPath(`/library/${c.slug}`), c.slug).toBe(false);
      const r = ResourceInput.safeParse({ course: c.slug, module: "1", kind: "notes", title: "Module notes", source_label: "Own notes", permission_note: "Own notes", external_url: "https://example.com/n.pdf" });
      expect(r.success, c.slug).toBe(true);
    }
    expect(getLibraryCourse("ml")?.name).toBe("Machine Learning");
    expect(isUnknownContentPath("/library/nope")).toBe(true);
  });
});
