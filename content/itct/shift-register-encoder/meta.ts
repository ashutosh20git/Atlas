import { bose, linCostello, nptel, octave } from "../refs";

export default {
  subject: "itct",
  slug: "shift-register-encoder",
  number: 4,
  title: "Error control encoder with shift registers",
  shortTitle: "Shift-register encoder",
  courseCode: "2626PC32",
  modules: [2],
  co: "CO2",
  tools: "Octave or MATLAB",
  review: { status: "draft" },
  formulae: [
    "g(x) = x³ + x + 1",
    "p(x) = remainder of x^(n−k) m(x) ÷ g(x)",
    "c(x) = x^(n−k) m(x) + p(x)",
    "Feedback f = input ⊕ s2",
    "s0 ← f,  s1 ← s0 ⊕ f,  s2 ← s1",
  ],
  hasSimulation: true,
  references: [
    bose("Read cyclic codes, generator polynomials and encoder circuits."),
    linCostello("Read the chapter on cyclic codes and their shift-register encoders."),
    nptel,
    octave("For xor, fliplr and deconv used in the program."),
  ],
} as const;
