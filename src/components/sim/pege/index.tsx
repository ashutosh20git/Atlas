"use client";
import { ConverterSim } from "./ConverterSim";

export { ChopperSim } from "./ChopperSim";
export { FullConverterSim } from "./FullConverterSim";
export { MosfetSim } from "./MosfetSim";
export { PvSim } from "./PvSim";
export { PwmSim } from "./PwmSim";
export { ScrSim } from "./ScrSim";

export const SemiConverterSim = (p: { subject: string; slug: string }) => <ConverterSim {...p} type="semi" />;
export const AcRegulatorSim = (p: { subject: string; slug: string }) => <ConverterSim {...p} type="ac" />;
