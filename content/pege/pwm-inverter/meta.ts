import { mohan, nptelPe, rashid, vlab2 } from "../refs";

export default {
  subject: "pege",
  slug: "pwm-inverter",
  number: 5,
  title: "Single-phase PWM bridge inverter",
  shortTitle: "PWM inverter",
  courseCode: "2626PC33",
  modules: [2],
  co: "CO2",
  tools: "Single-phase bridge inverter kit with PWM controller, DC supply, R load, CRO",
  review: { status: "draft" },
  formulae: [
    "Modulation index m = Vref,peak / Vcarrier,peak",
    "Frequency ratio mf = fcarrier / fref",
    "Bipolar SPWM, linear range (m ≤ 1): V1,peak = m Vdc",
    "Square-wave limit: V1,peak = (4/π) Vdc",
  ],
  hasSimulation: true,
  references: [rashid("Read single-phase PWM inverters and sinusoidal PWM."), mohan("Read switch-mode DC-AC inverters: PWM with bipolar and unipolar switching."), nptelPe, vlab2],
} as const;
