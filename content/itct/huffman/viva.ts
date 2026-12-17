const theory = { label: "Manual: theory", href: "/labs/itct/huffman?tab=manual#theory" };
const sim = { label: "Manual: simulation", href: "/labs/itct/huffman?tab=manual#simulation" };

const viva = [
  // basic
  {
    id: "what-is-entropy",
    level: "basic",
    prompt: "What is the entropy of a source?",
    expectedPoints: [
      "The average information per symbol, H = −Σ p log2 p",
      "Measured in bits per symbol when log base 2 is used",
      "The lowest average length any lossless code can reach",
    ],
    commonMistakes: ["Calling it the number of symbols", "Leaving out the minus sign or the log base"],
    followUps: ["When is the entropy of a source largest?", "What is the entropy of a source that always sends the same symbol?"],
    readNext: theory,
  },
  {
    id: "what-is-prefix-free",
    level: "basic",
    prompt: "What is a prefix-free code, and why do we need it?",
    expectedPoints: [
      "No code word is the beginning of another code word",
      "The receiver can split the bit stream into symbols without separators",
      "Each symbol sits at a leaf of the code tree",
    ],
    commonMistakes: ["Saying the code words must all be the same length", "Confusing prefix-free with error correcting"],
    followUps: ["Give an example of a code that is not prefix-free.", "Is every prefix-free code also uniquely decodable?"],
    readNext: theory,
  },
  {
    id: "efficiency-redundancy",
    level: "basic",
    prompt: "Define code efficiency and redundancy.",
    expectedPoints: ["Efficiency is H divided by L", "Redundancy is 1 minus the efficiency", "Efficiency cannot be more than 100% because L is never below H"],
    commonMistakes: ["Writing L / H instead of H / L", "Giving an efficiency above 100%"],
    followUps: ["What does a redundancy of 0 tell you?", "Which is better, a code with 96% efficiency or 98%? Why?"],
    readNext: theory,
  },
  {
    id: "self-information",
    level: "basic",
    prompt: "What is self-information, and why does a rare symbol carry more of it?",
    expectedPoints: ["Self-information is −log2 p of a symbol", "A rare symbol is more surprising, so it tells the receiver more", "A symbol with p = 1 carries no information"],
    commonMistakes: ["Saying a common symbol carries more information", "Forgetting the minus sign, giving a negative value"],
    followUps: ["What is the self-information of a symbol with p = 1/8?", "How is self-information related to entropy?"],
    readNext: theory,
  },
  // working
  {
    id: "huffman-steps",
    level: "working",
    prompt: "Explain the steps of Huffman coding.",
    expectedPoints: [
      "Repeatedly join the two least probable nodes into one node with their summed probability",
      "Stop when one node is left: this is the root",
      "Label the two branches of every join 0 and 1",
      "Read each code word from the root down to the symbol",
    ],
    commonMistakes: ["Joining the two most probable nodes", "Forgetting to put the new node back into the list"],
    followUps: ["What do you do when two nodes have the same probability?", "How many joins are needed for five symbols?"],
    readNext: sim,
  },
  {
    id: "shannon-fano-steps",
    level: "working",
    prompt: "Explain the steps of Shannon-Fano coding.",
    expectedPoints: [
      "Sort the symbols from most to least probable",
      "Split the list where the two parts have the closest total probability",
      "Give one part 0 and the other 1, then repeat inside each part until each part has one symbol",
    ],
    commonMistakes: ["Not sorting first", "Splitting the list in half by number of symbols instead of by probability"],
    followUps: ["What do you do if two split points are equally good?", "Is Shannon-Fano built from the root or from the leaves?"],
    readNext: sim,
  },
  {
    id: "why-huffman-better",
    level: "working",
    prompt: "Why is Huffman coding optimal while Shannon-Fano may not be?",
    expectedPoints: [
      "Huffman always puts the two least likely symbols deepest, which is never worse than any other choice",
      "Shannon-Fano decides from the top, and an early split can push a likely symbol too deep",
      "So Huffman's average length is never longer, and sometimes shorter",
    ],
    commonMistakes: ["Saying Shannon-Fano is always worse", "Saying Huffman reaches the entropy every time"],
    followUps: ["Give counts where both methods give the same average length.", "Give counts where Shannon-Fano is worse."],
    readNext: sim,
  },
  {
    id: "when-100-percent",
    level: "working",
    prompt: "When does a code reach exactly 100% efficiency?",
    expectedPoints: [
      "When every probability is a power of one half, such as 1/2, 1/4, 1/8",
      "Then each code length can equal −log2 p exactly",
      "Code lengths must be whole numbers, so other probabilities leave a gap between L and H",
    ],
    commonMistakes: ["Saying it happens when all probabilities are equal", "Saying it needs a large number of symbols"],
    followUps: ["Is 100% reached for five equally likely symbols? Why not?", "Can Shannon-Fano also reach 100% for those probabilities?"],
    readNext: sim,
  },
  {
    id: "different-codes",
    level: "working",
    prompt: "Two students get different Huffman code words for the same source. Who is right?",
    expectedPoints: [
      "Both can be right, because ties can be broken either way and 0 and 1 can be swapped",
      "Both codes have the same average length",
      "Check by computing L for each, not by comparing code words",
    ],
    commonMistakes: ["Saying only one Huffman code exists", "Saying the code with fewer 1s is better"],
    followUps: ["Can the set of code lengths also differ? Give an example.", "What rule does the ATLAS simulation use for ties?"],
    readNext: sim,
  },
  // application
  {
    id: "where-used",
    level: "application",
    prompt: "Where is Huffman coding used in practice?",
    expectedPoints: [
      "In file compression such as ZIP and gzip, as part of DEFLATE",
      "In image and audio formats such as JPEG and MP3, after the main transform step",
      "Wherever symbol probabilities are known or can be measured first",
    ],
    commonMistakes: ["Saying it is used for error correction", "Saying it compresses any file to a fixed size"],
    followUps: ["Why does the decoder need the code table or the probabilities?", "Why does Huffman not compress random data?"],
    readNext: theory,
  },
  {
    id: "bit-error",
    level: "application",
    prompt: "What happens if one bit of a Huffman-coded stream is flipped during transmission?",
    expectedPoints: [
      "The decoder can read a wrong symbol and lose track of where code words start",
      "Several following symbols can then be decoded wrongly",
      "This is why source coding is followed by channel coding",
    ],
    commonMistakes: ["Saying only one symbol is affected", "Saying Huffman coding detects the error"],
    followUps: ["Which experiment in this lab shows this effect?", "Would a fixed-length code suffer the same way?"],
    readNext: theory,
  },
  {
    id: "beyond-symbol-coding",
    level: "application",
    prompt: "For a source with very uneven probabilities, how can you get an average length closer to the entropy than plain Huffman?",
    expectedPoints: [
      "Code blocks of two or more symbols together instead of single symbols",
      "The gap between L and H per symbol then shrinks",
      "The cost is a much larger code table",
    ],
    commonMistakes: ["Saying you should use Shannon-Fano instead", "Saying the entropy can be beaten"],
    followUps: ["What is the smallest possible average length for a symbol with p = 0.9?", "Why does a larger code table matter in practice?"],
    readNext: theory,
  },
];

export default viva;
