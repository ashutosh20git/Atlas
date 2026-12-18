// Facts the team must supply (guide section 2). Each default below is listed in every phase report.

export const site = {
  name: "ATLAS",
  tagline: "E&TC, TY B.Tech, Semester 6",
  academicYear: "2026-27",
  timeZone: "Asia/Kolkata",

  /** Empty list means any email may sign in. TEAM MUST SUPPLY. */
  allowedEmailDomains: [] as string[],

  /** TEAM MUST SUPPLY real batch names. */
  batches: ["B1", "B2", "B3"] as const,

  /** TEAM MUST SUPPLY before launch. */
  privacyContact: "privacy-contact@example.invalid",

  /** Set to true only after the college has checked the privacy page and consent flow (guide 12). */
  privacyReviewed: false,

  /** Official syllabus page. TEAM MUST SUPPLY a public link to the college's copy. */
  syllabusUrl: null as string | null,

  /** Sections that are switched on. Nav items appear only for built sections, so there are no dead links. */
  features: {
    library: true,
    /** Set NEXT_PUBLIC_VIVA_ENABLED=1 once a model is configured (see README). */
    vivaPractice: process.env.NEXT_PUBLIC_VIVA_ENABLED === "1",
    search: true,
  },
} as const;

export type Batch = (typeof site.batches)[number];
