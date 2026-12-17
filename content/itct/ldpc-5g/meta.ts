import { bose, linCostello, nptel } from "../refs";

export default {
  subject: "itct",
  slug: "ldpc-5g",
  number: 8,
  title: "Case study: LDPC codes in 5G",
  shortTitle: "LDPC codes in 5G",
  courseCode: "2626PC32",
  modules: [4],
  co: "CO3",
  tools: "Reading and report (no program)",
  review: { status: "draft" },
  formulae: [
    "Every codeword satisfies H cᵀ = 0 (mod 2)",
    "Code rate R = k / n",
    "Low density: each row and column of H has only a few 1s",
    "Quasi-cyclic: H is built from shifted Z × Z identity blocks",
  ],
  hasSimulation: false,
  references: [
    {
      kind: "official",
      label: "3GPP TS 38.212, NR; Multiplexing and channel coding",
      detail: "The specification that defines channel coding in 5G NR. Use the latest release for any figure you quote.",
      href: "https://portal.3gpp.org/desktopmodules/Specifications/SpecificationDetails.aspx?specificationId=3214",
    },
    linCostello("Read the chapter on low-density parity-check codes."),
    bose("Read the sections on LDPC codes and iterative decoding."),
    nptel,
  ],
} as const;
