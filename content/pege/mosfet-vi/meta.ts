import { mohan, nptelPe, rashid, vlab1 } from "../refs";

export default {
  subject: "pege",
  slug: "mosfet-vi",
  number: 2,
  title: "V-I characteristics of MOSFET (VT)",
  shortTitle: "MOSFET characteristics",
  courseCode: "2626PC33",
  modules: [1],
  co: "CO1",
  tools: "Power MOSFET characteristics kit, DC supplies, meters",
  review: { status: "draft" },
  formulae: [
    "Cut-off: ID = 0 for VGS < VT",
    "Ohmic: ID = k [(VGS − VT) VDS − VDS²/2] for VDS < VGS − VT",
    "Saturation: ID = (k/2)(VGS − VT)² for VDS ≥ VGS − VT",
    "√ID = √(k/2) (VGS − VT), a straight line meeting zero at VT",
  ],
  hasSimulation: true,
  references: [rashid("Read the power MOSFET section: structure, transfer and output characteristics."), mohan("Read the chapter on power MOSFETs."), nptelPe, vlab1],
} as const;
