const quiz = [
  {
    id: "rms-90",
    prompt: "An AC regulator with an R load runs from 24 V RMS. What is the ideal output RMS at α = 90°?",
    options: [
      { id: "a", text: "12.00 V" },
      { id: "b", text: "16.97 V" },
      { id: "c", text: "10.80 V" },
      { id: "d", text: "21.53 V" },
    ],
    answerId: "b",
    explanation: "Vrms = 24 × √((π − π/2 + 0)/π) = 24 × √0.5 = 16.97 V. 21.53 V is the value at 60°; 10.80 V is a converter's average at 90°.",
    topic: "RMS output",
  },
  {
    id: "average-zero",
    prompt: "What is the average value of the AC regulator's output over one cycle?",
    options: [
      { id: "a", text: "Zero" },
      { id: "b", text: "(Vm/π)(1 + cos α)" },
      { id: "c", text: "Equal to the RMS" },
    ],
    answerId: "a",
    explanation: "Both SCRs are fired at the same α, so the positive and negative halves are equal and cancel in the average.",
    topic: "Average output",
  },
  {
    id: "anti-parallel",
    prompt: "Why are the two SCRs connected in anti-parallel?",
    options: [
      { id: "a", text: "So that one controls the positive half-cycle and the other the negative" },
      { id: "b", text: "To double the current rating in one direction" },
      { id: "c", text: "To turn each other off" },
    ],
    answerId: "a",
    explanation: "An SCR only conducts one way. Two in anti-parallel give control of both halves; a TRIAC does the same in one device.",
    topic: "Circuit",
  },
  {
    id: "pf",
    prompt: "With an R load, what is the input power factor of an AC regulator at α = 90° (Vrms = 16.97 V from 24 V)?",
    options: [
      { id: "a", text: "1.00" },
      { id: "b", text: "0.71" },
      { id: "c", text: "0.50" },
    ],
    answerId: "b",
    explanation: "For an R load the power factor is Vrms / Vs = 16.97 / 24 = 0.71. It is below one because the current is not sinusoidal.",
    topic: "Power factor",
  },
  {
    id: "frequency",
    prompt: "What does the AC regulator do to the output frequency?",
    options: [
      { id: "a", text: "Nothing: it stays at the supply frequency" },
      { id: "b", text: "Halves it" },
      { id: "c", text: "Makes it vary with α" },
    ],
    answerId: "a",
    explanation: "Phase control only removes part of each half-cycle; the output still repeats at the supply frequency. Changing frequency needs a cycloconverter or an inverter.",
    topic: "Operation",
  },
];
export default quiz;
