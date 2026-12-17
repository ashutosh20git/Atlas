import { BLANK_MARKER } from "./schema";

export type ProgramSegment = { kind: "text"; text: string } | { kind: "blank"; id: number; answer: string };

export type ParsedProgram = {
  /** The complete runnable program, markers removed. */
  full: string;
  /** Lines for the exercise, with blanked parts split out. */
  lines: ProgramSegment[][];
  answers: string[];
  /** Index of the line `% Main program`; lines before it are helper functions. 0 when absent. */
  mainStart: number;
};

/**
 * Reads program.m. A line ending in `%[blank: text]` has the first occurrence of `text`
 * (before the comment) blanked in the exercise. The full program and the exercise come
 * from the same file, so they cannot drift apart.
 */
export function parseProgram(source: string): ParsedProgram {
  const answers: string[] = [];
  const fullLines: string[] = [];
  const lines: ProgramSegment[][] = [];
  for (const raw of source.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n")) {
    const match = raw.match(BLANK_MARKER);
    const line = match ? raw.slice(0, match.index).replace(/\s+$/, "") : raw;
    fullLines.push(line);
    if (!match) {
      lines.push([{ kind: "text", text: line }]);
      continue;
    }
    const answer = match[1];
    const at = line.indexOf(answer);
    if (at < 0) throw new Error(`Blank "${answer}" not found on line: ${line}`);
    const id = answers.push(answer) - 1;
    lines.push([
      { kind: "text", text: line.slice(0, at) },
      { kind: "blank", id, answer },
      { kind: "text", text: line.slice(at + answer.length) },
    ]);
  }
  const mainStart = Math.max(0, fullLines.findIndex((l) => /^%\s*Main program\b/.test(l)));
  return { full: fullLines.join("\n") + "\n", lines, answers, mainStart };
}

/** Compare a typed answer with the expected text, ignoring spaces. */
export function blankMatches(typed: string, answer: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, "");
  return norm(typed) !== "" && norm(typed) === norm(answer);
}
