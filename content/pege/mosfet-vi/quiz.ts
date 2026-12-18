const quiz = [
  {
    id: "mosfet-control",
    prompt: "A power MOSFET is controlled by:",
    options: [
      { id: "a", text: "Gate voltage" },
      { id: "b", text: "Gate current" },
      { id: "c", text: "Drain current" },
    ],
    answerId: "a",
    explanation: "The gate is insulated by oxide, so the MOSFET is voltage-controlled. Gate current only flows briefly to charge the gate capacitance.",
    topic: "Control",
  },
  {
    id: "id-calc",
    prompt: "A MOSFET has VT = 3 V and k = 0.5 A/V². What is ID in saturation at VGS = 5 V?",
    options: [
      { id: "a", text: "0.5 A" },
      { id: "b", text: "1 A" },
      { id: "c", text: "2 A" },
      { id: "d", text: "4 A" },
    ],
    answerId: "b",
    explanation: "ID = (k/2)(VGS − VT)² = 0.25 × 2² = 1 A. 2 A forgets the factor of one half.",
    topic: "Square law",
  },
  {
    id: "why-sqrt",
    prompt: "Why is √ID plotted against VGS to find VT?",
    options: [
      { id: "a", text: "It turns the square-law curve into a straight line that meets zero at VT" },
      { id: "b", text: "It removes the effect of temperature" },
      { id: "c", text: "It makes the ohmic region visible" },
    ],
    answerId: "a",
    explanation: "Taking the square root of ID = (k/2)(VGS − VT)² gives a line in VGS, so extending it to the axis gives VT.",
    topic: "Finding VT",
  },
  {
    id: "switch-region",
    prompt: "In which region does a MOSFET operate when it is used as a fully-on switch?",
    options: [
      { id: "a", text: "Cut-off" },
      { id: "b", text: "Ohmic (linear)" },
      { id: "c", text: "Saturation" },
    ],
    answerId: "b",
    explanation: "Fully on, VDS is small and the channel acts like a small resistance RDS(on). The saturation region would give a large drop and large losses.",
    topic: "Regions",
  },
  {
    id: "boundary",
    prompt: "For VGS = 6 V and VT = 3 V, above what VDS is the MOSFET in saturation?",
    options: [
      { id: "a", text: "3 V" },
      { id: "b", text: "6 V" },
      { id: "c", text: "9 V" },
    ],
    answerId: "a",
    explanation: "Saturation starts at VDS = VGS − VT = 6 − 3 = 3 V.",
    topic: "Regions",
  },
];
export default quiz;
