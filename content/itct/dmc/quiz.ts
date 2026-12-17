const quiz = [
  {
    id: "py-from-channel",
    prompt: "P(x) = 0.6, 0.4 and the channel rows are 0.8 0.2 and 0.3 0.7. What is P(y1)?",
    options: [
      { id: "a", text: "0.48" },
      { id: "b", text: "0.60" },
      { id: "c", text: "0.80" },
      { id: "d", text: "0.55" },
    ],
    answerId: "b",
    explanation: "P(y1) = 0.6 × 0.8 + 0.4 × 0.3 = 0.48 + 0.12 = 0.60. 0.48 is only the first term.",
    topic: "Output probabilities",
  },
  {
    id: "zero-mutual-information",
    prompt: "When is the mutual information I(X;Y) zero?",
    options: [
      { id: "a", text: "When the channel has no noise" },
      { id: "b", text: "When both rows of the channel matrix are the same" },
      { id: "c", text: "When the source sends both symbols equally often" },
    ],
    answerId: "b",
    explanation:
      "If every input gives the same output distribution, the output says nothing about which input was sent, so I(X;Y) = 0. A noiseless channel gives the largest I(X;Y), equal to H(X).",
    topic: "Mutual information",
  },
  {
    id: "equivocation-meaning",
    prompt: "What does the equivocation H(X|Y) measure?",
    options: [
      { id: "a", text: "The uncertainty the channel adds to the output" },
      { id: "b", text: "The uncertainty left about the input after the output is seen" },
      { id: "c", text: "The information carried per channel use" },
      { id: "d", text: "The entropy of the source" },
    ],
    answerId: "b",
    explanation:
      "H(X|Y) is what the receiver still does not know about X after seeing Y. The noise added to the output is H(Y|X), and the information carried is I(X;Y).",
    topic: "Conditional entropy",
  },
  {
    id: "bsc-capacity",
    prompt: "A binary symmetric channel has crossover probability 0.5. What is its capacity?",
    options: [
      { id: "a", text: "1 bit per use" },
      { id: "b", text: "0.5 bit per use" },
      { id: "c", text: "0 bits per use" },
    ],
    answerId: "c",
    explanation:
      "C = 1 − H(0.5) = 1 − 1 = 0. With p = 0.5 the output is a coin toss whatever is sent, so nothing gets through.",
    topic: "Channel capacity",
  },
  {
    id: "chain-rule",
    prompt: "Which relation is always true?",
    options: [
      { id: "a", text: "H(X,Y) = H(X) + H(Y)" },
      { id: "b", text: "H(X,Y) = H(X) + H(Y|X)" },
      { id: "c", text: "I(X;Y) = H(X) + H(Y)" },
      { id: "d", text: "H(X|Y) = H(Y|X)" },
    ],
    answerId: "b",
    explanation:
      "The chain rule: the joint uncertainty is the uncertainty of X plus what is left about Y once X is known. H(X,Y) = H(X) + H(Y) only when X and Y are independent.",
    topic: "Chain rule",
  },
];

export default quiz;
