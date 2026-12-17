// Expt 4: (7,4) cyclic encoder, g(x) = x³ + x + 1, message sent highest power first.
// Registers s0 s1 s2. Feedback f = message bit XOR s2; then s0 ← f, s1 ← s0 XOR f, s2 ← s1.

export type ClockStep = { input: number; feedback: number; state: [number, number, number] };

export function clock(state: readonly [number, number, number], input: number): ClockStep {
  const [s0, s1, s2] = state;
  const feedback = input ^ s2;
  return { input, feedback, state: [feedback, s0 ^ feedback, s1] };
}

export function cyclicEncodeSteps(msg: readonly number[]) {
  let state: [number, number, number] = [0, 0, 0];
  const steps: ClockStep[] = [];
  for (const b of msg) {
    const s = clock(state, b);
    steps.push(s);
    state = s.state;
  }
  // Parity is read out as s2 s1 s0.
  const parity = [state[2], state[1], state[0]];
  return { steps, parity, codeword: [...msg, ...parity] };
}
