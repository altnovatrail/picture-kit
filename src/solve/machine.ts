import {
  everyOp,
  fits,
  inputsFor,
  largestShown,
  type MachineChain,
  type MachineScene,
  type Op,
  opOf,
  opsFor,
  outOf,
  runChain,
  written,
} from "../kinds/machine.ts";
import { int, isObj, type Obj, only, type Problems } from "../read.ts";
import { listOf } from "../words.ts";
import {
  checkPresses,
  type PressesGivens,
  type PressesQuestion,
  solvePresses,
} from "./machine-presses.ts";
import {
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  say,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, refOf, sceneless } from "./question.ts";

/** A chain of a scene of machines, by its index in chains or by its label. */
export type ChainRef = number | string;

/**
 * The questions about number machines. A question about one chain names it
 * by chain — its index or its label — when the scene has two. A run goes
 * through the boxes in turn; the numbers stay whole, from 0 to 999 999, and
 * a box that would leave them stops the run.
 *
 * - `value`: the number in the tile with "?" — going in, between two boxes
 *   or coming out —, from the numbers the chain shows, a number.
 * - `output`: what comes out when givens.input goes in, or the number the
 *   tile in shows, after the machine runs times times in a row (1 when not
 *   given, at most 10), each time the number that came out going in again.
 * - `input`: the number that goes in when givens.output, or the number the
 *   tile out shows, comes out, every number the chain shows kept: tried from
 *   0 to 99 999; more than one has no single answer.
 * - `could-go-in`: which of the numbers the task offers goes in, keeping
 *   every number the chain shows; it answers among the options.
 * - `op`: the operation in the box with "?", as a box writes it: "+3",
 *   "-3", "×3", "÷3", "halve", "double", "reverse", "digit sum", "square".
 *   When the task offers texts, among them; else among adding and taking
 *   away 1 to 100, multiplying and dividing by 2 to 12 and the words.
 * - `op` with `both: true`: one machine used two times. The scene has two
 *   chains, each with a label, the same boxes in the same order and "?" in
 *   the same box, the number in and the number out shown in both. It answers
 *   the one text among those the task offers, one at least, that in the box
 *   makes both chains agree with every number they show, whatever number it
 *   writes; two that do, as "×2" and "double", are not told apart.
 * - `output` with `both: true`: what comes out of that same machine when
 *   givens.input, 0 to 99 999, goes in. Every operation a box can write —
 *   adding and taking away 1 to 10 000, multiplying and dividing by 2 to 100
 *   and the words — that fits both chains is run on it, and all must give
 *   the same number; one that cannot run on it leaves the answer open.
 *   `both` takes no chain and no times.
 * - `same`: the number that, going into both machines, gives the same
 *   number out of each, tried from 0 to 99 999.
 *
 * The solver answers the question of PressesQuestion too, of a machine with
 * buttons, which reads no scene.
 */
export type MachineQuestion =
  | { ask: "value" | "input" | "could-go-in"; chain?: ChainRef }
  | { ask: "op"; chain?: ChainRef; both?: undefined }
  | { ask: "output"; chain?: ChainRef; times?: number; both?: undefined }
  | { ask: "op" | "output"; both: true }
  | { ask: "same" };

/** What the statement adds: the number that goes in, for output, or comes out, for input. */
export type MachineGivens = { input?: number; output?: number };

const members = {
  value: ["chain"],
  output: ["chain", "times", "both"],
  input: ["chain"],
  "could-go-in": ["chain"],
  op: ["chain", "both"],
  same: [],
  "fewest-presses": [],
} as const;
/** The questions that read a scene. */
type Ask = Exclude<keyof typeof members, "fewest-presses">;

const takes: Record<Ask, readonly string[]> = {
  value: [],
  output: ["input"],
  input: ["output"],
  "could-go-in": [],
  op: [],
  same: [],
};

const mostTimes = 10;

const opsOf = (chain: MachineChain): Op[] => chain.ops.map((o) => opOf(o)!);
const lastOf = (chain: MachineChain) => chain.values.length - 1;

/** chainAt finds the chain a question names: the only one, or by its index or label. */
function chainAt(s: MachineScene, ref: unknown, problems: Problems): number | undefined {
  if (ref === undefined) {
    if (s.chains.length === 1) return 0;
    problems.push("question.chain: the scene has two machines; name one by its label");
    return undefined;
  }
  return refOf(
    ref,
    s.chains.map((c) => c.label),
    "chains",
    "question.chain",
    problems,
  );
}

/** readsOf names every member of a chain: each operation and each tile that shows something. */
function readsOf(chain: MachineChain, c: number): string[] {
  return [
    ...chain.ops.map((_, j) => `chains[${c}].ops[${j}]`),
    ...chain.values.flatMap((v, j) => (v === null ? [] : [`chains[${c}].values[${j}]`])),
  ];
}

/** checkBoth checks what op and output need to read two chains as one machine used two times. */
function checkBoth(
  q: Obj,
  ask: "op" | "output",
  g: Obj,
  scene: MachineScene,
  offered: Offered,
  problems: Problems,
): void {
  if (q.both !== true) problems.push("question.both: must be true, or left out");
  for (const name of ["chain", "times"])
    if (q[name] !== undefined)
      problems.push(`question.${name}: both reads the two chains, one run each; leave it out`);
  const [a, b] = scene.chains;
  if (!a || !b) problems.push("chains: both reads one machine used two times; draw two chains");
  else if (a.ops.join() !== b.ops.join())
    problems.push("chains[1].ops: both reads one machine used two times; draw the same boxes");
  else if (!a.ops.includes("?")) problems.push("chains[0].ops: no box shows a question mark");
  // The scene's own check asks a label of each of two chains, and a number in before a box with "?".
  scene.chains.forEach((c, i) => {
    if (typeof c.values[lastOf(c)] !== "number")
      problems.push(`chains[${i}].values[${lastOf(c)}]: both reads the number out; show it`);
  });
  if (ask === "output") int(g.input, "givens.input", problems, 0, largestShown);
  else if (!offered.options.some((o) => "text" in o))
    problems.push("options: op of both answers among the texts the task offers; offer some");
}

function check(
  question: unknown,
  givens: unknown,
  scene: MachineScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "fewest-presses") {
    checkPresses(givens, scene, problems);
    return problems;
  }
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (!scene) {
    sceneless(ask, "a scene of machine, a number machine", problems);
    return problems;
  }
  if ((ask === "op" || ask === "output") && q.both !== undefined) {
    checkBoth(q, ask, g, scene, offered, problems);
    return problems;
  }
  if (ask === "same") {
    if (scene.chains.length !== 2)
      problems.push("chains: same asks for a number that goes into two machines; draw two");
    else
      scene.chains.forEach((c, i) => {
        if (c.values[0] === "?" || c.values[0] === null) return;
        problems.push(
          `chains[${i}].values[0]: the number that goes into both is asked; show it as "?" or leave the tile empty`,
        );
      });
    return problems;
  }
  const at = chainAt(scene, q.chain, problems);
  if (at === undefined) return problems;
  const chain = scene.chains[at]!;
  const path = `chains[${at}]`;
  const asks = chain.values.flatMap((v, j) => (v === "?" ? [j] : []));
  const boxAsked = chain.ops.includes("?");
  if (ask !== "op" && boxAsked)
    problems.push(`${path}.ops: a box shows a question mark, and ${ask} does not ask for it`);
  switch (ask) {
    case "value":
      if (asks.length === 0) problems.push(`${path}.values: no tile shows a question mark`);
      else if (asks[0] !== 0 && typeof chain.values[0] !== "number")
        problems.push(
          `${path}.values[0]: the number that goes in is needed to find the tile with "?"; show it`,
        );
      break;
    case "output":
      if (asks.some((j) => j !== lastOf(chain)))
        problems.push(
          `${path}.values: only the tile out may show a question mark when output is asked`,
        );
      if (g.input !== undefined) {
        int(g.input, "givens.input", problems, 0, largestShown);
        if (chain.values[0] !== null)
          problems.push(`givens.input: the picture shows what goes in; leave the tile empty`);
      } else if (typeof chain.values[0] !== "number")
        problems.push("givens.input: the picture shows no number going in; give it");
      if (q.times !== undefined) int(q.times, "question.times", problems, 1, mostTimes);
      break;
    case "input":
    case "could-go-in":
      if (asks.some((j) => j !== 0))
        problems.push(
          `${path}.values: only the tile in may show a question mark when ${ask} is asked`,
        );
      if (chain.values[0] !== "?")
        problems.push(`${path}.values[0]: ${ask} asks what goes in; show "?" in the tile in`);
      if (ask === "input" && g.output !== undefined) {
        int(g.output, "givens.output", problems, 0, largestShown);
        if (chain.values[lastOf(chain)] !== null)
          problems.push("givens.output: the picture shows what comes out; leave the tile empty");
      } else if (!chain.values.some((v) => typeof v === "number"))
        problems.push(`${path}.values: the chain shows no number to work back from`);
      if (ask === "could-go-in" && !offered.options.some((o) => "number" in o))
        problems.push("options: could-go-in answers among the numbers the task offers; offer some");
      break;
    case "op":
      if (!boxAsked) problems.push(`${path}.ops: no box shows a question mark`);
      if (asks.length > 0)
        problems.push(`${path}.values: a tile shows a question mark, and op does not ask for it`);
      break;
  }
  return problems;
}

/** answerOf proves the one value of a list, or names the candidates it cannot tell apart. */
function answerOf(found: readonly Value[], reads: string[], what: string): Proof {
  if (found.length === 1) return solved(found[0]!, reads);
  if (found.length === 0) return unsolved(`no ${what} fits`, reads);
  return unsolved(
    `${found.length > 6 ? "many numbers" : listOf(found.map((v) => say(v)))} ${found.length === 2 ? "both" : "all"} fit as ${what}`,
    reads,
    [...found],
  );
}

function solveOp(chain: MachineChain, reads: string[], offered: Offered): Proof {
  const fitting = opsFor(chain).map((op) => written(op));
  const texts = offered.options.flatMap((o) => ("text" in o ? [o.text] : []));
  if (texts.length > 0) {
    const found = texts.filter((t) => {
      const op = opOf(t);
      return op !== undefined && fitting.includes(written(op));
    });
    return answerOf(
      [...new Set(found)].map((text) => ({ text })),
      reads,
      "the operation among those offered",
    );
  }
  return answerOf(
    fitting.map((text) => ({ text })),
    reads,
    "the operation",
  );
}

/** solveBoth finds the operation that fits both chains, or what it makes of the number n. */
function solveBoth(scene: MachineScene, n: number | undefined, offered: Offered): Proof {
  const reads = facts(scene);
  const opsWith = (chain: MachineChain, op: Op) => chain.ops.map((o) => opOf(o) ?? op);
  const fitsBoth = (op: Op) =>
    scene.chains.every((c) => {
      const got = runChain(opsWith(c, op), c.values[0] as number);
      return got !== undefined && fits(c.values, got);
    });
  if (n === undefined) {
    const found = offered.options.flatMap((o) => {
      const op = "text" in o ? opOf(o.text) : undefined;
      return op && fitsBoth(op) ? [(o as { text: string }).text] : [];
    });
    if (found.length === 0) return unsolved("no operation offered fits both machines", reads);
    return answerOf(
      [...new Set(found)].map((text) => ({ text })),
      reads,
      "the operation among those offered",
    );
  }
  const outs = everyOp()
    .filter(fitsBoth)
    .map((op) => outOf(opsWith(scene.chains[0]!, op), n));
  if (outs.length === 0) return unsolved("no operation fits both machines", reads);
  if (outs.includes(undefined))
    return unsolved(`an operation that fits both machines cannot work on ${n}`, reads);
  return answerOf(
    [...new Set(outs)].map((v) => ({ number: v! })),
    reads,
    "the number that comes out",
  );
}

function solve(
  scene: MachineScene | undefined,
  question: MachineQuestion | PressesQuestion,
  given: MachineGivens | PressesGivens,
  offered: Offered = nothing,
): Proof {
  if (question.ask === "fewest-presses") return solvePresses(given as PressesGivens);
  if (!scene) return noScene;
  if (question.ask === "same") {
    const [a, b] = scene.chains as [MachineChain, MachineChain];
    const reads = [...readsOf(a, 0), ...readsOf(b, 1)];
    const [opsA, opsB] = [opsOf(a), opsOf(b)];
    const found: Value[] = [];
    for (let v = 0; v <= largestShown && found.length < 7; v++) {
      const x = outOf(opsA, v);
      if (x !== undefined && x === outOf(opsB, v)) found.push({ number: v });
    }
    return answerOf(found, reads, "a number for both machines");
  }
  const g = (given as MachineGivens | undefined) ?? {};
  if ("both" in question && question.both)
    return solveBoth(scene, question.ask === "output" ? g.input : undefined, offered);
  const at = chainAt(scene, question.chain, [])!;
  const chain = scene.chains[at]!;
  const reads = readsOf(chain, at);
  switch (question.ask) {
    case "value": {
      const asked = chain.values.indexOf("?");
      if (asked === 0)
        return answerOf(
          inputsFor(opsOf(chain), chain.values).map((number) => ({ number })),
          reads,
          "the number that goes in",
        );
      const got = runChain(opsOf(chain), chain.values[0] as number)!;
      return solved({ number: got[asked]! }, reads);
    }
    case "output": {
      let v = g.input ?? (chain.values[0] as number);
      for (let k = 0; k < (question.times ?? 1); k++) {
        const next = outOf(opsOf(chain), v);
        if (next === undefined)
          return unsolved(`run ${k + 1} stops at a box that cannot work on its number`, reads);
        v = next;
      }
      return solved({ number: v }, reads);
    }
    case "input": {
      const values = [...chain.values];
      if (g.output !== undefined) values[lastOf(chain)] = g.output;
      return answerOf(
        inputsFor(opsOf(chain), values).map((number) => ({ number })),
        reads,
        "the number that goes in",
      );
    }
    case "could-go-in": {
      const found = offered.options.flatMap((o) => {
        if (!("number" in o) || !Number.isInteger(o.number) || o.number < 0) return [];
        const got = runChain(opsOf(chain), o.number);
        return got && fits(chain.values, got) ? [o] : [];
      });
      return answerOf(found, reads, "a number offered");
    }
    case "op":
      return solveOp(chain, reads, offered);
  }
}

/** The facts of a scene of machines: every operation, and every tile that shows a number or "?". */
function facts(s: MachineScene): string[] {
  return s.chains.flatMap((c, i) => readsOf(c, i));
}

/** machineSolver answers the questions of MachineQuestion about number machines. */
export const machineSolver: Solver<
  MachineScene,
  MachineQuestion | PressesQuestion,
  MachineGivens | PressesGivens
> = {
  name: "machine",
  kinds: ["machine"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
