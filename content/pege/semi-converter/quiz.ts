const quiz = [
  {
    id: "vdc-60",
    prompt: "A semi-converter with an R load runs from 24 V RMS. What is the ideal Vdc at α = 60°?",
    options: [
      { id: "a", text: "10.80 V" },
      { id: "b", text: "16.21 V" },
      { id: "c", text: "21.61 V" },
      { id: "d", text: "20.16 V" },
    ],
    answerId: "b",
    explanation: "Vdc = (Vm/π)(1 + cos 60°) with Vm = √2 × 24 = 33.94 V: (33.94/π) × 1.5 = 16.21 V. 21.61 V is the value at α = 0.",
    topic: "Average output",
  },
  {
    id: "half-vdc",
    prompt: "At what firing angle is the semi-converter's Vdc half of its value at α = 0?",
    options: [
      { id: "a", text: "45°" },
      { id: "b", text: "60°" },
      { id: "c", text: "90°" },
      { id: "d", text: "120°" },
    ],
    answerId: "c",
    explanation: "Vdc is proportional to (1 + cos α). At 0 it is 2; at 90° it is 1, which is half.",
    topic: "Average output",
  },
  {
    id: "same-as-full",
    prompt: "With a pure R load, how does the semi-converter's output compare with the full converter's?",
    options: [
      { id: "a", text: "It is the same waveform" },
      { id: "b", text: "It is half the full converter's output" },
      { id: "c", text: "It is twice the full converter's output" },
    ],
    answerId: "a",
    explanation: "With an R load the current stops when the voltage reaches zero, so neither circuit can make the output negative. The difference only appears with an inductive load.",
    topic: "Comparison",
  },
  {
    id: "freewheel",
    prompt: "Why does the semi-converter's output never go negative with an inductive load?",
    options: [
      { id: "a", text: "The load current freewheels through a diode and SCR, shorting the load" },
      { id: "b", text: "The SCRs are fired twice each half-cycle" },
      { id: "c", text: "The inductor stops all current at the zero crossing" },
    ],
    answerId: "a",
    explanation: "When the supply reverses, the current keeps flowing through the diode and SCR on one side of the bridge, which holds the load voltage at about zero.",
    topic: "Inductive load",
  },
  {
    id: "quadrant",
    prompt: "In how many quadrants can a single-phase semi-converter operate?",
    options: [
      { id: "a", text: "One" },
      { id: "b", text: "Two" },
      { id: "c", text: "Four" },
    ],
    answerId: "a",
    explanation: "Both its output voltage and current stay positive, so it can only rectify and cannot return power to the supply.",
    topic: "Operation",
  },
];
export default quiz;
