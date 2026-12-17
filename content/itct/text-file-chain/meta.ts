import { bose, haykin, nptel, octave } from "../refs";

export default {
  subject: "itct",
  slug: "text-file-chain",
  number: 7,
  title: "Source and channel coding of a text file",
  shortTitle: "Text file transmission",
  courseCode: "2626PC32",
  modules: [1, 2, 3],
  co: "CO3",
  tools: "Octave or MATLAB",
  review: { status: "draft" },
  formulae: [
    "Text → Huffman → Hamming (7,4) → BSC(p) → decode → text",
    "Compression ratio = text bits / Huffman bits",
    "Channel bits = ⌈Huffman bits / 4⌉ × 7",
    "Expected bit errors ≈ p × channel bits",
  ],
  hasSimulation: true,
  references: [
    bose("Read source coding and channel coding, and how the two are combined."),
    haykin("Read the source coding and channel coding theorems."),
    nptel,
    octave("For unique, accumarray, reshape and rand used in the program."),
  ],
} as const;
