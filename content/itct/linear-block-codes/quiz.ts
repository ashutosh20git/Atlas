const quiz = [
  {
    id: "encode-1011",
    prompt: "With P rows 110, 011, 111, 101, what is the codeword for message 1011?",
    options: [
      { id: "a", text: "1011100" },
      { id: "b", text: "1011010" },
      { id: "c", text: "1011001" },
      { id: "d", text: "1011111" },
    ],
    answerId: "a",
    explanation: "Parity = rows 1, 3 and 4 of P added mod 2: 110 + 111 + 101 = 100. The codeword is the message followed by the parity: 1011100.",
    topic: "Encoding",
  },
  {
    id: "dmin-capability",
    prompt: "A linear block code has minimum distance 3. How many errors can it correct?",
    options: [
      { id: "a", text: "0" },
      { id: "b", text: "1" },
      { id: "c", text: "2" },
      { id: "d", text: "3" },
    ],
    answerId: "b",
    explanation: "It corrects ⌊(3 − 1) / 2⌋ = 1 error. It can detect up to 2, but it cannot both detect and correct 2.",
    topic: "Minimum distance",
  },
  {
    id: "syndrome-zero",
    prompt: "The syndrome of a received word is 000. What can you say?",
    options: [
      { id: "a", text: "There are certainly no errors" },
      { id: "b", text: "The received word is a codeword" },
      { id: "c", text: "Exactly one bit is wrong" },
    ],
    answerId: "b",
    explanation:
      "A zero syndrome means r is a codeword. Usually that means no errors, but an error pattern that is itself a codeword (3 or more bits here) also gives a zero syndrome.",
    topic: "Syndrome",
  },
  {
    id: "syndrome-column",
    prompt: "A single error is at bit 3. The syndrome equals…",
    options: [
      { id: "a", text: "row 3 of G" },
      { id: "b", text: "column 3 of H" },
      { id: "c", text: "row 3 of H" },
      { id: "d", text: "the third message bit" },
    ],
    answerId: "b",
    explanation: "s = r Hᵀ = (c + e) Hᵀ = e Hᵀ. With e having a single 1 at bit 3, this picks out column 3 of H.",
    topic: "Syndrome decoding",
  },
  {
    id: "two-errors",
    prompt: "What happens when two bits of a (7,4) Hamming codeword are flipped?",
    options: [
      { id: "a", text: "Both are corrected" },
      { id: "b", text: "The syndrome is zero" },
      { id: "c", text: "The decoder flips a third bit and the result is wrong" },
    ],
    answerId: "c",
    explanation:
      "The syndrome is the XOR of two columns of H, which equals a third column. The decoder takes that as a single error, flips it, and returns a different codeword.",
    topic: "Error correction limits",
  },
];

export default quiz;
