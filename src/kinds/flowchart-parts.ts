/**
 * The computation of flowcharts: a program is a list of steps run from the
 * top, each a box that changes the number, a diamond that asks of it, a
 * loop or an end. A number is a whole number from 0 up; a run stops at an
 * end, at the bottom of its steps, or when it cannot go on.
 */

/** A box: an operation on the number, as "+ 3", "- 2", "× 4", "÷ 2", "square", "reverse" or "digit sum". */
export type Box = string;
/** A diamond's question: "even", "odd", "> 50" (or <, =, ≥, ≤, ≠), "multiple of 3" or "ends in 5". */
export type Test = string;
export type IfStep = { if: Test; yes: Step[]; no?: Step[] };
export type WhileStep = { while: Test; do: Step[] };
export type UntilStep = { until: Test; do: Step[] };
export type RepeatStep = { repeat: number; do: Step[] };
export type EndStep = { end: string };
export type Step = Box | IfStep | WhileStep | UntilStep | RepeatStep | EndStep;

/** The most steps a run takes — boxes, diamonds and passes round a repeat — before it is given up. */
export const mostSteps = 1000;
/** The largest number a run may reach. */
export const largest = 1_000_000;

export const signs = ["+", "-", "×", "÷"] as const;
type Sign = (typeof signs)[number];
export const words = ["square", "reverse", "digit sum"] as const;
type Word = (typeof words)[number];
export type Op = { sign: Sign; by: number } | { word: Word };

export const compares = [">", "<", "=", "≥", "≤", "≠"] as const;
type Compare = (typeof compares)[number];
export type Check =
  | { is: "even" | "odd" }
  | { is: Compare; than: number }
  | { is: "multiple"; of: number }
  | { is: "ends"; in: number };

/** opOf reads a box's operation, or undefined when the text is none. */
export function opOf(box: unknown): Op | undefined {
  if (typeof box !== "string") return undefined;
  if ((words as readonly string[]).includes(box)) return { word: box as Word };
  const m = /^([+\-×÷]) (\d{1,4})$/.exec(box);
  return m ? { sign: m[1] as Sign, by: Number(m[2]) } : undefined;
}

/** checkOf reads a diamond's question, or undefined when the text is none. */
export function checkOf(test: unknown): Check | undefined {
  if (typeof test !== "string") return undefined;
  if (test === "even" || test === "odd") return { is: test };
  const compare = /^([><=≥≤≠]) (\d{1,7})$/.exec(test);
  if (compare) return { is: compare[1] as Compare, than: Number(compare[2]) };
  const multiple = /^multiple of (\d{1,3})$/.exec(test);
  if (multiple) return { is: "multiple", of: Number(multiple[1]) };
  const ends = /^ends in (\d)$/.exec(test);
  return ends ? { is: "ends", in: Number(ends[1]) } : undefined;
}

/** reverse is a number's digits in the other order: 120 gives 21. */
export function reverse(n: number): number {
  return Number([...String(n)].reverse().join(""));
}

/** digitSum adds a number's digits. */
export function digitSum(n: number): number {
  return [...String(n)].reduce((s, d) => s + Number(d), 0);
}

/** A run that cannot go on, and why, said of the number it stopped at. */
export class Halt {
  readonly why: "whole" | "below" | "above" | "long";
  readonly said: string;
  constructor(why: Halt["why"], said: string) {
    this.why = why;
    this.said = said;
  }
}

/** The sign of a box as it is drawn and said, a true minus for "-". */
export function signOf(sign: Sign): string {
  return sign === "-" ? "−" : sign;
}

/** apply works one box on a number; a Halt says why it cannot. */
export function apply(op: Op, n: number): number {
  let out: number;
  if ("word" in op)
    out = op.word === "square" ? n * n : op.word === "reverse" ? reverse(n) : digitSum(n);
  else if (op.sign === "+") out = n + op.by;
  else if (op.sign === "-") out = n - op.by;
  else if (op.sign === "×") out = n * op.by;
  else out = n / op.by;
  // Reversing and adding the digits stay in range; of the words, squaring alone may pass it.
  const said = "word" in op ? `${n} squared` : `${n} ${signOf(op.sign)} ${op.by}`;
  if (!Number.isInteger(out)) throw new Halt("whole", `${said} is no whole number`);
  if (out < 0) throw new Halt("below", `${said} falls below 0`);
  if (out > largest) throw new Halt("above", `${said} passes ${largest}`);
  return out;
}

/** holds answers a diamond's question about a number. */
export function holds(check: Check, n: number): boolean {
  switch (check.is) {
    case "even":
      return n % 2 === 0;
    case "odd":
      return n % 2 === 1;
    case "multiple":
      return n % check.of === 0;
    case "ends":
      return n % 10 === check.in;
    case ">":
      return n > check.than;
    case "<":
      return n < check.than;
    case "=":
      return n === check.than;
    case "≥":
      return n >= check.than;
    case "≤":
      return n <= check.than;
    default:
      return n !== check.than;
  }
}

/**
 * Run is what a run gives: the number that comes out at the bottom, or the
 * label of the end it stops at; how many times it went through a loop's
 * steps, each time counted; how many boxes it passed, each pass counted;
 * and, when it could not go on, why.
 */
export type Run = {
  output?: number;
  end?: string;
  loops: number;
  boxes: number;
  halt?: Halt;
};

/** run works a program on an input, at most mostSteps steps. */
export function run(steps: readonly Step[], input: number): Run {
  let n = input;
  let loops = 0;
  let boxes = 0;
  let count = 0;
  const tick = () => {
    count++;
    if (count > mostSteps) throw new Halt("long", `the run takes more than ${mostSteps} steps`);
  };
  // Each list of steps gives the label of the end it stops at, or undefined when it runs on.
  const list = (all: readonly Step[]): string | undefined => {
    for (const s of all) {
      const end = one(s);
      if (end !== undefined) return end;
    }
    return undefined;
  };
  const pass = (body: readonly Step[]) => {
    loops++;
    return list(body);
  };
  const one = (s: Step): string | undefined => {
    if (typeof s === "string") {
      tick();
      boxes++;
      n = apply(opOf(s)!, n);
      return undefined;
    }
    if ("end" in s) return s.end;
    if ("if" in s) {
      tick();
      return holds(checkOf(s.if)!, n) ? list(s.yes) : list(s.no ?? []);
    }
    if ("while" in s) {
      for (;;) {
        tick();
        if (!holds(checkOf(s.while)!, n)) return undefined;
        const end = pass(s.do);
        if (end !== undefined) return end;
      }
    }
    if ("until" in s) {
      for (;;) {
        const end = pass(s.do);
        if (end !== undefined) return end;
        tick();
        if (holds(checkOf(s.until)!, n)) return undefined;
      }
    }
    for (let k = 0; k < s.repeat; k++) {
      tick();
      const end = pass(s.do);
      if (end !== undefined) return end;
    }
    return undefined;
  };
  try {
    const end = list(steps);
    return end === undefined ? { output: n, loops, boxes } : { end, loops, boxes };
  } catch (error) {
    if (error instanceof Halt) return { loops, boxes, halt: error };
    throw error;
  }
}

/** goesOn says whether a list of steps has a way through to its bottom, not stopping at an end. */
export function goesOn(steps: readonly Step[]): boolean {
  return steps.every((s) => {
    if (typeof s === "string") return true;
    if ("end" in s) return false;
    if ("if" in s) return goesOn(s.yes) || goesOn(s.no ?? []);
    // A loop's steps come round, and a way out of it runs on.
    return true;
  });
}

/** endsOf lists the labels of a program's ends, in order, each once. */
export function endsOf(steps: readonly Step[]): string[] {
  const out: string[] = [];
  const walk = (all: readonly Step[]) => {
    for (const s of all) {
      if (typeof s === "string") continue;
      if ("end" in s) {
        if (!out.includes(s.end)) out.push(s.end);
      } else if ("if" in s) {
        walk(s.yes);
        walk(s.no ?? []);
      } else walk(s.do);
    }
  };
  walk(steps);
  return out;
}

/** hasLoop says whether a program has a loop. */
export function hasLoop(steps: readonly Step[]): boolean {
  return steps.some((s) => {
    if (typeof s === "string" || "end" in s) return false;
    if ("if" in s) return hasLoop(s.yes) || hasLoop(s.no ?? []);
    return true;
  });
}
