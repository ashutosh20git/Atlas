import type { ComponentType } from "react";
import { HuffmanSim } from "./HuffmanSim";
import { BchRsSim } from "./sim/BchRsSim";
import { ChainSim } from "./sim/ChainSim";
import { CyclicSim } from "./sim/CyclicSim";
import { DmcSim } from "./sim/DmcSim";
import { LbcSim } from "./sim/LbcSim";
import { ViterbiSim } from "./sim/ViterbiSim";

/** Simulator per experiment. */
export const simulators: Record<string, ComponentType<{ subject: string; slug: string }>> = {
  "itct/huffman": HuffmanSim,
  "itct/dmc": DmcSim,
  "itct/linear-block-codes": LbcSim,
  "itct/shift-register-encoder": CyclicSim,
  "itct/viterbi": ViterbiSim,
  "itct/bch-rs": BchRsSim,
  "itct/text-file-chain": ChainSim,
};
