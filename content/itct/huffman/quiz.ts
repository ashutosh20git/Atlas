const quiz = [
  {
    id: "entropy-value",
    prompt: "A source sends three symbols with probabilities 0.5, 0.25 and 0.25. What is its entropy?",
    options: [
      { id: "a", text: "1.0 bit per symbol" },
      { id: "b", text: "1.5 bits per symbol" },
      { id: "c", text: "1.58 bits per symbol" },
      { id: "d", text: "2.0 bits per symbol" },
    ],
    answerId: "b",
    explanation:
      "H = 0.5 × 1 + 0.25 × 2 + 0.25 × 2 = 1.5 bits. 1.58 is log2 3, which is the entropy only when all three symbols are equally likely.",
    topic: "Entropy",
  },
  {
    id: "prefix-free",
    prompt: "Which set of code words is prefix-free?",
    options: [
      { id: "a", text: "0, 01, 11" },
      { id: "b", text: "1, 10, 100" },
      { id: "c", text: "0, 10, 11" },
    ],
    answerId: "c",
    explanation:
      "In 0, 10, 11 no code word is the start of another, so a receiver can split the bits without separators. In the other two sets, 0 starts 01 and 1 starts 10.",
    topic: "Prefix-free codes",
  },
  {
    id: "full-efficiency",
    prompt: "For which counts does a Huffman code reach exactly 100% efficiency?",
    options: [
      { id: "a", text: "6, 4, 3, 2, 1" },
      { id: "b", text: "8, 4, 2, 1, 1" },
      { id: "c", text: "1, 1, 1, 1, 1" },
      { id: "d", text: "15, 7, 6, 6, 5" },
    ],
    answerId: "b",
    explanation:
      "8, 4, 2, 1, 1 out of 16 gives probabilities 1/2, 1/4, 1/8, 1/16, 1/16. Each is a power of one half, so each code length can equal −log2 p exactly and L = H.",
    topic: "Efficiency",
  },
  {
    id: "shannon-fano-optimal",
    prompt: "For counts 15, 7, 6, 6, 5, how does Shannon-Fano compare with Huffman?",
    options: [
      { id: "a", text: "Both give the same average length" },
      { id: "b", text: "Shannon-Fano gives a longer average length" },
      { id: "c", text: "Shannon-Fano gives a shorter average length" },
    ],
    answerId: "b",
    explanation:
      "Shannon-Fano gives L = 2.2821 bits and Huffman gives 2.2308 bits. Splitting from the top can put a likely symbol deeper than it needs to be. Huffman is never worse.",
    topic: "Comparing methods",
  },
  {
    id: "different-trees",
    prompt: "Two students make different Huffman codes for the same source because they broke ties differently. What must still be the same?",
    options: [
      { id: "a", text: "The code word for each symbol" },
      { id: "b", text: "The length of each code word" },
      { id: "c", text: "The average code length L" },
      { id: "d", text: "The shape of the tree" },
    ],
    answerId: "c",
    explanation:
      "Every Huffman code for a source is optimal, so all of them have the same L. The code words, and even the set of lengths, can differ. For 0.4, 0.2, 0.2, 0.1, 0.1 both 1, 2, 3, 4, 4 and 2, 2, 2, 3, 3 give L = 2.2.",
    topic: "Huffman ties",
  },
];

export default quiz;
