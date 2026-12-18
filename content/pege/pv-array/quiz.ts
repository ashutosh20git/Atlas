const quiz = [
  {
    id: "irradiance-effect",
    prompt: "If the irradiance halves, what happens to the short-circuit current?",
    options: [
      { id: "a", text: "It roughly halves" },
      { id: "b", text: "It stays the same" },
      { id: "c", text: "It doubles" },
    ],
    answerId: "a",
    explanation: "The photocurrent is proportional to the light falling on the cell, so Isc follows the irradiance. Voc only falls a little.",
    topic: "Irradiance",
  },
  {
    id: "temp-effect",
    prompt: "What mainly happens when a panel gets hotter?",
    options: [
      { id: "a", text: "Voc falls" },
      { id: "b", text: "Isc falls sharply" },
      { id: "c", text: "Nothing changes" },
    ],
    answerId: "a",
    explanation: "The diode's saturation current rises steeply with temperature, so Voc falls. Isc rises slightly, but the power still drops.",
    topic: "Temperature",
  },
  {
    id: "ff-calc",
    prompt: "A module has Voc = 21.6 V, Isc = 5 A and Pmax = 80 W. What is its fill factor?",
    options: [
      { id: "a", text: "0.74" },
      { id: "b", text: "0.80" },
      { id: "c", text: "1.35" },
    ],
    answerId: "a",
    explanation: "FF = Pmax / (Voc × Isc) = 80 / 108 = 0.74.",
    topic: "Fill factor",
  },
  {
    id: "mpp-where",
    prompt: "Where on the I-V curve is the maximum power point?",
    options: [
      { id: "a", text: "At the open-circuit voltage" },
      { id: "b", text: "At the short-circuit current" },
      { id: "c", text: "Near the knee, between the two" },
    ],
    answerId: "c",
    explanation: "Power is V × I, which is zero at both ends. It peaks near the knee, typically at about 75 to 85 percent of Voc.",
    topic: "Maximum power point",
  },
  {
    id: "series-parallel",
    prompt: "Why are modules connected in series in an array?",
    options: [
      { id: "a", text: "To raise the voltage" },
      { id: "b", text: "To raise the current" },
      { id: "c", text: "To raise the fill factor" },
    ],
    answerId: "a",
    explanation: "Series connection adds voltages at the same current. Parallel strings add currents.",
    topic: "Arrays",
  },
];
export default quiz;
