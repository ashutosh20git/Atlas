// Practice-lab bench setups, one per PEGE experiment. Every reading comes from the simulator
// maths already tested in this folder; nothing here is a datasheet value.
// TEAM MUST CONFIRM: connection orders and probing for each real kit (see bench.ts).
import type { BenchControl, BenchItem, BenchLink, BenchSetup, Memory, Values } from "./bench";
import { chopper, chopperWave } from "./chopper";
import { converterWave, rmsR, round2, semiVdcR } from "./converters";
import { mosfetId } from "./mosfet";
import { pvCurrent, PV_DEFAULTS } from "./pv";
import { spwm } from "./pwm";
import { SCR_DEFAULTS, scrState } from "./scr";

export const VS = 24; // RMS AC supply, V (same as the simulators)
const VDC = 24; // DC supply, V

const alpha: BenchControl = { id: "alpha", label: "Firing angle α (degrees)", short: "α", min: 0, max: 180, step: 15, initial: 90, show: (v) => `${v}°` };
const col = (key: string, label: string, csv: string, digits: number) => ({ key, label, csv, digits });

/** Converter-style bench: supply, power kit, R load, CRO across the load, firing or driver circuit. */
function converterBench(o: {
  key: string;
  supply: BenchItem;
  kit: BenchItem;
  driver: BenchItem;
  links: [string, string, string, string];
  controls: BenchControl[];
  columns: BenchSetup["columns"];
  reading: BenchSetup["reading"];
  scope: NonNullable<BenchSetup["scope"]>;
  note: string;
}): BenchSetup {
  const load: BenchItem = { id: "load", kind: "load", label: "R load", sub: "Resistor", at: [1.8, -0.8] };
  const cro: BenchItem = { id: "cro", kind: "cro", label: "CRO", sub: "Across the load", at: [3.2, 0.9] };
  const links: BenchLink[] = [
    { id: "supply-bridge", label: o.links[0], from: o.supply.id, to: o.kit.id },
    { id: "bridge-load", label: o.links[1], from: o.kit.id, to: "load" },
    { id: "cro-load", label: o.links[2], from: "cro", to: "load" },
    { id: "gate-trigger", label: o.links[3], from: o.driver.id, to: o.kit.id },
  ];
  return {
    key: o.key,
    supplyName: "supply",
    supplies: [o.supply.id],
    items: [o.supply, o.kit, load, cro, o.driver],
    links,
    controls: o.controls,
    columns: o.columns,
    reading: o.reading,
    scope: o.scope,
    note: o.note,
    csvName: `${o.key.split("/")[1]}-readings.csv`,
  };
}

const acSupply: BenchItem = { id: "supply", kind: "ac-supply", label: "Isolated supply", sub: "24 V AC", at: [-3.3, -0.8] };
const firing: BenchItem = { id: "gate", kind: "control", label: "Gate trigger", sub: "Firing circuit", at: [-0.6, 1.3] };
const alphaCols = [col("alpha", "α (degrees)", "alpha_deg", 0), col("vdc", "Vdc (V)", "vdc_V", 2), col("vrms", "Vrms (V)", "vrms_V", 2)];
const alphaReading = (v: Values) => ({ alpha: v.alpha, vdc: round2(semiVdcR(VS, v.alpha)), vrms: round2(rmsR(VS, v.alpha)) });

const fullConverter = converterBench({
  key: "pege/full-converter",
  supply: acSupply,
  kit: { id: "bridge", kind: "kit", label: "SCR bridge kit", sub: "Full converter", at: [-0.6, -0.8], devices: 4 },
  driver: firing,
  links: ["Isolated supply to the SCR bridge (AC input)", "SCR bridge output to the R load", "CRO probe across the R load, ground to the load's negative end", "Gate trigger circuit to the SCR gates"],
  controls: [alpha],
  columns: alphaCols,
  reading: alphaReading,
  scope: { probe: "cro-load", trace: (v, n) => converterWave({ type: "full", load: "R", vs: VS, alphaDeg: v.alpha, n }).v, min: 0, max: 40, caption: (v) => `the load voltage for α = ${v.alpha}°` },
  note: "Readings are ideal values for an R load and a 24 V RMS supply. Real kit readings will be lower.",
});

const semiConverter = converterBench({
  key: "pege/semi-converter",
  supply: acSupply,
  kit: { id: "bridge", kind: "kit", label: "Semi-converter kit", sub: "2 SCRs, 2 diodes", at: [-0.6, -0.8], devices: 4 },
  driver: firing,
  links: ["Isolated supply to the semi-converter (AC input)", "Semi-converter output to the R load", "CRO probe across the R load, ground to the load's negative end", "Gate trigger circuit to the two SCR gates"],
  controls: [alpha],
  columns: alphaCols,
  reading: alphaReading,
  scope: { probe: "cro-load", trace: (v, n) => converterWave({ type: "semi", load: "R", vs: VS, alphaDeg: v.alpha, n }).v, min: 0, max: 40, caption: (v) => `the load voltage for α = ${v.alpha}°` },
  note: "Readings are ideal values for an R load and a 24 V RMS supply. With an R load the semi-converter gives the same output as the full converter. Real kit readings will be lower.",
});

const acRegulator = converterBench({
  key: "pege/ac-regulator",
  supply: acSupply,
  kit: { id: "bridge", kind: "kit", label: "AC regulator kit", sub: "Antiparallel SCRs", at: [-0.6, -0.8], devices: 2 },
  driver: firing,
  links: ["Isolated supply to the AC regulator input", "AC regulator output to the R load", "CRO probe across the R load, ground to the load's neutral end", "Gate trigger circuit to both SCR gates"],
  controls: [alpha],
  columns: [col("alpha", "α (degrees)", "alpha_deg", 0), col("vrms", "Vrms (V)", "vrms_V", 2)],
  reading: (v) => ({ alpha: v.alpha, vrms: round2(rmsR(VS, v.alpha)) }),
  scope: { probe: "cro-load", trace: (v, n) => converterWave({ type: "ac", load: "R", vs: VS, alphaDeg: v.alpha, n }).v, min: -40, max: 40, caption: (v) => `the load voltage for α = ${v.alpha}°` },
  note: "Readings are ideal values for an R load and a 24 V RMS supply. The output alternates, so a DC meter reads about zero. Real kit readings will be lower.",
});

const dcSupply = (id: string, label: string, sub: string, at: [number, number]): BenchItem => ({ id, kind: "dc-supply", label, sub, at });

const dcChopper = converterBench({
  key: "pege/dc-chopper",
  supply: dcSupply("supply", "DC supply", "24 V DC", [-3.3, -0.8]),
  kit: { id: "bridge", kind: "kit", label: "Chopper kit", sub: "MOSFET and diode", at: [-0.6, -0.8], devices: 2 },
  driver: { id: "gate", kind: "control", label: "Gate driver", sub: "PWM, duty D", at: [-0.6, 1.3] },
  links: ["DC supply to the chopper input", "Chopper output to the R load", "CRO probe across the R load, ground to the load's negative end", "Gate driver to the MOSFET gate and source"],
  controls: [{ id: "duty", label: "Duty cycle D", short: "D", min: 0, max: 1, step: 0.05, initial: 0.5, show: (v) => v.toFixed(2) }],
  columns: [col("duty", "D", "duty", 2), col("vdc", "Vdc (V)", "vdc_V", 2), col("vrms", "Vrms (V)", "vrms_V", 2)],
  reading: (v) => {
    const r = chopper(VDC, v.duty);
    return { duty: v.duty, vdc: round2(r.vdc), vrms: round2(r.vrms) };
  },
  scope: { probe: "cro-load", trace: (v, n) => chopperWave(VDC, v.duty, 3, Math.ceil(n / 3)).v, min: -4, max: 30, caption: (v) => `the load voltage for D = ${v.duty.toFixed(2)}` },
  note: "Readings are ideal values for a 24 V DC supply and an R load. Real kit readings will be lower.",
});

const pwmInverter = converterBench({
  key: "pege/pwm-inverter",
  supply: dcSupply("supply", "DC link supply", "24 V DC", [-3.3, -0.8]),
  kit: { id: "bridge", kind: "kit", label: "Inverter bridge", sub: "4 switches", at: [-0.6, -0.8], devices: 4 },
  driver: { id: "gate", kind: "control", label: "PWM controller", sub: "Sine-triangle", at: [-0.6, 1.3] },
  links: ["DC link supply to the inverter bridge", "Inverter output to the R load", "CRO probe across the R load", "PWM controller to the four gate drivers"],
  controls: [
    { id: "m", label: "Modulation index m", short: "m", min: 0.1, max: 1.2, step: 0.1, initial: 0.8, show: (v) => v.toFixed(1) },
    { id: "mf", label: "Frequency ratio mf", short: "mf", min: 3, max: 21, step: 2, initial: 9, show: (v) => String(v) },
  ],
  columns: [col("m", "m", "m", 1), col("mf", "mf", "mf", 0), col("v1", "Fundamental peak V1 (V)", "v1_peak_V", 2), col("v1rms", "Fundamental RMS (V)", "v1_rms_V", 2)],
  reading: (v) => {
    const f = spwm({ vdc: VDC, m: v.m, mf: v.mf, n: 20000 }).fundamental;
    return { m: v.m, mf: v.mf, v1: round2(f), v1rms: round2(f / Math.SQRT2) };
  },
  scope: { probe: "cro-load", trace: (v, n) => spwm({ vdc: VDC, m: v.m, mf: v.mf, n }).out, min: -30, max: 30, caption: (v) => `the output for m = ${v.m.toFixed(1)}` },
  note: "Sinusoidal PWM with bipolar switching, 24 V DC link, ideal switches, no dead time.",
});

// Expt 1: anode supply through a 100 Ω series resistor. The SCR model is illustrative (scr.ts).
const RS = 100;
function scrPoint(v: Values, on: boolean) {
  const p = SCR_DEFAULTS;
  if (on) {
    const ia = Math.max(0, (v.vaa - p.vOn + p.ih * p.rOn) / (RS + p.rOn));
    return { ia, vak: v.vaa - ia * RS };
  }
  const ia = v.vaa / (RS + p.rOff);
  return { ia, vak: v.vaa - ia * RS };
}
const scrVi: BenchSetup = {
  key: "pege/scr-vi",
  supplyName: "supply",
  supplies: ["supply", "gatesupply"],
  items: [
    dcSupply("supply", "Anode supply", "0 to 50 V DC", [-3.4, -0.8]),
    { id: "ammeter", kind: "meter", label: "Ammeter", sub: "IA", at: [-1.2, -0.9] },
    { id: "kit", kind: "kit", label: "SCR kit", sub: "With 100 Ω resistor", at: [1.0, -0.8], devices: 1 },
    { id: "voltmeter", kind: "meter", label: "Voltmeter", sub: "VAK", at: [3.2, -0.5] },
    dcSupply("gatesupply", "Gate supply", "IG", [-1.6, 1.3]),
  ],
  links: [
    { id: "supply-ammeter", label: "Anode supply positive to the ammeter positive", from: "supply", to: "ammeter" },
    { id: "ammeter-kit", label: "Ammeter negative to the anode, through the 100 Ω resistor", from: "ammeter", to: "kit" },
    { id: "voltmeter-kit", label: "Voltmeter across the anode and cathode", from: "voltmeter", to: "kit" },
    { id: "gate-kit", label: "Gate supply to the gate and cathode, set to zero first", from: "gatesupply", to: "kit" },
  ],
  controls: [
    { id: "ig", label: "Gate current IG (mA)", short: "IG", min: 0, max: 20, step: 1, initial: 0, show: (v) => `${v} mA` },
    { id: "vaa", label: "Anode supply VAA (V)", short: "VAA", min: 0, max: 50, step: 1, initial: 0, show: (v) => `${v} V` },
  ],
  columns: [col("ig", "IG (mA)", "ig_mA", 0), col("vak", "VAK (V)", "vak_V", 2), col("ia", "IA (mA)", "ia_mA", 2)],
  settle: (v, mem, powered) => {
    if (!powered) return { on: false };
    const onCurrent = scrPoint(v, true).ia;
    return { on: scrState({ on: Boolean(mem.on) }, { vak: v.vaa, ia: onCurrent, ig: v.ig }).on };
  },
  reading: (v, mem) => {
    const p = scrPoint(v, Boolean(mem.on));
    return { ig: v.ig, vak: round2(p.vak), ia: round2(p.ia * 1000) };
  },
  meters: (v, mem) => {
    const p = scrPoint(v, Boolean(mem.on));
    return { ammeter: `${(p.ia * 1000).toFixed(1)} mA`, voltmeter: `${p.vak.toFixed(2)} V` };
  },
  note: `Illustrative SCR model, not a datasheet: VBO 40 V with no gate current, IGT 20 mA, IH ${SCR_DEFAULTS.ih * 1000} mA, IL ${SCR_DEFAULTS.il * 1000} mA, 100 Ω series resistor. Raise VAA until the SCR fires; lower it to find where it turns off.`,
  csvName: "scr-vi-readings.csv",
};

const mosfetVi: BenchSetup = {
  key: "pege/mosfet-vi",
  supplyName: "supply",
  supplies: ["supply", "gatesupply"],
  items: [
    dcSupply("supply", "Drain supply", "VDD", [-3.4, -0.8]),
    { id: "ammeter", kind: "meter", label: "Ammeter", sub: "ID", at: [-1.2, -0.9] },
    { id: "kit", kind: "kit", label: "MOSFET kit", sub: "n-channel", at: [1.0, -0.8], devices: 1 },
    { id: "voltmeter", kind: "meter", label: "Voltmeter", sub: "VDS", at: [3.2, -0.5] },
    dcSupply("gatesupply", "Gate supply", "VGS", [-1.6, 1.3]),
  ],
  links: [
    { id: "supply-ammeter", label: "Drain supply positive to the ammeter positive", from: "supply", to: "ammeter" },
    { id: "ammeter-kit", label: "Ammeter negative to the drain", from: "ammeter", to: "kit" },
    { id: "voltmeter-kit", label: "Voltmeter across the drain and source", from: "voltmeter", to: "kit" },
    { id: "gate-kit", label: "Gate supply to the gate and source, set to zero first", from: "gatesupply", to: "kit" },
  ],
  controls: [
    { id: "vgs", label: "Gate-source voltage VGS (V)", short: "VGS", min: 0, max: 8, step: 0.5, initial: 0, show: (v) => `${v} V` },
    { id: "vds", label: "Drain-source voltage VDS (V)", short: "VDS", min: 0, max: 15, step: 0.5, initial: 10, show: (v) => `${v} V` },
  ],
  columns: [col("vgs", "VGS (V)", "vgs_V", 1), col("vds", "VDS (V)", "vds_V", 1), col("id", "ID (mA)", "id_mA", 2)],
  reading: (v) => ({ vgs: v.vgs, vds: v.vds, id: round2(mosfetId(v.vgs, v.vds) * 1000) }),
  meters: (v) => ({ ammeter: `${(mosfetId(v.vgs, v.vds) * 1000).toFixed(1)} mA`, voltmeter: `${v.vds.toFixed(2)} V` }),
  note: "Illustrative square-law model, not a datasheet: VT 3 V, k 0.5 A/V². Keep VDS high for the transfer curve, then step VDS for the output curves.",
  csvName: "mosfet-vi-readings.csv",
};

// Expt 8: the module drives a rheostat; the operating point is where the module's I-V curve meets V = I R.
function pvPoint(v: Values) {
  let lo = 0;
  let hi = (PV_DEFAULTS.vocRef + PV_DEFAULTS.kv * (v.t - 25)) * 1.2;
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2;
    if (pvCurrent(mid, v.g, v.t) - mid / v.r > 0) lo = mid;
    else hi = mid;
  }
  const volts = (lo + hi) / 2;
  return { v: volts, i: volts / v.r };
}
const pvArray: BenchSetup = {
  key: "pege/pv-array",
  supplyName: "lamp",
  supplies: ["lamp"],
  items: [
    { id: "lamp", kind: "lamp", label: "Halogen lamp", sub: "Light source", at: [-3.7, 0.0] },
    { id: "dimmer", kind: "control", label: "Lamp dimmer", sub: "Sets irradiance G", at: [-3.2, 1.5] },
    { id: "panel", kind: "panel", label: "PV module", sub: "36 cells", at: [-1.2, -0.5] },
    { id: "ammeter", kind: "meter", label: "Ammeter", sub: "I", at: [1.3, -0.9] },
    { id: "rheostat", kind: "control", label: "Rheostat", sub: "Load R", at: [3.3, -0.6] },
    { id: "voltmeter", kind: "meter", label: "Voltmeter", sub: "V", at: [1.3, 1.2] },
  ],
  links: [
    { id: "lamp-dimmer", label: "Lamp to the dimmer", from: "lamp", to: "dimmer" },
    { id: "panel-ammeter", label: "Module positive to the ammeter positive", from: "panel", to: "ammeter" },
    { id: "ammeter-rheostat", label: "Ammeter negative to the rheostat", from: "ammeter", to: "rheostat" },
    { id: "rheostat-panel", label: "Rheostat back to the module's negative terminal", from: "rheostat", to: "panel" },
    { id: "voltmeter-panel", label: "Voltmeter across the module terminals", from: "voltmeter", to: "panel" },
  ],
  controls: [
    { id: "g", label: "Irradiance G (W/m²)", short: "G", min: 200, max: 1000, step: 100, initial: 1000, show: (v) => `${v} W/m²` },
    { id: "t", label: "Cell temperature (°C)", short: "T", min: 0, max: 75, step: 5, initial: 25, show: (v) => `${v} °C` },
    { id: "r", label: "Rheostat R (Ω)", short: "R", min: 0.5, max: 40, step: 0.5, initial: 10, show: (v) => `${v} Ω` },
  ],
  columns: [col("g", "G (W/m²)", "g_W_m2", 0), col("t", "T (°C)", "t_C", 0), col("r", "R (Ω)", "r_ohm", 1), col("v", "V (V)", "v_V", 2), col("i", "I (A)", "i_A", 2), col("p", "P (W)", "p_W", 2)],
  reading: (v) => {
    const pt = pvPoint(v);
    const volts = round2(pt.v);
    const amps = round2(pt.i);
    return { g: v.g, t: v.t, r: v.r, v: volts, i: amps, p: round2(volts * amps) };
  },
  meters: (v) => {
    const pt = pvPoint(v);
    return { voltmeter: `${pt.v.toFixed(2)} V`, ammeter: `${pt.i.toFixed(2)} A` };
  },
  note: "Single-diode model with assumed parameters for a 36-cell module (listed in the simulator), not a datasheet. P = V × I from the rounded meter readings. Step R to trace the I-V and P-V curves and find the maximum power point.",
  csvName: "pv-array-readings.csv",
};

export const BENCHES: Record<string, BenchSetup> = Object.fromEntries(
  [scrVi, mosfetVi, semiConverter, fullConverter, pwmInverter, dcChopper, acRegulator, pvArray].map((b) => [b.key, b]),
);

export function benchFor(subject: string, slug: string): BenchSetup | null {
  return BENCHES[`${subject}/${slug}`] ?? null;
}

export type { Memory };
