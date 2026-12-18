import { nptelPe, rashid, singh, vlab1, vlab2 } from "../refs";

export default {
  subject: "pege",
  slug: "semi-converter",
  number: 3,
  title: "Single-phase semi-converter",
  shortTitle: "Semi-converter",
  courseCode: "2626PC33",
  modules: [2],
  co: "CO2",
  tools: "Semi-converter kit (half-controlled bridge), isolation transformer, R and RL loads, CRO",
  review: { status: "draft" },
  formulae: [
    "Vm = √2 Vs",
    "Vdc = (Vm/π)(1 + cos α)",
    "Vrms = Vs √((π − α + ½ sin 2α)/π)",
    "Same Vdc for R and highly inductive loads (freewheeling)",
  ],
  hasSimulation: true,
  references: [rashid("Read single-phase semi-converters with R and RL loads."), singh("Read the half-controlled bridge and its waveforms."), nptelPe, vlab1, vlab2],
} as const;
