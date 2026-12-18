import { khan, nptelPe } from "../refs";

export default {
  subject: "pege",
  slug: "pv-array",
  number: 8,
  title: "Case study: modelling a PV array",
  shortTitle: "PV array model",
  courseCode: "2626PC33",
  modules: [4],
  co: "CO3",
  tools: "Simulation and report; solar panel, rheostat and meters if available",
  review: { status: "draft" },
  formulae: [
    "I = Iph − I0 [exp((V + I Rs)/(n Ns VT)) − 1] − (V + I Rs)/Rsh",
    "VT = kT/q (thermal voltage)",
    "Iph is roughly proportional to irradiance G",
    "Fill factor FF = Pmax / (Voc × Isc)",
  ],
  hasSimulation: true,
  references: [khan("Read the chapter on solar photovoltaic systems: cell model, I-V characteristics and maximum power point."), nptelPe],
} as const;
