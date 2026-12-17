const quiz = [
  {
    id: "order",
    prompt: "In what order are the stages applied at the transmitter?",
    options: [
      { id: "a", text: "Hamming, then Huffman" },
      { id: "b", text: "Huffman, then Hamming" },
      { id: "c", text: "Both at once" },
    ],
    answerId: "b",
    explanation: "Source coding comes first to remove redundancy; channel coding then adds protective redundancy. Doing it the other way round would compress away the parity bits.",
    topic: "System design",
  },
  {
    id: "size-growth",
    prompt: "Huffman coding gives 108 bits. How many bits go into the channel after Hamming (7,4)?",
    options: [
      { id: "a", text: "108" },
      { id: "b", text: "135" },
      { id: "c", text: "189" },
      { id: "d", text: "216" },
    ],
    answerId: "c",
    explanation: "108 bits make 27 blocks of 4. Each becomes 7 bits: 27 × 7 = 189.",
    topic: "Bit counts",
  },
  {
    id: "error-propagation",
    prompt: "One bit error is left in the Huffman stream. What can happen to the text?",
    options: [
      { id: "a", text: "Exactly one character changes" },
      { id: "b", text: "The text after that point can be garbled" },
      { id: "c", text: "Nothing, Huffman codes correct errors" },
    ],
    answerId: "b",
    explanation: "Code words have different lengths and no separators. A wrong bit can make the decoder cut the stream in the wrong places from then on.",
    topic: "Error propagation",
  },
  {
    id: "two-in-block",
    prompt: "Two bits in the same 7-bit block are flipped. What does the Hamming decoder do?",
    options: [
      { id: "a", text: "Corrects both" },
      { id: "b", text: "Flips a third bit, leaving the block wrong" },
      { id: "c", text: "Asks for the block again" },
    ],
    answerId: "b",
    explanation: "d_min is 3, so only single errors are corrected. Two errors produce a syndrome that points at a third bit.",
    topic: "Channel decoding",
  },
  {
    id: "seed",
    prompt: "Why does the simulator use a seeded random generator?",
    options: [
      { id: "a", text: "To make the channel less noisy" },
      { id: "b", text: "So the same settings always give the same errors and can be compared" },
      { id: "c", text: "Because true random numbers are not allowed" },
    ],
    answerId: "b",
    explanation: "With a fixed seed, switching channel coding on and off uses the same pattern of random draws, so the comparison is fair and repeatable.",
    topic: "Simulation",
  },
];

export default quiz;
