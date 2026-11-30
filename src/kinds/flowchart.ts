import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { colors, ink, textOn } from "../style.ts";
import { type P, poly } from "../svg.ts";
import {
  checkOf,
  goesOn,
  largest,
  opOf,
  run,
  type Step,
  signOf,
  type Test,
} from "./flowchart-parts.ts";

/**
 * Flowchart: a program drawn from the top down. A number goes in at IN —
 * a whole number, or "?" —, runs down through the steps, and comes out at
 * OUT, which shows a number or "?", unless it stops at an end first. A step
 * is one of:
 *
 * - a box, a text: "+ 3", "- 2", "× 4", "÷ 2", "square", "reverse" (the
 *   digits in the other order) or "digit sum";
 * - `{"if": test, "yes": [...], "no": [...]}`: a diamond asking the test;
 *   yes goes down to its steps, no goes right to its own, or round when
 *   there are none, and the two ways meet below;
 * - `{"while": test, "do": [...]}`: a diamond first; while yes, its steps
 *   and back up to it; no leads out;
 * - `{"until": test, "do": [...]}`: the steps first, then a diamond; no
 *   leads back up to the steps, yes on;
 * - `{"repeat": k, "do": [...]}`: a hexagon "repeat k times" over the
 *   steps, done k times, 2 to 10;
 * - `{"end": label}`: an end where the run stops, its label at most 12
 *   characters.
 *
 * A test is "even", "odd", "> 50" (or <, =, ≥, ≤, ≠), "multiple of 3" or
 * "ends in 5". A number is whole, from 0 to 1 000 000; a box that would give
 * another stops the run, so the input drawn must go through. A flowchart
 * has a diamond or a loop, at most 12 boxes, diamonds, hexagons and ends,
 * nested at most 3 deep.
 */
export type FlowchartScene = {
  kind: "flowchart";
  input: number | "?";
  steps: Step[];
  output?: number | "?";
};

export {
  endsOf,
  goesOn,
  hasLoop,
  largest,
  mostSteps,
  type Run,
  run,
  type Step,
} from "./flowchart-parts.ts";

const mostNodes = 12;
const mostDepth = 3;
const room = 640 - 2 * margin;

/** A flowchart's input, when it shows one. */
export function inputOf(scene: FlowchartScene): number | undefined {
  return typeof scene.input === "number" ? scene.input : undefined;
}

/** A flowchart's output, when OUT shows a number. */
export function outputOf(scene: FlowchartScene): number | undefined {
  return typeof scene.output === "number" ? scene.output : undefined;
}

// --- the check ---------------------------------------------------------------------------------

const blocks = ["if", "while", "until", "repeat", "end"] as const;
const blockMembers: Record<(typeof blocks)[number], string[]> = {
  if: ["if", "yes", "no"],
  while: ["while", "do"],
  until: ["until", "do"],
  repeat: ["repeat", "do"],
  end: ["end"],
};

type Tally = { nodes: number; branches: number };

function checkBox(value: string, path: string, problems: Problems): void {
  const op = opOf(value);
  if (!op) {
    problems.push(
      `${path}: must be a box, as "+ 3", "- 2", "× 4", "÷ 2", "square", "reverse" or "digit sum"`,
    );
    return;
  }
  if ("sign" in op) {
    const [least, most] = op.sign === "+" || op.sign === "-" ? [1, 1000] : [2, 100];
    if (op.by < least || op.by > most)
      problems.push(`${path}: the number of "${op.sign}" must be from ${least} to ${most}`);
  }
}

function checkTest(value: unknown, path: string, problems: Problems): void {
  const check = checkOf(value);
  if (!check)
    problems.push(
      `${path}: must be a question, as "even", "odd", "> 50", "multiple of 3" or "ends in 5"`,
    );
  else if (check.is === "multiple" && (check.of < 2 || check.of > 100))
    problems.push(`${path}: must ask of a multiple of 2 to 100`);
  else if ("than" in check && check.than > largest)
    problems.push(`${path}: must compare with a number from 0 to ${largest}`);
}

function checkList(
  value: unknown,
  path: string,
  depth: number,
  problems: Problems,
  tally: Tally,
): void {
  list(value, path, problems, 1, mostNodes).forEach((s, i) => {
    checkStep(s, `${path}[${i}]`, depth, problems, tally);
  });
}

function checkStep(
  s: unknown,
  path: string,
  depth: number,
  problems: Problems,
  tally: Tally,
): void {
  tally.nodes++;
  if (typeof s === "string") {
    checkBox(s, path, problems);
    return;
  }
  if (!isObj(s)) {
    problems.push(`${path}: must be a box, as "+ 3", or a step, as {"if": "even", "yes": ["÷ 2"]}`);
    return;
  }
  const keys = blocks.filter((k) => k in s);
  if (keys.length !== 1) {
    problems.push(`${path}: must have one of ${blocks.join(", ")}`);
    return;
  }
  const key = keys[0]!;
  only(s, blockMembers[key], path, problems, `a step ${key}`);
  if (key === "end") {
    text(s.end, `${path}.end`, problems, 12);
    return;
  }
  tally.branches++;
  if (depth >= mostDepth) {
    problems.push(
      `${path}: lies inside ${mostDepth} others; a flowchart nests at most ${mostDepth} deep`,
    );
    return;
  }
  if (key === "repeat") int(s.repeat, `${path}.repeat`, problems, 2, 10);
  else checkTest(s[key], `${path}.${key}`, problems);
  if (key === "if") {
    checkList(s.yes, `${path}.yes`, depth + 1, problems, tally);
    if (s.no !== undefined) checkList(s.no, `${path}.no`, depth + 1, problems, tally);
  } else checkList(s.do, `${path}.do`, depth + 1, problems, tally);
}

/** checkWays refuses a step no run reaches and a loop whose steps never come round. */
function checkWays(steps: readonly Step[], path: string, problems: Problems): void {
  const lost = steps.findIndex((_, i) => i > 0 && !goesOn(steps.slice(0, i)));
  if (lost > 0)
    problems.push(`${path}[${lost}]: every way above it stops at an end, so no run reaches it`);
  steps.forEach((s, i) => {
    const at = `${path}[${i}]`;
    if (typeof s === "string" || "end" in s) return;
    if ("if" in s) {
      checkWays(s.yes, `${at}.yes`, problems);
      if (s.no) checkWays(s.no, `${at}.no`, problems);
      return;
    }
    if (!goesOn(s.do))
      problems.push(
        `${at}.do: every way through it stops at an end, so the loop never comes round`,
      );
    checkWays(s.do, `${at}.do`, problems);
  });
}

function checkEnds(scene: Obj, problems: Problems): void {
  const s = scene as unknown as FlowchartScene;
  if (scene.input !== "?") int(scene.input, "input", problems, 0, largest);
  if (scene.output !== undefined && scene.output !== "?")
    int(scene.output, "output", problems, 0, largest);
  if (problems.length > 0) return;
  if (scene.output !== undefined && !goesOn(s.steps)) {
    problems.push("output: every way stops at an end, so nothing comes out");
    return;
  }
  const input = inputOf(s);
  if (input === undefined) return;
  const r = run(s.steps, input);
  if (r.halt) {
    problems.push(`input: ${input} goes in, and then ${r.halt.said}`);
    return;
  }
  const output = outputOf(s);
  if (output === undefined) return;
  if (r.end !== undefined)
    problems.push(`output: ${input} goes in and stops at the end "${r.end}", so nothing comes out`);
  else if (r.output !== output)
    problems.push(`output: ${input} goes in and ${r.output} comes out, not ${output}`);
}

// --- the layout --------------------------------------------------------------------------------

const size = 15;
const labelSize = 14;
const nodeH = 36;
const diamondH = 54;
const gap = 26;
const side = 28;

/** A block of the chart, laid out round its axis: its entry is the top of the axis, its exit the bottom. */
type Block = {
  left: number;
  right: number;
  height: number;
  /** Whether a way runs on out of its bottom. */
  on: boolean;
  /** Whether its top is the edge of a shape, so that the arrow into it ends in a head. */
  node: boolean;
  draw: (pen: Pen, x: number, y: number) => void;
};

const boxWords = (box: string): string => {
  const op = opOf(box)!;
  if ("word" in op)
    return op.word === "square"
      ? "square it"
      : op.word === "reverse"
        ? "reverse the digits"
        : "add the digits";
  return `${signOf(op.sign)} ${op.by}`;
};

const testWords = (test: Test): string => {
  const c = checkOf(test)!;
  if ("than" in c) return `${c.is} ${c.than}?`;
  if ("of" in c) return `multiple of ${c.of}?`;
  if ("in" in c) return `ends in ${c.in}?`;
  return `${c.is}?`;
};

function line(pen: Pen, points: P[], head = false): void {
  pen.el("path", {
    d: poly(points, false),
    fill: "none",
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
    class: "line",
  });
  if (!head) return;
  const tip = points[points.length - 1]!;
  const from = points[points.length - 2]!;
  const len = Math.hypot(tip.x - from.x, tip.y - from.y);
  const dx = (tip.x - from.x) / len;
  const dy = (tip.y - from.y) / len;
  pen.el("path", {
    d: poly([
      tip,
      { x: tip.x - 10 * dx - 5 * dy, y: tip.y - 10 * dy + 5 * dx },
      { x: tip.x - 10 * dx + 5 * dy, y: tip.y - 10 * dy - 5 * dx },
    ]),
    fill: ink,
    class: "head",
  });
}

function says(pen: Pen, x: number, y: number, words: string): void {
  pen.text(x, y, words, { size: labelSize, weight: 600, anchor: "start" });
}

function boxBlock(box: string): Block {
  const words = boxWords(box);
  const w = Math.max(70, textWidth(words, size) + 30);
  return {
    left: w / 2,
    right: w / 2,
    height: nodeH,
    on: true,
    node: true,
    draw(pen, x, y) {
      pen.el("rect", {
        x: x - w / 2,
        y,
        width: w,
        height: nodeH,
        rx: 4,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 2,
        class: "box",
      });
      pen.text(x, y + nodeH / 2, words, { size, weight: 600 });
    },
  };
}

/** terminal is a rounded shape: IN, OUT or an end. */
function terminal(words: string, fill: "blue" | "orange", what: string): Block {
  const w = Math.max(64, textWidth(words, size) + 36);
  return {
    left: w / 2,
    right: w / 2,
    height: nodeH,
    on: what !== "end",
    node: true,
    draw(pen, x, y) {
      pen.el("rect", {
        x: x - w / 2,
        y,
        width: w,
        height: nodeH,
        rx: nodeH / 2,
        fill: colors[fill].fill,
        stroke: ink,
        "stroke-width": 2,
        class: what,
      });
      pen.text(x, y + nodeH / 2, words, { size, weight: 700, fill: textOn(fill) });
    },
  };
}

const diamondWidth = (words: string) => Math.max(90, 1.45 * textWidth(words, size) + 18);

function diamond(pen: Pen, x: number, y: number, words: string): void {
  const w = diamondWidth(words);
  pen.el("path", {
    d: poly([
      { x, y },
      { x: x + w / 2, y: y + diamondH / 2 },
      { x, y: y + diamondH },
      { x: x - w / 2, y: y + diamondH / 2 },
    ]),
    fill: colors.yellow.fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
    class: "diamond",
  });
  pen.text(x, y + diamondH / 2, words, { size, weight: 600 });
}

function listBlock(steps: readonly Step[]): Block {
  const parts = steps.map((s) => stepBlock(s));
  return {
    left: Math.max(...parts.map((b) => b.left)),
    right: Math.max(...parts.map((b) => b.right)),
    height: parts.reduce((h, b) => h + b.height, 0) + gap * (parts.length - 1),
    on: parts[parts.length - 1]!.on,
    node: parts[0]!.node,
    draw(pen, x, y) {
      let at = y;
      parts.forEach((b, i) => {
        if (i > 0) {
          line(
            pen,
            [
              { x, y: at - gap },
              { x, y: at },
            ],
            b.node,
          );
        }
        b.draw(pen, x, at);
        at += b.height + gap;
      });
    },
  };
}

function ifBlock(test: Test, yes: Block, no: Block | undefined): Block {
  const words = testWords(test);
  const dw = diamondWidth(words);
  const top = diamondH + gap;
  const across = Math.max(yes.right, dw / 2) + side + (no ? no.left : 0);
  const bottom = top + Math.max(yes.height, no?.height ?? 0);
  const noOn = no ? no.on : true;
  const on = yes.on || noOn;
  const meet = bottom + gap;
  return {
    left: Math.max(yes.left, dw / 2),
    right: Math.max(across + (no ? no.right : 0), dw / 2 + 30),
    height: on ? meet : bottom,
    on,
    node: true,
    draw(pen, x, y) {
      diamond(pen, x, y, words);
      line(
        pen,
        [
          { x, y: y + diamondH },
          { x, y: y + top },
        ],
        yes.node,
      );
      says(pen, x + 7, y + diamondH + gap / 2, "yes");
      yes.draw(pen, x, y + top);
      const mid = y + diamondH / 2;
      says(pen, x + dw / 2 + 6, mid - 11, "no");
      if (no) {
        line(
          pen,
          [
            { x: x + dw / 2, y: mid },
            { x: x + across, y: mid },
            { x: x + across, y: y + top },
          ],
          no.node,
        );
        no.draw(pen, x + across, y + top);
      }
      if (yes.on)
        line(pen, [
          { x, y: y + top + yes.height },
          { x, y: y + meet },
        ]);
      if (!no)
        line(pen, [
          { x: x + dw / 2, y: mid },
          { x: x + across, y: mid },
          { x: x + across, y: y + meet },
          { x, y: y + meet },
        ]);
      else if (no.on)
        line(pen, [
          { x: x + across, y: y + top + no.height },
          { x: x + across, y: y + meet },
          { x, y: y + meet },
        ]);
      if (yes.on && noOn) pen.el("circle", { cx: x, cy: y + meet, r: 4, fill: ink, class: "meet" });
    },
  };
}

/** The point on the axis where a loop's way back comes in, above its first shape. */
const backIn = 12;
const firstIn = 30;

function whileBlock(test: Test, body: Block): Block {
  const words = testWords(test);
  const dw = diamondWidth(words);
  const top = firstIn + diamondH + gap;
  const turn = top + body.height + 16;
  const out = turn + 20;
  const lx = Math.max(body.left, dw / 2) + side;
  const rx = Math.max(body.right, dw / 2) + side;
  return {
    left: lx,
    right: rx,
    height: out,
    on: true,
    node: false,
    draw(pen, x, y) {
      line(
        pen,
        [
          { x, y },
          { x, y: y + firstIn },
        ],
        true,
      );
      diamond(pen, x, y + firstIn, words);
      line(
        pen,
        [
          { x, y: y + firstIn + diamondH },
          { x, y: y + top },
        ],
        body.node,
      );
      says(pen, x + 7, y + firstIn + diamondH + gap / 2, "yes");
      body.draw(pen, x, y + top);
      if (body.on)
        line(
          pen,
          [
            { x, y: y + top + body.height },
            { x, y: y + turn },
            { x: x - lx, y: y + turn },
            { x: x - lx, y: y + backIn },
            { x: x - 1, y: y + backIn },
          ],
          true,
        );
      const mid = y + firstIn + diamondH / 2;
      says(pen, x + dw / 2 + 6, mid - 11, "no");
      line(pen, [
        { x: x + dw / 2, y: mid },
        { x: x + rx, y: mid },
        { x: x + rx, y: y + out },
        { x, y: y + out },
      ]);
    },
  };
}

function untilBlock(test: Test, body: Block): Block {
  const words = testWords(test);
  const dw = diamondWidth(words);
  const ask = firstIn + body.height + gap;
  const rx = Math.max(body.right, dw / 2) + side;
  return {
    left: Math.max(body.left, dw / 2),
    right: rx,
    height: ask + diamondH,
    on: true,
    node: false,
    draw(pen, x, y) {
      line(
        pen,
        [
          { x, y },
          { x, y: y + firstIn },
        ],
        body.node,
      );
      body.draw(pen, x, y + firstIn);
      if (body.on)
        line(
          pen,
          [
            { x, y: y + firstIn + body.height },
            { x, y: y + ask },
          ],
          true,
        );
      diamond(pen, x, y + ask, words);
      const mid = y + ask + diamondH / 2;
      says(pen, x + dw / 2 + 6, mid - 11, "no");
      line(
        pen,
        [
          { x: x + dw / 2, y: mid },
          { x: x + rx, y: mid },
          { x: x + rx, y: y + backIn },
          { x: x + 1, y: y + backIn },
        ],
        true,
      );
      says(pen, x + 7, y + ask + diamondH + gap / 2, "yes");
    },
  };
}

function repeatBlock(times: number, body: Block): Block {
  const words = `repeat ${times} times`;
  const hw = textWidth(words, size) + 44;
  const top = nodeH + gap;
  const turn = top + body.height + 16;
  const out = turn + 20;
  const lx = Math.max(body.left, hw / 2) + side;
  const rx = Math.max(body.right, hw / 2) + side;
  return {
    left: lx,
    right: rx,
    height: out,
    on: true,
    node: true,
    draw(pen, x, y) {
      const mid = y + nodeH / 2;
      pen.el("path", {
        d: poly([
          { x: x - hw / 2 + 14, y },
          { x: x + hw / 2 - 14, y },
          { x: x + hw / 2, y: mid },
          { x: x + hw / 2 - 14, y: y + nodeH },
          { x: x - hw / 2 + 14, y: y + nodeH },
          { x: x - hw / 2, y: mid },
        ]),
        fill: colors.green.fill,
        stroke: ink,
        "stroke-width": 2,
        "stroke-linejoin": "round",
        class: "repeat",
      });
      pen.text(x, mid, words, { size, weight: 700, fill: textOn("green") });
      line(
        pen,
        [
          { x, y: y + nodeH },
          { x, y: y + top },
        ],
        body.node,
      );
      body.draw(pen, x, y + top);
      if (body.on)
        line(
          pen,
          [
            { x, y: y + top + body.height },
            { x, y: y + turn },
            { x: x - lx, y: y + turn },
            { x: x - lx, y: mid },
            { x: x - hw / 2, y: mid },
          ],
          true,
        );
      says(pen, x + hw / 2 + 6, mid - 11, "done");
      line(pen, [
        { x: x + hw / 2, y: mid },
        { x: x + rx, y: mid },
        { x: x + rx, y: y + out },
        { x, y: y + out },
      ]);
    },
  };
}

function stepBlock(s: Step): Block {
  if (typeof s === "string") return boxBlock(s);
  if ("end" in s) return terminal(s.end, "orange", "end");
  if ("if" in s) return ifBlock(s.if, listBlock(s.yes), s.no ? listBlock(s.no) : undefined);
  if ("while" in s) return whileBlock(s.while, listBlock(s.do));
  if ("until" in s) return untilBlock(s.until, listBlock(s.do));
  return repeatBlock(s.repeat, listBlock(s.do));
}

type Chart = { blocks: Block[]; left: number; right: number; height: number };

function chartOf(scene: FlowchartScene): Chart {
  const program = listBlock(scene.steps);
  const parts = [terminal(`IN ${scene.input}`, "blue", "in"), program];
  if (program.on) parts.push(terminal(`OUT ${scene.output ?? "?"}`, "blue", "out"));
  const whole = {
    left: Math.max(...parts.map((b) => b.left)),
    right: Math.max(...parts.map((b) => b.right)),
  };
  const height = parts.reduce((h, b) => h + b.height, 0) + gap * (parts.length - 1);
  return { blocks: parts, ...whole, height };
}

// --- the words ---------------------------------------------------------------------------------

const testSaid = (test: Test): string => `a diamond "${testWords(test)}"`;

/** inner says the steps of a branch or a loop, in brackets, so that where they end is plain. */
const inner = (steps: readonly Step[]): string => `(${listSaid(steps)})`;

function listSaid(steps: readonly Step[]): string {
  return steps.map((s) => stepSaid(s)).join(", then ");
}

function stepSaid(s: Step): string {
  if (typeof s === "string") return `a box "${boxWords(s)}"`;
  if ("end" in s) return `an end "${s.end}", where the run stops`;
  if ("if" in s) {
    const yes = goesOn(s.yes);
    const no = goesOn(s.no ?? []);
    const meet = yes && no ? ", the two ways meeting again below" : "";
    const other = s.no ? `no leads right to ${inner(s.no)}` : "no leads round them";
    return `${testSaid(s.if)}, whose yes leads down to ${inner(s.yes)} and whose ${other}${meet}`;
  }
  if ("while" in s)
    return `a loop: ${testSaid(s.while)}, whose yes leads down to ${inner(s.do)} and then back up to the diamond, and whose no leads out of the loop`;
  if ("until" in s)
    return `a loop: ${inner(s.do)}, then ${testSaid(s.until)}, whose no leads back up to the loop's first step and whose yes leads on`;
  return `a loop: a hexagon "repeat ${s.repeat} times" over ${inner(s.do)}, done ${s.repeat} times, each time back up to the hexagon, and then "done" leads out of the loop`;
}

function describeFlowchart(scene: FlowchartScene): string {
  const input =
    scene.input === "?"
      ? "IN shows a question mark: the number that goes in is not shown."
      : `IN ${scene.input}: the number ${scene.input} goes in.`;
  const out = goesOn(scene.steps)
    ? typeof scene.output === "number"
      ? ` At the bottom, OUT ${scene.output}: the number ${scene.output} comes out.`
      : " At the bottom, OUT shows a question mark: the number that comes out is not shown."
    : "";
  return `A flowchart, read from the top down along its arrows; a box changes the number, a diamond asks of it. ${input} Then ${listSaid(scene.steps)}.${out}`;
}

// --- the kind ----------------------------------------------------------------------------------

export const flowchart: Kind = {
  kind: "flowchart",
  members: ["kind", "input", "steps", "output"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const tally: Tally = { nodes: 0, branches: 0 };
    checkList(scene.steps, "steps", 0, problems, tally);
    if (problems.length > 0) return;
    const s = scene as unknown as FlowchartScene;
    if (tally.nodes > mostNodes)
      problems.push(
        `steps: holds ${tally.nodes} boxes, diamonds, hexagons and ends; at most ${mostNodes}`,
      );
    if (tally.branches === 0)
      problems.push("steps: holds no diamond and no loop; a flowchart branches or loops");
    checkWays(s.steps, "steps", problems);
    if (problems.length > 0) return;
    checkEnds(scene, problems);
    if (problems.length > 0) return;
    const chart = chartOf(s);
    if (chart.left + chart.right > room)
      problems.push(
        "steps: too wide to draw; nest fewer diamonds side by side or ask shorter questions",
      );
  },
  draw(scene: Obj, pen: Pen) {
    const chart = chartOf(scene as unknown as FlowchartScene);
    const x = margin + chart.left;
    let y = margin;
    chart.blocks.forEach((b, i) => {
      if (i > 0)
        line(
          pen,
          [
            { x, y: y - gap },
            { x, y },
          ],
          b.node,
        );
      b.draw(pen, x, y);
      y += b.height + gap;
    });
    return { width: chart.left + chart.right + 2 * margin, height: chart.height + 2 * margin };
  },
  describe(scene: Obj) {
    return describeFlowchart(scene as unknown as FlowchartScene);
  },
};
