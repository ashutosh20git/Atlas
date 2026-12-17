export default {
  subject: "itct",
  slug: "huffman",
  number: 1,
  title: "Huffman and Shannon-Fano coding",
  shortTitle: "Huffman and Shannon-Fano",
  courseCode: "2626PC32",
  modules: [1],
  co: "CO1",
  tools: "Octave or MATLAB",
  review: { status: "draft" },
  formulae: [
    "I(x) = −log2 p(x)",
    "H = −Σ p log2 p",
    "L = Σ p × length",
    "Efficiency = H / L",
    "Redundancy = 1 − H / L",
    "For Huffman: H ≤ L < H + 1",
  ],
  hasSimulation: true,
  references: [
    {
      kind: "textbook",
      label: 'Ranjan Bose, "Information Theory, Coding and Cryptography"',
      detail: "Read the source coding sections: entropy, prefix codes, Huffman coding and Shannon-Fano coding.",
    },
    {
      kind: "textbook",
      label: 'Simon Haykin, "Communication Systems"',
      detail: "Read the source coding theorem and the worked Huffman examples.",
    },
    {
      kind: "course",
      label: "NPTEL: Information Theory, Coding and Cryptography, Prof. Ranjan Bose, IIT Delhi",
      href: "https://nptel.ac.in/courses/108102117",
    },
    {
      kind: "official",
      label: "GNU Octave documentation",
      detail: "For sort, cumsum and fprintf used in the program.",
      href: "https://docs.octave.org/latest/",
    },
  ],
} as const;
