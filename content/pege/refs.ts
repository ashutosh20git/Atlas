// References shared by PEGE experiments. Books and links are from the 2026-27 syllabus (2626PC13, 2626PC33).
export const rashid = (detail: string) => ({ kind: "textbook" as const, label: 'M. H. Rashid, "Power Electronics: Circuits, Devices and Applications"', detail });
export const singh = (detail: string) => ({ kind: "textbook" as const, label: 'M. D. Singh and K. B. Khanchandani, "Power Electronics"', detail });
export const mohan = (detail: string) => ({ kind: "textbook" as const, label: 'N. Mohan, T. Undeland and W. Robbins, "Power Electronics: Converters, Applications and Design"', detail });
export const khan = (detail: string) => ({ kind: "textbook" as const, label: 'B. H. Khan, "Non-conventional Energy Resources"', detail });
export const nptelPe = {
  kind: "course" as const,
  label: "NPTEL: Fundamentals of Power Electronics, Prof. L. Umanand, IISc Bangalore",
  href: "https://onlinecourses.nptel.ac.in/noc23_ee03/preview",
};
export const vlab1 = { kind: "course" as const, label: "Amrita virtual lab (power electronics)", href: "https://vlab.amrita.edu/?sub=77&brch=297" };
export const vlab2 = { kind: "course" as const, label: "Amrita virtual lab (power electronics, second branch)", href: "https://vlab.amrita.edu/?sub=77&brch=298" };
