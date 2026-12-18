import { nptelPe, rashid, singh, vlab2 } from "../refs";

export default {
  subject: "pege",
  slug: "ac-regulator",
  number: 7,
  title: "Single-phase AC voltage regulator using SCRs",
  shortTitle: "AC voltage regulator",
  courseCode: "2626PC33",
  modules: [3],
  co: "CO2",
  tools: "AC voltage controller kit (two SCRs in anti-parallel), isolation transformer, R load, CRO",
  review: { status: "draft" },
  formulae: [
    "Vrms = Vs √((π − α + ½ sin 2α)/π)",
    "Average output = 0 (equal positive and negative halves)",
    "Output power P = Vrms² / R",
    "Input power factor = Vrms / Vs (R load)",
  ],
  hasSimulation: true,
  references: [rashid("Read AC voltage controllers with phase control and R load."), singh("Read the single-phase AC voltage controller."), nptelPe, vlab2],
} as const;
