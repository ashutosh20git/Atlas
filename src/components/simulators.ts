import type { ComponentType } from "react";
import { HuffmanSim } from "./HuffmanSim";

/** Simulator per experiment. Each is a client component bundled only into its own page. */
export const simulators: Record<string, ComponentType<{ subject: string; slug: string }>> = {
  "itct/huffman": HuffmanSim,
};
