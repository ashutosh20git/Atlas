// References shared by ITCT experiments. Textbooks are from the 2026-27 syllabus.
export const bose = (detail: string) => ({
  kind: "textbook" as const,
  label: 'Ranjan Bose, "Information Theory, Coding and Cryptography"',
  detail,
});
export const haykin = (detail: string) => ({ kind: "textbook" as const, label: 'Simon Haykin, "Communication Systems"', detail });
export const sklar = (detail: string) => ({
  kind: "textbook" as const,
  label: 'Bernard Sklar, "Digital Communications: Fundamentals and Applications"',
  detail,
});
export const nptelCoding = {
  kind: "course" as const,
  label: "NPTEL: Coding Theory, Dr. Andrew Thangaraj, IIT Madras",
  href: "https://nptel.ac.in/courses/117106031",
};
export const nptel = {
  kind: "course" as const,
  label: "NPTEL: Information Theory, Coding and Cryptography, Prof. Ranjan Bose, IIT Delhi",
  href: "https://nptel.ac.in/courses/108102117",
};
export const octave = (detail: string) => ({ kind: "official" as const, label: "GNU Octave documentation", detail, href: "https://docs.octave.org/latest/" });
