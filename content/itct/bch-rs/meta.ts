import { bose, linCostello, nptel, octave } from "../refs";

export default {
  subject: "itct",
  slug: "bch-rs",
  number: 6,
  title: "BCH and RS codes",
  shortTitle: "BCH and RS codes",
  courseCode: "2626PC32",
  modules: [3],
  co: "CO3",
  tools: "Octave or MATLAB",
  review: { status: "draft" },
  formulae: [
    "GF(16) from p(x) = x⁴ + x + 1, α a root",
    "BCH (15,7), t = 2: g(x) = m1(x) m3(x) = x⁸ + x⁷ + x⁶ + x⁴ + 1",
    "Syndromes S_j = r(α^j), j = 1 … 2t",
    "RS (15,11), t = 2: g(x) = (x − α)(x − α²)(x − α³)(x − α⁴)",
    "RS: d_min = n − k + 1",
  ],
  hasSimulation: true,
  references: [
    bose("Read Galois fields, BCH codes and Reed-Solomon codes."),
    linCostello("Read the chapters on BCH codes and Reed-Solomon codes, including Berlekamp's algorithm."),
    nptel,
    octave("For containers.Map and xor used in the program."),
  ],
} as const;
