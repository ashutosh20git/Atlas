const quiz = [
  {
    id: "codeword-1101",
    prompt: "With g(x) = x³ + x + 1, what is the systematic codeword for message 1101?",
    options: [
      { id: "a", text: "1101001" },
      { id: "b", text: "1101100" },
      { id: "c", text: "1101010" },
      { id: "d", text: "1101111" },
    ],
    answerId: "a",
    explanation: "The registers end at s0 s1 s2 = 100. Reading s2 s1 s0 gives parity 001, so the codeword is 1101001.",
    topic: "Encoding",
  },
  {
    id: "feedback",
    prompt: "What is the feedback value in this encoder?",
    options: [
      { id: "a", text: "The input bit" },
      { id: "b", text: "The input bit XOR s2" },
      { id: "c", text: "s0 XOR s1" },
    ],
    answerId: "b",
    explanation: "The feedback is the input XOR the last register s2. It goes into s0 and, through the XOR gate for the x term, into s1.",
    topic: "Encoder circuit",
  },
  {
    id: "gate-positions",
    prompt: "Why is there an XOR gate before s1 but not before s2?",
    options: [
      { id: "a", text: "g(x) has an x term but no x² term" },
      { id: "b", text: "s2 holds the oldest bit" },
      { id: "c", text: "To keep the circuit small" },
    ],
    answerId: "a",
    explanation: "Each non-zero middle coefficient of g(x) needs an XOR. x³ + x + 1 has a 1 for x and a 0 for x², so only s1 gets a gate.",
    topic: "Generator polynomial",
  },
  {
    id: "parity-1011",
    prompt: "Message 1011 gives parity 000. Why?",
    options: [
      { id: "a", text: "The encoder was reset wrongly" },
      { id: "b", text: "x³ m(x) is already a multiple of g(x), because m(x) = g(x)" },
      { id: "c", text: "All messages with three 1s give 000" },
    ],
    answerId: "b",
    explanation: "1011 is x³ + x + 1, which is g(x) itself. x³ g(x) divided by g(x) leaves no remainder, so the parity is 000.",
    topic: "Cyclic codes",
  },
  {
    id: "cyclic-property",
    prompt: "1101001 is a codeword. Which of these is also a codeword?",
    options: [
      { id: "a", text: "1110100" },
      { id: "b", text: "1101000" },
      { id: "c", text: "0101001" },
    ],
    answerId: "a",
    explanation: "1110100 is 1101001 shifted one place to the right with the last bit wrapped round. Any cyclic shift of a codeword is a codeword.",
    topic: "Cyclic property",
  },
];

export default quiz;
