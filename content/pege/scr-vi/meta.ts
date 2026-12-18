import { nptelPe, rashid, singh, vlab1 } from "../refs";

export default {
  subject: "pege",
  slug: "scr-vi",
  number: 1,
  title: "V-I characteristics of SCR (IL, IH, VBO)",
  shortTitle: "SCR characteristics",
  courseCode: "2626PC33",
  modules: [1],
  co: "CO1",
  tools: "SCR characteristics kit, DC supplies, ammeters and voltmeters",
  review: { status: "draft" },
  formulae: [
    "Forward blocking: IA ≈ leakage only, until VAK reaches VBO",
    "VBO falls as gate current IG rises",
    "Turn-on latches only if IA ≥ IL when the gate pulse ends",
    "The SCR turns off when IA falls below IH (IH < IL)",
  ],
  hasSimulation: true,
  references: [rashid("Read the chapter on thyristors: two-transistor model, V-I characteristics and turn-on."), singh("Read the SCR characteristics and gate triggering sections."), nptelPe, vlab1],
} as const;
