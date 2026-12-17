import { bose, haykin, nptel, octave } from "../refs";

export default {
  subject: "itct",
  slug: "dmc",
  number: 2,
  title: "Discrete memoryless channel",
  shortTitle: "Discrete memoryless channel",
  courseCode: "2626PC32",
  modules: [1],
  co: "CO1",
  tools: "Octave or MATLAB",
  review: { status: "draft" },
  formulae: [
    "P(y_j) = Σ_i P(x_i) P(y_j | x_i)",
    "H(X,Y) = −Σ Σ P(x,y) log2 P(x,y)",
    "H(Y|X) = H(X,Y) − H(X)",
    "H(X|Y) = H(X,Y) − H(Y)",
    "I(X;Y) = H(X) − H(X|Y) = H(Y) − H(Y|X)",
  ],
  hasSimulation: true,
  references: [
    bose("Read the sections on channel models, conditional entropy and mutual information."),
    haykin("Read discrete memoryless channels and mutual information."),
    nptel,
    octave("For diag, sum and fprintf used in the program."),
  ],
} as const;
