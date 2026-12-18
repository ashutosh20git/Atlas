const quiz = [
  {
    id: "vbo-and-gate",
    prompt: "What happens to the forward break-over voltage of an SCR when the gate current is increased?",
    options: [
      { id: "a", text: "It falls" },
      { id: "b", text: "It rises" },
      { id: "c", text: "It does not change" },
    ],
    answerId: "a",
    explanation: "Gate current helps start the regenerative action, so less anode voltage is needed. With enough gate current the SCR turns on almost like a diode.",
    topic: "Break-over voltage",
  },
  {
    id: "il-vs-ih",
    prompt: "Which is usually true for an SCR?",
    options: [
      { id: "a", text: "IL is larger than IH" },
      { id: "b", text: "IH is larger than IL" },
      { id: "c", text: "IL and IH are always equal" },
    ],
    answerId: "a",
    explanation: "Latching needs enough current to establish conduction when the gate is removed; holding only needs enough to keep an SCR that is already fully on. So IL > IH, often by two or three times.",
    topic: "Latching and holding current",
  },
  {
    id: "turn-off",
    prompt: "An SCR is conducting with the gate removed. How can it be turned off?",
    options: [
      { id: "a", text: "Apply a negative gate pulse" },
      { id: "b", text: "Reduce the anode current below the holding current" },
      { id: "c", text: "Remove the gate connection" },
      { id: "d", text: "Increase the anode voltage" },
    ],
    answerId: "b",
    explanation: "Once latched, the gate has no control. Bringing the anode current below IH (or reversing the anode voltage) turns it off. A negative gate pulse turns off a GTO, not an ordinary SCR.",
    topic: "Turn-off",
  },
  {
    id: "on-state-drop",
    prompt: "About how much voltage is across a conducting SCR?",
    options: [
      { id: "a", text: "About 1 to 2 V" },
      { id: "b", text: "About equal to VBO" },
      { id: "c", text: "Exactly 0 V" },
    ],
    answerId: "a",
    explanation: "When on, the SCR behaves like a forward-biased junction with a small resistance, so the drop is about one to two volts whatever the supply.",
    topic: "On-state",
  },
  {
    id: "layers",
    prompt: "How many semiconductor layers and junctions does an SCR have?",
    options: [
      { id: "a", text: "Three layers, two junctions" },
      { id: "b", text: "Four layers, three junctions" },
      { id: "c", text: "Four layers, four junctions" },
    ],
    answerId: "b",
    explanation: "P-N-P-N: four layers with three junctions. In forward blocking, the middle junction is the one that is reverse biased.",
    topic: "Structure",
  },
];
export default quiz;
