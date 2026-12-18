const quiz = [
  {
    id: "vdc-calc",
    prompt: "A step-down chopper has Vs = 24 V and D = 0.25 with an R load. What is Vdc?",
    options: [
      { id: "a", text: "6 V" },
      { id: "b", text: "12 V" },
      { id: "c", text: "18 V" },
    ],
    answerId: "a",
    explanation: "Vdc = D Vs = 0.25 × 24 = 6 V. 12 V is the RMS, √0.25 × 24.",
    topic: "Average output",
  },
  {
    id: "vrms-calc",
    prompt: "For the same chopper (Vs = 24 V, D = 0.25), what is Vrms?",
    options: [
      { id: "a", text: "6 V" },
      { id: "b", text: "12 V" },
      { id: "c", text: "24 V" },
    ],
    answerId: "b",
    explanation: "Vrms = √D Vs = 0.5 × 24 = 12 V.",
    topic: "RMS output",
  },
  {
    id: "duty-def",
    prompt: "The switch is on for 2 ms in a 10 ms period. What is the duty cycle?",
    options: [
      { id: "a", text: "0.2" },
      { id: "b", text: "0.25" },
      { id: "c", text: "5" },
    ],
    answerId: "a",
    explanation: "D = Ton / T = 2 / 10 = 0.2. 0.25 would be Ton / Toff.",
    topic: "Duty cycle",
  },
  {
    id: "freq-effect",
    prompt: "With constant duty cycle, what happens to Vdc if the chopping frequency is doubled?",
    options: [
      { id: "a", text: "It doubles" },
      { id: "b", text: "It halves" },
      { id: "c", text: "It stays the same" },
    ],
    answerId: "c",
    explanation: "Vdc depends only on D and Vs. A higher frequency reduces ripple in an inductive load but does not change the average.",
    topic: "Control",
  },
  {
    id: "type-a",
    prompt: "In which quadrant does a type A chopper operate?",
    options: [
      { id: "a", text: "First quadrant only" },
      { id: "b", text: "First and second" },
      { id: "c", text: "All four" },
    ],
    answerId: "a",
    explanation: "Type A gives positive voltage and positive current only. Types C, D and E add other quadrants; type E covers all four.",
    topic: "Classification",
  },
];
export default quiz;
