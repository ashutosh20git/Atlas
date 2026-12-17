// Subjects, experiment lists and module text for Semester 6, taken from the PICT
// UG TY B.Tech E&TC syllabus, AY 2026-27 (pages 43 to 53). Module text is the syllabus
// wording. A subject is shown only when at least one of its experiments has a page.

export type SubjectSyllabus = {
  slug: "itct" | "pege" | "eta";
  name: string;
  shortName: string;
  menuSubtitle: string;
  kind: "lab" | "tutorial";
  courseCode: string;
  theory: { code: string; name: string; credits: number };
  assessment: string;
  tools?: string;
  modules: { number: 1 | 2 | 3 | 4; title: string; topics: string }[];
  /** Experiments or tutorials in syllabus order. `co` is the lab or tutorial course outcome. */
  experiments: { number: number; slug: string; title: string; shortTitle: string; modules: number[]; co: string }[];
  textbooks: string[];
  courses: { label: string; href: string }[];
};

export const subjects: SubjectSyllabus[] = [
  {
    slug: "itct",
    name: "ITCT Lab",
    shortName: "ITCT",
    menuSubtitle: "Information theory and coding",
    kind: "lab",
    courseCode: "2626PC32",
    theory: { code: "2626PC12", name: "Information Theory and Coding Techniques", credits: 3 },
    assessment: "Practical exam: 50 marks.",
    tools: "Octave or MATLAB",
    modules: [
      {
        number: 1,
        title: "Information theory and source coding",
        topics:
          "Discrete memoryless source, entropy, mutual information, variable length coding, prefix-free code, bounds on optimal code length, Huffman coding, Shannon-Fano coding, LZ77, LZW, channel capacity of discrete memoryless channels, information capacity theorem.",
      },
      {
        number: 2,
        title: "Linear block codes and cyclic codes",
        topics:
          "Syndrome and error detection, standard array and syndrome decoding, encoding and decoding circuits, single parity check, repetition and dual codes, Hamming code, Golay code, interleaved code, Galois field, primitive and minimal polynomials, generator polynomial, systematic cyclic codes, circuit implementation.",
      },
      {
        number: 3,
        title: "BCH and convolutional codes",
        topics:
          "Binary BCH code and its generator polynomial and decoding, RS codes and their decoding, cyclic Hamming and Golay codes, convolutional codes, state, tree and trellis diagrams, sequential and Viterbi decoding.",
      },
      {
        number: 4,
        title: "Applications and case study",
        topics:
          "Channel coding for 5G, LDPC and polar codes, their advantages and drawbacks, quasi-cyclic LDPC, case study on LDPC in mMTC and D2D communication.",
      },
    ],
    experiments: [
      { number: 1, slug: "huffman", title: "Huffman and Shannon-Fano coding", shortTitle: "Huffman and Shannon-Fano", modules: [1], co: "CO1" },
      { number: 2, slug: "dmc", title: "Discrete memoryless channel", shortTitle: "Discrete memoryless channel", modules: [1], co: "CO1" },
      { number: 3, slug: "linear-block-codes", title: "Linear block codes", shortTitle: "Linear block codes", modules: [2], co: "CO2" },
      { number: 4, slug: "shift-register-encoder", title: "Error control encoder with shift registers", shortTitle: "Shift-register encoder", modules: [2], co: "CO2" },
      { number: 5, slug: "viterbi", title: "Convolutional codes: Viterbi decoding", shortTitle: "Viterbi decoding", modules: [3], co: "CO2" },
      { number: 6, slug: "bch-rs", title: "BCH and RS codes", shortTitle: "BCH and RS codes", modules: [3], co: "CO3" },
      { number: 7, slug: "text-file-chain", title: "Source and channel coding of a text file", shortTitle: "Text file transmission", modules: [1, 2, 3], co: "CO3" },
      { number: 8, slug: "ldpc-5g", title: "Case study: LDPC codes in 5G", shortTitle: "LDPC codes in 5G", modules: [4], co: "CO3" },
    ],
    textbooks: [
      'Ranjan Bose, "Information Theory, Coding and Cryptography", McGraw-Hill, 2nd edition',
      'Simon Haykin, "Communication Systems", Wiley, 4th edition',
      'Bernard Sklar, "Digital Communications: Fundamentals and Applications", Pearson, 2nd edition',
      'B. P. Lathi and Zhi Ding, "Modern Digital and Analog Communication Systems", 4th edition',
    ],
    courses: [
      { label: "NPTEL: Coding Theory, Dr. Andrew Thangaraj, IIT Madras", href: "https://nptel.ac.in/courses/117106031" },
      { label: "NPTEL: Information Theory, Coding and Cryptography, Prof. Ranjan Bose, IIT Delhi", href: "https://nptel.ac.in/courses/108102117" },
    ],
  },
  {
    slug: "pege",
    name: "PEGE Lab",
    shortName: "PEGE",
    menuSubtitle: "Power electronics, green energy",
    kind: "lab",
    courseCode: "2626PC33",
    theory: { code: "2626PC13", name: "Power Electronics and Green Energy", credits: 2 },
    assessment: "Practical exam: 25 marks.",
    modules: [
      { number: 1, title: "Study of power devices", topics: "SCR, GTO, power MOSFET and IGBT: construction, V-I and switching characteristics, triggering and driver circuits, series and parallel operation, UJT triggering, snubber and MOV protection." },
      { number: 2, title: "AC-DC and DC-AC converters", topics: "Single-phase semi and full converters for R and RL loads, power factor and PWM improvement, single-phase full-bridge inverter, cross conduction, PWM voltage control, harmonic reduction." },
      { number: 3, title: "DC-DC converters and applications", topics: "Chopper classification, step-down chopper for R and RL loads, step-up chopper, control strategies, chopper types A to E, AC voltage controller, fan regulator, electronic ballast, UPS." },
      { number: 4, title: "Basics of green energy", topics: "Energy resources, global warming and climate change, solar water heating, solar desalination, solar chimney, wind turbines and their components, energy storage." },
    ],
    experiments: [
      { number: 1, slug: "scr-vi", title: "V-I characteristics of SCR (IL, IH, VBO)", shortTitle: "SCR characteristics", modules: [1], co: "CO1" },
      { number: 2, slug: "mosfet-vi", title: "V-I characteristics of MOSFET (VT)", shortTitle: "MOSFET characteristics", modules: [1], co: "CO1" },
      { number: 3, slug: "semi-converter", title: "Single-phase semi-converter", shortTitle: "Semi-converter", modules: [2], co: "CO2" },
      { number: 4, slug: "full-converter", title: "Single-phase full converter", shortTitle: "Full converter", modules: [2], co: "CO2" },
      { number: 5, slug: "pwm-inverter", title: "Single-phase PWM bridge inverter", shortTitle: "PWM inverter", modules: [2], co: "CO2" },
      { number: 6, slug: "dc-chopper", title: "DC chopper using power MOSFET", shortTitle: "DC chopper", modules: [3], co: "CO2" },
      { number: 7, slug: "ac-regulator", title: "Single-phase AC voltage regulator using SCRs", shortTitle: "AC voltage regulator", modules: [3], co: "CO2" },
      { number: 8, slug: "pv-array", title: "Case study: modelling a PV array", shortTitle: "PV array model", modules: [4], co: "CO3" },
    ],
    textbooks: [
      'M. H. Rashid, "Power Electronics: Circuits, Devices and Applications", PHI, 4th edition',
      'M. D. Singh and K. B. Khanchandani, "Power Electronics", TMH, 2nd edition',
      'B. H. Khan, "Non-conventional Energy Resources", Tata McGraw Hill, 3rd edition',
    ],
    courses: [
      { label: "NPTEL: Fundamentals of Power Electronics, Prof. L. Umanand, IISc Bangalore", href: "https://onlinecourses.nptel.ac.in/noc23_ee03/preview" },
      { label: "Amrita virtual lab (power electronics)", href: "https://vlab.amrita.edu/?sub=77&brch=297" },
      { label: "Amrita virtual lab (power electronics, second branch)", href: "https://vlab.amrita.edu/?sub=77&brch=298" },
    ],
  },
  {
    slug: "eta",
    name: "ETA Tutorial",
    shortName: "ETA",
    menuSubtitle: "Electromagnetic theory",
    kind: "tutorial",
    courseCode: "2626PC51",
    theory: { code: "2626PC11", name: "Electromagnetic Theory and Applications", credits: 2 },
    assessment: "Oral: 25 marks. Term work: 25 marks.",
    modules: [
      { number: 1, title: "Electrostatics", topics: "Coulomb's law, Gauss's law, divergence theorem, E, D and V, potential gradient, fields of point, line and surface charges, Maxwell's equations for electrostatics." },
      { number: 2, title: "Magnetostatics", topics: "Biot-Savart law, Ampere's circuital law, Stokes' theorem, H and B, fields of straight conductors, circular loop and current sheet, Maxwell's equations for magnetostatics." },
      { number: 3, title: "Boundary conditions and time-varying fields", topics: "Dielectric materials and polarisation, dielectric boundary conditions, magnetic materials and magnetisation, magnetic boundary conditions, time-varying fields and Maxwell's equations." },
      { number: 4, title: "Uniform plane waves and applications", topics: "Wave propagation in free space and dielectrics, Poynting vector, reflection at normal incidence, standing wave ratio, applications in medicine, communication, defence, transport and EVs." },
    ],
    // Tagged by module, not only by the syllabus CO (tutorials 4, 5, 7, 8 differ).
    experiments: [
      { number: 1, slug: "electric-field", title: "Electric field of charge distributions", shortTitle: "Electric field", modules: [1], co: "CO1" },
      { number: 2, slug: "flux-density-potential", title: "Flux density and potential", shortTitle: "Flux density and potential", modules: [1], co: "CO1" },
      { number: 3, slug: "magnetic-field", title: "Magnetic field of current sources", shortTitle: "Magnetic field", modules: [2], co: "CO2" },
      { number: 4, slug: "dielectric-boundaries", title: "Dielectric boundaries", shortTitle: "Dielectric boundaries", modules: [3], co: "CO2" },
      { number: 5, slug: "magnetic-boundaries", title: "Magnetic boundaries", shortTitle: "Magnetic boundaries", modules: [3], co: "CO2" },
      { number: 6, slug: "maxwell-equations", title: "Maxwell's equations", shortTitle: "Maxwell's equations", modules: [3], co: "CO3" },
      { number: 7, slug: "poynting-theorem", title: "Poynting theorem", shortTitle: "Poynting theorem", modules: [4], co: "CO3" },
      { number: 8, slug: "plane-wave-reflection", title: "Incident, reflected and transmitted waves", shortTitle: "Wave reflection", modules: [4], co: "CO3" },
      { number: 9, slug: "application-report", title: "Application report and presentation", shortTitle: "Application report", modules: [4], co: "CO4" },
    ],
    textbooks: [
      'William H. Hayt and John A. Buck, "Engineering Electromagnetics", Tata McGraw Hill, 8th edition',
      'M. N. O. Sadiku and S. V. Kulkarni, "Principles of Electromagnetics", Oxford University Press, 6th edition',
    ],
    courses: [{ label: "NPTEL: Electromagnetic Theory, Dr. Pradeep Kumar K", href: "https://nptel.ac.in/courses/108/104/108104087/" }],
  },
];
