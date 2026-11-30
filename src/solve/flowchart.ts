import {
  endsOf,
  type FlowchartScene,
  goesOn,
  hasLoop,
  inputOf,
  largest,
  outputOf,
  run,
} from "../kinds/flowchart.ts";
import { int, type Obj, type Problems, text } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a flowchart, each answered by running it. A run
 * takes at most 1000 steps and keeps its number from 0 to 1 000 000; an
 * input whose run would leave the whole numbers — a division with a
 * remainder, a number below 0 — does not go through.
 *
 * Of one run, from the input the picture shows, or from `input` when IN
 * shows "?":
 *
 * - `output`: the number that comes out at OUT, a number.
 * - `end`: the label of the end the run stops at, a text.
 * - `loops`: how many times the run goes through a loop's steps, each time
 *   counted, in every loop, a number.
 * - `boxes`: how many boxes the run passes, each pass counted, a number.
 *
 * Of the inputs from `from` to `to` — 0 to 1000 unless the question names
 * them, at most 10 000 inputs, each run in turn — those that give the
 * number OUT shows, or that stop at the end `end`:
 *
 * - `input`: the one such input, a number; no answer when there are none or several.
 * - `smallest-input`, `largest-input`: the smallest or the largest of them, a number.
 * - `count-inputs`: how many there are, a number.
 *
 * An input whose run passes 1 000 000 or takes more than 1000 steps might
 * still give the output later, so such an input leaves a search without an
 * answer.
 */
export type FlowchartQuestion = RunQuestion | SearchQuestion;
type RunQuestion = { ask: "output" | "end" | "loops" | "boxes"; input?: number };
type SearchQuestion = {
  ask: "input" | "smallest-input" | "largest-input" | "count-inputs";
  from?: number;
  to?: number;
  end?: string;
};

const members = {
  output: ["input"],
  end: ["input"],
  loops: ["input"],
  boxes: ["input"],
  input: ["from", "to", "end"],
  "smallest-input": ["from", "to", "end"],
  "largest-input": ["from", "to", "end"],
  "count-inputs": ["from", "to", "end"],
} as const;
type Ask = keyof typeof members;

const runs: readonly Ask[] = ["output", "end", "loops", "boxes"];
const isRun = (q: FlowchartQuestion): q is RunQuestion => runs.includes(q.ask);
/** The most inputs a search tries. */
const mostInputs = 10_000;

function check(question: unknown, givens: unknown, scene: FlowchartScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a flowchart", problems);
    return problems;
  }
  if (runs.includes(ask)) checkRun(scene, q, ask, problems);
  else checkSearch(scene, q, ask, problems);
  return problems;
}

function checkRun(scene: FlowchartScene, q: Obj, ask: Ask, problems: Problems): void {
  const input = inputOf(scene);
  if (input === undefined) int(q.input, "question.input", problems, 0, largest);
  else if (q.input !== undefined)
    problems.push(`question.input: the picture shows ${input} going in`);
  const output = outputOf(scene);
  if (output !== undefined)
    problems.push(`output: OUT shows ${output}, which ${ask} does not read; draw it as "?"`);
  if (ask === "output" && !goesOn(scene.steps))
    problems.push("question: output asks what comes out, and every way stops at an end");
  if (ask === "end" && endsOf(scene.steps).length === 0)
    problems.push("question: end asks which end the run stops at, and the flowchart has none");
  if (ask === "loops" && !hasLoop(scene.steps))
    problems.push("question: loops counts the times round a loop, and the flowchart has none");
}

function checkSearch(scene: FlowchartScene, q: Obj, ask: Ask, problems: Problems): void {
  const input = inputOf(scene);
  if (input !== undefined)
    problems.push(
      `input: the picture shows ${input} going in, and ${ask} asks what goes in; draw it as "?"`,
    );
  const before = problems.length;
  const from = q.from === undefined ? 0 : int(q.from, "question.from", problems, 0, largest);
  const to = q.to === undefined ? 1000 : int(q.to, "question.to", problems, 0, largest);
  if (problems.length === before) {
    if (to < from) problems.push(`question.to: must be ${from} or more, as from is`);
    else if (to - from >= mostInputs)
      problems.push(
        `question.to: at most ${mostInputs} inputs are tried, ${from} to ${from + mostInputs - 1}`,
      );
  }
  const output = outputOf(scene);
  if (q.end !== undefined) {
    const end = text(q.end, "question.end", problems);
    const ends = endsOf(scene.steps);
    if (end && !ends.includes(end))
      problems.push(
        `question.end: must be an end of the flowchart${ends.length ? `: ${ends.join(", ")}` : ", and it has none"}`,
      );
    if (output !== undefined)
      problems.push(
        `output: OUT shows ${output}, and the question asks of the end "${end}"; draw it as "?"`,
      );
  } else if (output === undefined)
    problems.push(
      `output: ${ask} asks what gives the output, and OUT shows none; give it a number or ask of an end`,
    );
}

function solve(scene: FlowchartScene | undefined, question: FlowchartQuestion): Proof {
  if (!scene) return noScene;
  return isRun(question)
    ? solveRun(scene, question.ask, question.input)
    : solveSearch(scene, question);
}

function solveRun(scene: FlowchartScene, ask: RunQuestion["ask"], asked?: number): Proof {
  const shown = inputOf(scene);
  const input = shown ?? asked!;
  const reads = shown === undefined ? ["steps"] : ["steps", "input"];
  const r = run(scene.steps, input);
  if (r.halt) return unsolved(`${input} goes in, and then ${r.halt.said}`, reads);
  if (ask === "loops") return solved({ number: r.loops }, reads);
  if (ask === "boxes") return solved({ number: r.boxes }, reads);
  if (ask === "end")
    return r.end === undefined
      ? unsolved(`${input} comes out at OUT and stops at no end`, reads)
      : solved({ text: r.end }, reads);
  return r.end === undefined
    ? solved({ number: r.output! }, reads)
    : unsolved(`${input} stops at the end "${r.end}", so nothing comes out`, reads);
}

function solveSearch(scene: FlowchartScene, question: SearchQuestion): Proof {
  const from = question.from ?? 0;
  const to = question.to ?? 1000;
  const end = question.end;
  const output = outputOf(scene);
  const reads = end === undefined ? ["steps", "output"] : ["steps"];
  const goal = end === undefined ? `gives ${output}` : `stops at the end "${end}"`;
  const found: number[] = [];
  for (let n = from; n <= to; n++) {
    const r = run(scene.steps, n);
    if (r.halt?.why === "long" || r.halt?.why === "above")
      return unsolved(
        `${n} goes in, and then ${r.halt.said}, so whether it ${goal} is not known`,
        reads,
      );
    if (end === undefined ? r.output === output : r.end === end) found.push(n);
  }
  const range = `from ${from} to ${to}`;
  if (question.ask === "count-inputs") return solved({ number: found.length }, reads);
  if (found.length === 0) return unsolved(`no input ${range} ${goal}`, reads);
  if (question.ask === "smallest-input") return solved({ number: found[0]! }, reads);
  if (question.ask === "largest-input") return solved({ number: found[found.length - 1]! }, reads);
  if (found.length === 1) return solved({ number: found[0]! }, reads);
  return unsolved(
    `more than one input ${range} ${goal}: ${found.slice(0, 5).join(", ")}${found.length > 5 ? " and more" : ""}`,
    reads,
    found.map((number) => ({ number })),
  );
}

/** The facts of a flowchart are its steps, and the numbers IN and OUT show. */
function facts(scene: FlowchartScene): string[] {
  return [
    "steps",
    ...(inputOf(scene) === undefined ? [] : ["input"]),
    ...(outputOf(scene) === undefined ? [] : ["output"]),
  ];
}

/** flowchartSolver answers the questions of FlowchartQuestion about a flowchart. */
export const flowchartSolver: Solver<FlowchartScene, FlowchartQuestion, undefined> = {
  name: "flowchart",
  kinds: ["flowchart"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
