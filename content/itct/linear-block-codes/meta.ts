import { bose, sklar, nptel, octave } from "../refs";

export default {
  subject: "itct",
  slug: "linear-block-codes",
  number: 3,
  title: "Linear block codes",
  shortTitle: "Linear block codes",
  courseCode: "2626PC32",
  modules: [2],
  co: "CO2",
  tools: "Octave or MATLAB",
  review: { status: "draft" },
  formulae: [
    "G = [I_k | P]   (k × n)",
    "H = [Pᵀ | I_(n−k)]   ((n−k) × n)",
    "c = m G   (mod 2)",
    "s = r Hᵀ   (mod 2)",
    "Detects d_min − 1 errors, corrects ⌊(d_min − 1) / 2⌋",
  ],
  hasSimulation: true,
  references: [
    bose("Read linear block codes, the generator and parity check matrices, and syndrome decoding."),
    sklar("Read the chapter on channel coding: linear block codes and syndrome decoding."),
    nptel,
    octave("For eye, mod and find used in the program."),
  ],
} as const;
