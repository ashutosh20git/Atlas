const quiz = [
  {
    id: "bch-parameters",
    prompt: "BCH (15,7) has a generator of degree 8. How many parity bits does each codeword have?",
    options: [
      { id: "a", text: "7" },
      { id: "b", text: "8" },
      { id: "c", text: "15" },
    ],
    answerId: "b",
    explanation: "The number of parity bits equals the degree of g(x): n − k = 15 − 7 = 8.",
    topic: "BCH parameters",
  },
  {
    id: "bch-roots",
    prompt: "To correct t = 2 errors, which powers of α must be roots of the BCH generator?",
    options: [
      { id: "a", text: "α and α²" },
      { id: "b", text: "α, α², α³ and α⁴" },
      { id: "c", text: "α¹ to α¹⁵" },
    ],
    answerId: "b",
    explanation: "A t-error-correcting BCH code needs 2t consecutive powers of α as roots: α to α⁴ for t = 2. Including α and α³ is enough, since α² and α⁴ follow for binary polynomials.",
    topic: "BCH design",
  },
  {
    id: "three-errors",
    prompt: "What does the BCH (15,7) decoder do with three bit errors?",
    options: [
      { id: "a", text: "Always corrects them" },
      { id: "b", text: "Always reports that it failed" },
      { id: "c", text: "Sometimes reports a failure and sometimes returns a wrong codeword" },
    ],
    answerId: "c",
    explanation: "Three errors are beyond t = 2. For some patterns the error locator has no valid roots and decoding fails; for others the received word is within 2 bits of a different codeword, which is returned without warning.",
    topic: "Beyond t errors",
  },
  {
    id: "rs-dmin",
    prompt: "What is the minimum distance of RS (15,11)?",
    options: [
      { id: "a", text: "3" },
      { id: "b", text: "4" },
      { id: "c", text: "5" },
    ],
    answerId: "c",
    explanation: "Reed-Solomon codes meet the Singleton bound: d_min = n − k + 1 = 15 − 11 + 1 = 5, so they correct 2 symbol errors.",
    topic: "Reed-Solomon",
  },
  {
    id: "rs-burst",
    prompt: "All four bits of one RS (15,11) symbol are flipped. How many errors does the decoder see?",
    options: [
      { id: "a", text: "1" },
      { id: "b", text: "4" },
      { id: "c", text: "Too many to correct" },
    ],
    answerId: "a",
    explanation: "RS codes count errors in symbols. However many bits change inside one 4-bit symbol, it is one symbol error, and one of the two corrections is used.",
    topic: "Burst errors",
  },
];

export default quiz;
