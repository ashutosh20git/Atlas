import { bose, haykin, nptel, octave } from "../refs";

export default {
  subject: "itct",
  slug: "viterbi",
  number: 5,
  title: "Convolutional codes: Viterbi decoding",
  shortTitle: "Viterbi decoding",
  courseCode: "2626PC32",
  modules: [3],
  co: "CO2",
  tools: "Octave or MATLAB",
  review: { status: "draft" },
  formulae: [
    "Rate 1/2, constraint length K = 3",
    "g1 = 111 (7 octal),  g2 = 101 (5 octal)",
    "v1 = u ⊕ s1 ⊕ s2,  v2 = u ⊕ s2",
    "Branch metric = Hamming distance to the received pair",
    "Path metric = previous path metric + branch metric (keep the smaller)",
  ],
  hasSimulation: true,
  references: [
    bose("Read convolutional codes, state and trellis diagrams, and the Viterbi algorithm."),
    haykin("Read the section on convolutional codes and maximum likelihood decoding."),
    nptel,
    octave("For bitshift, bitand and Inf used in the program."),
  ],
} as const;
