const quiz = [
  {
    id: "which-channels",
    prompt: "In 5G NR, which channels use LDPC codes?",
    options: [
      { id: "a", text: "The data channels" },
      { id: "b", text: "The control channels only" },
      { id: "c", text: "Every channel" },
    ],
    answerId: "a",
    explanation: "TS 38.212 specifies LDPC coding for the shared data channels and polar coding for control information.",
    topic: "5G coding choices",
  },
  {
    id: "low-density",
    prompt: "What does 'low density' refer to in an LDPC code?",
    options: [
      { id: "a", text: "A low code rate" },
      { id: "b", text: "Few 1s in the parity check matrix" },
      { id: "c", text: "A low signal-to-noise ratio" },
    ],
    answerId: "b",
    explanation: "Each row and column of H has only a few 1s. That keeps the work per decoding round small, whatever the rate.",
    topic: "LDPC definition",
  },
  {
    id: "tanner-graph",
    prompt: "In a Tanner graph, what does an edge stand for?",
    options: [
      { id: "a", text: "A 1 in the parity check matrix" },
      { id: "b", text: "A codeword" },
      { id: "c", text: "A transmitted symbol" },
    ],
    answerId: "a",
    explanation: "Bit nodes and check nodes are joined wherever H has a 1: that bit takes part in that parity check.",
    topic: "Tanner graph",
  },
  {
    id: "decoding",
    prompt: "How is an LDPC code usually decoded?",
    options: [
      { id: "a", text: "With a syndrome lookup table" },
      { id: "b", text: "With iterative message passing between bit and check nodes" },
      { id: "c", text: "With the Viterbi algorithm on a trellis" },
    ],
    answerId: "b",
    explanation: "Belief propagation (or its min-sum version) passes likelihoods along the Tanner graph for several rounds until all checks are satisfied.",
    topic: "Decoding",
  },
  {
    id: "quasi-cyclic",
    prompt: "Why does 5G NR use quasi-cyclic LDPC codes built from base graphs?",
    options: [
      { id: "a", text: "They need no parity bits" },
      { id: "b", text: "One structure gives many block sizes, and the shifted blocks suit parallel hardware" },
      { id: "c", text: "They can be decoded without any iterations" },
    ],
    answerId: "b",
    explanation: "Replacing each base graph entry with a shifted Z × Z identity block gives a family of codes from one description, and the regular blocks are easy to process in parallel.",
    topic: "Code structure",
  },
];

export default quiz;
