import type { At, Command, CommandsScene, Facing } from "../kinds/commands.ts";
import type { Problems } from "../read.ts";
import { wordOf } from "../things.ts";
import { choicesOf } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a program of commands run on a board. The walker
 * starts at its place and runs the program from the left: an arrow moves it
 * one cell that way; step moves it one cell the way it faces, jump two, over
 * the cell ahead and whatever stands on it, and turn-left and turn-right
 * turn it; a repeat runs its commands as many times as its count. No move
 * leaves the board, goes through a wall, or ends on an obstacle; a jump goes
 * through no wall either.
 *
 * - `ends-at`: what stands on the cell where the program stops — the
 *   letter of a mark, as a text, or the target or a thing, as a thing; a
 *   cell with nothing on it has no answer. It takes no givens, and refuses a
 *   program that breaks a rule of moving, has a "?" or holds an if.
 * - `faces-at-end`: what the walker looks at once the program has stopped:
 *   from the last cell on, cell by cell the way it faces then, up to the
 *   edge, what stands on the first cell that holds a mark, the target or a
 *   thing, named as ends-at names it. What stands on the last cell itself
 *   does not count, and the walker's start is an empty cell, as it has left.
 *   A wall or an obstacle before anything else, or nothing up to the edge,
 *   has no answer. An arrow moves the walker and does not turn it. It takes
 *   no givens, needs start.facing and a mark, a thing or a target on the
 *   board, and refuses the programs ends-at refuses.
 * - `which-program`: which of the task's picture options, each a commands
 *   scene of a program with no board, brings the walker from its start to
 *   the target with no move through a wall or onto an obstacle, a letter. An
 *   option that leaves the board is refused, and none or two options that
 *   bring it there have no answer. The board's scene holds no program of its
 *   own. It takes no givens.
 *
 * ends-at and faces-at-end read the start, the program and everything on the
 * board but a drawn path; which-program the start, the target, the obstacles and the
 * walls, so that a mark, a thing or a path on its board is a fact it does
 * not need.
 */
export type CommandsQuestion =
  { ask: "ends-at" } | { ask: "faces-at-end" } | { ask: "which-program" };

/** The givens of commands: none. */
export type CommandsGivens = Record<string, never>;

const members = { "ends-at": [], "faces-at-end": [], "which-program": [] } as const;

const delta: Record<Facing, At> = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] };
const clockwise: readonly Facing[] = ["up", "right", "down", "left"];

const key = (at: At) => `${at[0]},${at[1]}`;
const between = (a: At, b: At) => [key(a), key(b)].sort((a, b) => a.localeCompare(b)).join("|");
const name = (at: At) => `row ${at[0]}, column ${at[1]}`;

/**
 * Run is where a program took the walker and the way it faces then, if it faces one, with the
 * first move a wall or an obstacle blocked, if any; or the rule that keeps it from being run, with the path of the command that breaks it.
 */
type Run =
  | { ok: true; at: At; facing?: Facing; hit?: { why: string; path: string } }
  | { ok: false; why: string; path: string };

/**
 * run follows a program from the start on the scene's board, move by move, the path of the
 * program given as at. A move through a wall, or one that ends on an obstacle, is noted as hit
 * and the run goes on, so that a program that leaves the board later is still found; leaving the
 * board, a "?", an if, or a step or a turn when the walker faces no way stop it.
 */
function run(scene: CommandsScene, program: readonly Command[], at: string): Run {
  const board = scene.board!;
  const walls = new Set((board.walls ?? []).map(([a, b]) => between(a, b)));
  const obstacles = new Set((board.obstacles ?? []).map((o) => key(o.at)));
  let here: At = scene.start!.at!;
  let facing = scene.start?.facing;
  let hit: { why: string; path: string } | undefined;
  const block = (why: string, path: string) => {
    hit ??= { why, path };
  };
  const move = (d: At, cells: number, path: string): string | undefined => {
    for (let k = 0; k < cells; k++) {
      const next: At = [here[0] + d[0], here[1] + d[1]];
      if (next[0] < 1 || next[0] > board.rows || next[1] < 1 || next[1] > board.cols)
        return `takes the walker off the board from ${name(here)}`;
      if (walls.has(between(here, next)))
        block(`goes through the wall between ${name(here)} and ${name(next)}`, path);
      here = next;
    }
    if (obstacles.has(key(here))) block(`ends a move on the obstacle at ${name(here)}`, path);
    return undefined;
  };
  const go = (
    cmds: readonly Command[],
    path: string,
  ): { why: string; path: string } | undefined => {
    for (let i = 0; i < cmds.length; i++) {
      const c = cmds[i]!;
      const p = `${path}[${i}]`;
      if (typeof c === "string") {
        if (c === "up" || c === "down" || c === "left" || c === "right") {
          const off = move(delta[c], 1, p);
          if (off) return { why: off, path: p };
          continue;
        }
        if (!facing)
          return { why: `is ${c}, and the walker faces no way: give start.facing`, path: p };
        if (c === "step" || c === "jump") {
          const off = move(delta[facing], c === "jump" ? 2 : 1, p);
          if (off) return { why: off, path: p };
        } else facing = clockwise[(clockwise.indexOf(facing) + (c === "turn-right" ? 1 : 3)) % 4]!;
      } else if ("repeat" in c) {
        if (typeof c.repeat !== "number")
          return {
            why: "is a ? for the count, which the program does not show",
            path: `${p}.repeat`,
          };
        for (let k = 0; k < c.repeat; k++) {
          const fault = go(c.do, `${p}.do`);
          if (fault) return fault;
        }
      } else if ("if" in c) return { why: "is an if, which this solver does not run", path: p };
      else return { why: "is a ?, a command the program does not show", path: p };
    }
    return undefined;
  };
  const fault = go(program, at);
  if (fault) return { ok: false, ...fault };
  return { ok: true, at: here, ...(facing ? { facing } : {}), ...(hit ? { hit } : {}) };
}

/**
 * lookingAt goes on from a cell the way the walker faces, cell by cell, to the first that holds
 * something: what it is, or why the walker looks at nothing.
 */
function lookingAt(scene: CommandsScene, from: At, facing: Facing): Value | string {
  const board = scene.board!;
  const walls = new Set((board.walls ?? []).map(([a, b]) => between(a, b)));
  const obstacles = new Set((board.obstacles ?? []).map((o) => key(o.at)));
  const [dr, dc] = delta[facing];
  let here = from;
  for (;;) {
    const next: At = [here[0] + dr, here[1] + dc];
    if (next[0] < 1 || next[0] > board.rows || next[1] < 1 || next[1] > board.cols)
      return "where nothing stands up to the edge of the board";
    if (walls.has(between(here, next)))
      return `at the wall between ${name(here)} and ${name(next)}`;
    if (obstacles.has(key(next))) return `at the obstacle at ${name(next)}`;
    const there = whatIsAt(scene, next);
    if (there) return there;
    here = next;
  }
}

/** whatIsAt names what stands on a cell of the board: a mark's letter, the target or a thing. */
function whatIsAt(scene: CommandsScene, at: At): Value | undefined {
  const b = scene.board!;
  const mark = (b.marks ?? []).find((m) => key(m.at) === key(at));
  if (mark) return { text: mark.label };
  if (b.target && key(b.target.at) === key(at)) return { thing: b.target.thing };
  const thing = (b.things ?? []).find((t) => key(t.at) === key(at));
  return thing ? { thing: thing.thing } : undefined;
}

/** program refuses a picture option that is not a program with no board. */
function program(o: CommandsScene, path: string, problems: Problems): void {
  if (o.board !== undefined) problems.push(`${path}.board: an option is a program with no board`);
  if (o.start !== undefined)
    problems.push(`${path}.start: the walker starts where the board's scene puts it`);
  if (o.commands === undefined) problems.push(`${path}: must hold a program, commands`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: CommandsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  noGivens(givens, problems);
  const options =
    read.ask === "which-program" ? choicesOf(offered, read.ask, "commands", program, problems) : [];
  if (!scene) {
    sceneless(read.ask, "a scene of commands, the board", problems);
    return problems;
  }
  if (!scene.board) {
    problems.push(`board: ${read.ask} runs a program on a board, and the scene has none`);
    return problems;
  }
  if (read.ask !== "which-program") {
    if (read.ask === "faces-at-end") {
      const b = scene.board;
      if (!scene.start?.facing)
        problems.push("start.facing: faces-at-end needs the way the walker faces at the start");
      if (!b.target && !b.marks?.length && !b.things?.length)
        problems.push("board: faces-at-end needs a mark, a thing or a target to look at");
    }
    if (!scene.commands)
      problems.push(`commands: ${read.ask} runs the scene's program, and it has none`);
    else {
      const r = run(scene, scene.commands, "commands");
      const fault = r.ok ? r.hit : r;
      if (fault) problems.push(`${fault.path}: ${fault.why}`);
    }
    return problems;
  }
  if (!scene.board.target)
    problems.push("board.target: which-program brings the walker to the target, and there is none");
  if (scene.commands)
    problems.push(
      "commands: which-program runs the options' programs; the board's scene holds none",
    );
  if (problems.length > 0) return problems;
  options.forEach((o, i) => {
    const r = run(scene, o.commands!, `choices[${i}].commands`);
    if (!r.ok) problems.push(`${r.path}: ${r.why}`);
  });
  return problems;
}

/** safeEnd is where a program stops when no wall and no obstacle blocks it on the way. */
function safeEnd(scene: CommandsScene, program: readonly Command[]): At | undefined {
  const r = run(scene, program, "commands");
  return r.ok && !r.hit ? r.at : undefined;
}

function solve(
  scene: CommandsScene | undefined,
  question: CommandsQuestion,
  _givens: CommandsGivens,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const b = scene.board!;
  const listed = (member: "obstacles" | "walls" | "marks" | "things") =>
    (b[member] ?? []).map((_, i) => `board.${member}[${i}]`);
  if (question.ask !== "which-program") {
    const reads = [
      "start",
      "commands",
      ...listed("obstacles"),
      ...listed("walls"),
      ...listed("marks"),
      ...(b.target ? ["board.target"] : []),
      ...listed("things"),
    ];
    if (question.ask === "faces-at-end") {
      const r = run(scene, scene.commands!, "commands") as Extract<Run, { ok: true }>;
      const seen = lookingAt(scene, r.at, r.facing!);
      if (typeof seen !== "string") return solved(seen, reads);
      return unsolved(
        `the program stops at ${name(r.at)} facing ${r.facing}, looking ${seen}`,
        reads,
      );
    }
    const end = safeEnd(scene, scene.commands!)!;
    const there = whatIsAt(scene, end);
    if (!there) return unsolved(`the program stops at ${name(end)}, where nothing stands`, reads);
    return solved(there, reads);
  }
  const reads = ["start", "board.target", ...listed("obstacles"), ...listed("walls")];
  const target = b.target!;
  const good = ((offered?.choices ?? []) as CommandsScene[]).flatMap((o, i) => {
    const end = safeEnd(scene, o.commands!);
    return end && key(end) === key(target.at) ? [letters[i]!] : [];
  });
  if (good.length === 1) return solved({ letter: good[0]! }, reads);
  const goal = wordOf(target.thing);
  if (good.length === 0) return unsolved(`no option brings the walker to the ${goal}`, reads);
  return unsolved(`options ${good.join(" and ")} all bring the walker to the ${goal}`, reads);
}

/**
 * The facts of a scene of commands are the walker's start, each command of
 * its program, and what stands on its board: the target, each obstacle,
 * thing, mark and wall, and a drawn path.
 */
function facts(scene: CommandsScene): string[] {
  const b = scene.board;
  const listed = (member: "obstacles" | "things" | "marks" | "walls") =>
    (b?.[member] ?? []).map((_, i) => `board.${member}[${i}]`);
  return [
    ...(scene.start ? ["start"] : []),
    ...(scene.commands ?? []).map((_, i) => `commands[${i}]`),
    ...(b?.target ? ["board.target"] : []),
    ...listed("obstacles"),
    ...listed("things"),
    ...listed("marks"),
    ...listed("walls"),
    ...(b?.path ? ["board.path"] : []),
  ];
}

/** commandsSolver runs programs of commands on a board: the questions of CommandsQuestion. */
export const commandsSolver: Solver<CommandsScene, CommandsQuestion, CommandsGivens> = {
  name: "commands",
  kinds: ["commands"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
