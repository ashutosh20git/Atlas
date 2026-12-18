// Every experiment that has a finished page, as "subject/slug". The proxy reads this light list
// to answer unknown URLs with a real 404 before streaming starts (it cannot load the MDX
// content). The content loader checks it against the registered experiments at build time,
// so a missing or extra entry fails the build. Add a line here when you register an experiment.
export const experimentPages = [
  "itct/huffman",
  "itct/dmc",
  "itct/linear-block-codes",
  "itct/shift-register-encoder",
  "itct/viterbi",
  "itct/bch-rs",
  "itct/text-file-chain",
  "itct/ldpc-5g",
  "pege/scr-vi",
  "pege/mosfet-vi",
  "pege/semi-converter",
  "pege/full-converter",
  "pege/pwm-inverter",
  "pege/dc-chopper",
  "pege/ac-regulator",
  "pege/pv-array",
] as const;
