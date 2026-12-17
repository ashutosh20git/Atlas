const quiz = [
  {
    id: "encode-1011",
    prompt: "With generators 7 and 5 and two zero tail bits, what is the encoded sequence for message 1011?",
    options: [
      { id: "a", text: "11 10 00 01 01 11" },
      { id: "b", text: "11 01 00 10 10 11" },
      { id: "c", text: "11 10 11 00 01 11" },
    ],
    answerId: "a",
    explanation: "Starting from state 00: inputs 1, 0, 1, 1, 0, 0 give outputs 11, 10, 00, 01, 01, 11.",
    topic: "Encoding",
  },
  {
    id: "number-of-states",
    prompt: "How many states does an encoder with constraint length 3 have?",
    options: [
      { id: "a", text: "2" },
      { id: "b", text: "3" },
      { id: "c", text: "4" },
      { id: "d", text: "8" },
    ],
    answerId: "c",
    explanation: "The state is the two earlier bits (s1, s2), so there are 2² = 4 states. K − 1 bits of memory give 2^(K−1) states.",
    topic: "State diagram",
  },
  {
    id: "branch-metric",
    prompt: "Received pair 10, branch output 11. What is the branch metric?",
    options: [
      { id: "a", text: "0" },
      { id: "b", text: "1" },
      { id: "c", text: "2" },
    ],
    answerId: "b",
    explanation: "The branch metric for hard decisions is the Hamming distance: 10 and 11 differ in one bit.",
    topic: "Branch metric",
  },
  {
    id: "survivor",
    prompt: "Two paths enter the same state with path metrics 3 and 1. What does the decoder do?",
    options: [
      { id: "a", text: "Keeps both" },
      { id: "b", text: "Keeps the path with metric 1 and discards the other" },
      { id: "c", text: "Keeps the path with metric 3" },
    ],
    answerId: "b",
    explanation:
      "Any future continuation adds the same amount to both paths, so the one that is behind now can never win. Keeping only the smaller metric is what makes Viterbi efficient.",
    topic: "Add, compare, select",
  },
  {
    id: "tail-bits",
    prompt: "Why are two zero tail bits added after the message?",
    options: [
      { id: "a", text: "To raise the code rate" },
      { id: "b", text: "To bring the encoder back to state 00, so the decoder knows where the path ends" },
      { id: "c", text: "To detect errors in the message" },
    ],
    answerId: "b",
    explanation: "Two zeros flush the two memory stages. The decoder then traces back from state 00, which protects the last message bits as well as the first.",
    topic: "Termination",
  },
];

export default quiz;
