import { mohan, nptelPe, rashid, vlab1, vlab2 } from "../refs";

export default {
  subject: "pege",
  slug: "full-converter",
  number: 4,
  title: "Single-phase full converter",
  shortTitle: "Full converter",
  courseCode: "2626PC33",
  modules: [2],
  co: "CO2",
  tools: "Full converter kit (fully controlled bridge), isolation transformer, R and RL loads, CRO",
  review: { status: "draft" },
  formulae: [
    "R load: Vdc = (Vm/π)(1 + cos α), Vrms = Vs √((π − α + ½ sin 2α)/π)",
    "Highly inductive load, continuous current: Vdc = (2Vm/π) cos α",
    "Vdc < 0 for α > 90° with continuous current (inversion)",
    "Vm = √2 Vs",
  ],
  hasSimulation: true,
  references: [rashid("Read single-phase full converters with R and RL loads, and inversion."), mohan("Read line-frequency controlled rectifiers."), nptelPe, vlab1, vlab2],
} as const;
