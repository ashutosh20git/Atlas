const quiz = [
  {
    id: "fund-calc",
    prompt: "A bipolar SPWM inverter has Vdc = 24 V and m = 0.8. What is the peak of the fundamental output?",
    options: [
      { id: "a", text: "19.2 V" },
      { id: "b", text: "24 V" },
      { id: "c", text: "30.6 V" },
      { id: "d", text: "13.6 V" },
    ],
    answerId: "a",
    explanation: "In the linear range the fundamental peak is m × Vdc = 0.8 × 24 = 19.2 V. 30.6 V is the square-wave limit (4/π) × 24.",
    topic: "Modulation index",
  },
  {
    id: "mf-meaning",
    prompt: "What does increasing the frequency ratio mf do?",
    options: [
      { id: "a", text: "Raises the output amplitude" },
      { id: "b", text: "Moves the harmonics to higher frequencies" },
      { id: "c", text: "Changes the output frequency" },
    ],
    answerId: "b",
    explanation: "More carrier periods per output cycle put the main harmonics near the carrier frequency, which are easier to filter. The output frequency is set by the reference.",
    topic: "Frequency ratio",
  },
  {
    id: "over-mod",
    prompt: "What happens when m is raised above 1?",
    options: [
      { id: "a", text: "The fundamental keeps growing in proportion to m" },
      { id: "b", text: "Pulses are dropped and the output tends towards a square wave" },
      { id: "c", text: "The output frequency doubles" },
    ],
    answerId: "b",
    explanation: "The reference rises above the carrier near its peaks, so some crossings vanish. The fundamental grows more slowly and is limited to (4/π) Vdc.",
    topic: "Over-modulation",
  },
  {
    id: "shoot-through",
    prompt: "What is shoot-through in a bridge inverter?",
    options: [
      { id: "a", text: "Both switches in one leg conducting at once, shorting the DC supply" },
      { id: "b", text: "The output exceeding the DC supply" },
      { id: "c", text: "The load current reversing" },
    ],
    answerId: "a",
    explanation: "If the upper and lower switches of a leg overlap, the DC supply is shorted. A dead time between turning one off and the other on prevents it.",
    topic: "Protection",
  },
  {
    id: "bipolar-levels",
    prompt: "With bipolar switching, which levels does the output take?",
    options: [
      { id: "a", text: "+Vdc and −Vdc only" },
      { id: "b", text: "+Vdc, 0 and −Vdc" },
      { id: "c", text: "Any value between −Vdc and +Vdc" },
    ],
    answerId: "a",
    explanation: "Bipolar switching always applies a diagonal pair, so the output jumps between +Vdc and −Vdc. Unipolar switching adds the zero level.",
    topic: "Switching scheme",
  },
];
export default quiz;
