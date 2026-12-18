import { mohan, nptelPe, rashid, singh, vlab2 } from "../refs";

export default {
  subject: "pege",
  slug: "dc-chopper",
  number: 6,
  title: "DC chopper using power MOSFET",
  shortTitle: "DC chopper",
  courseCode: "2626PC33",
  modules: [3],
  co: "CO2",
  tools: "MOSFET chopper kit with PWM controller, DC supply, R load, CRO",
  review: { status: "draft" },
  formulae: ["Duty cycle D = Ton / T", "Vdc = D Vs", "Vrms = √D Vs", "f = 1/T, chopping frequency"],
  hasSimulation: true,
  references: [rashid("Read DC-DC converters: the step-down chopper with R and RL loads."), singh("Read choppers and their control strategies."), mohan("Read the step-down (buck) converter."), nptelPe, vlab2],
} as const;
