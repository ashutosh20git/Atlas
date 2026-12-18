const quiz = [
  {
    id: "rl-vdc",
    prompt: "A full converter feeds a highly inductive load with continuous current from 24 V RMS. What is Vdc at α = 60°?",
    options: [
      { id: "a", text: "10.80 V" },
      { id: "b", text: "16.21 V" },
      { id: "c", text: "21.61 V" },
      { id: "d", text: "−10.80 V" },
    ],
    answerId: "a",
    explanation: "Vdc = (2Vm/π) cos α = (2 × 33.94/π) × 0.5 = 10.80 V. 16.21 V is the R-load value at 60°.",
    topic: "Inductive load",
  },
  {
    id: "negative-vdc",
    prompt: "When can a full converter's average output voltage be negative?",
    options: [
      { id: "a", text: "With an R load and α above 90°" },
      { id: "b", text: "With continuous inductive load current and α above 90°" },
      { id: "c", text: "Never" },
    ],
    answerId: "b",
    explanation: "The inductor keeps the SCRs conducting into the negative half-cycle. With α above 90° more negative than positive area reaches the load.",
    topic: "Inversion",
  },
  {
    id: "r-load-same",
    prompt: "With an R load at α = 90° from 24 V RMS, what is the full converter's ideal Vdc?",
    options: [
      { id: "a", text: "0 V" },
      { id: "b", text: "10.80 V" },
      { id: "c", text: "16.97 V" },
    ],
    answerId: "b",
    explanation: "With an R load the full converter gives (Vm/π)(1 + cos α) = 10.80 V at 90°, the same as the semi-converter. 0 V would be the continuous inductive value at 90°. 16.97 V is the RMS.",
    topic: "R load",
  },
  {
    id: "which-fire",
    prompt: "Which SCRs are fired together in a single-phase full converter?",
    options: [
      { id: "a", text: "One SCR at a time" },
      { id: "b", text: "The two SCRs on opposite arms of the bridge" },
      { id: "c", text: "All four at once" },
    ],
    answerId: "b",
    explanation: "A diagonal pair conducts in each half-cycle, so both must be fired at the same time to complete the path through the load.",
    topic: "Operation",
  },
  {
    id: "inversion-use",
    prompt: "What does inversion in a full converter make possible?",
    options: [
      { id: "a", text: "Returning energy from a DC source, such as a motor, to the AC supply" },
      { id: "b", text: "Doubling the output voltage" },
      { id: "c", text: "Running without a gate circuit" },
    ],
    answerId: "a",
    explanation: "With α above 90° and current still flowing, Vdc × Idc is negative: power flows from the DC side to the AC side. This is used for regenerative braking.",
    topic: "Inversion",
  },
];
export default quiz;
