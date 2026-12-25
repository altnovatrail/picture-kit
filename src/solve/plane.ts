import { lengthOf, type PlaneScene, type PlaneShape } from "../kinds/plane.ts";
import { int, isObj, largestNumber, only, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, refOf, sceneless } from "./question.ts";

/**
 * The questions about the lengths of a figure's sides and the area inside
 * them, read off the marks of its sides. A side's length is its label,
 * "9 cm"; a side with ticks and no label is as long as a labelled side of the
 * figure with the same ticks; and in a figure whose every side runs across or
 * up and down, the sides going right add up to the sides going left, and those
 * going down to those going up, so a pair whose one way is all known is fixed,
 * though the sides of its other way are not.
 *
 * - `perimeter`: the length all the way round the figure `shape`, a number:
 *   the sum of its sides, or twice the two totals of a figure of sides across
 *   and up and down.
 * - `side-length`: the length of the one side labelled "?", a number: by its
 *   ticks, by the totals of its pair, or, with the givens' perimeter, by
 *   taking every other side from it.
 * - `area`: the area inside the figure `shape`, a number, in squares of the
 *   sides' unit; every side runs across or up and down, and no givens are
 *   taken. Sides are read by their labels and ticks; then, a pair of ways at a
 *   time, the one length still open — a side's, or that of sides with the same
 *   ticks — is found by the totals of its pair, right against left or down
 *   against up; and the area is added up from the corners the lengths give. Going
 *   round 10 across, 6 down, 8 across and 8 down, the bottom and the left side
 *   unmarked, it is 204. Refused: a slanting side, a side labelled "?", a side
 *   the marks leave open, as two unmarked ones that go the same way, even
 *   where the area would not need it, a side they make 0 or less or no whole
 *   number of the smallest unit the labels say, and lengths that do not go once
 *   round a figure, its sides not closing, crossing or touching.
 *
 * `shape` is a figure's index or label, left out when the scene has one. A
 * figure with angle marks or letters at its corners is refused, for the
 * solver reads none of them, and so are lengths in two units, a side with a
 * unit beside one with none among them.
 */
export type PlaneQuestion =
  | { ask: "perimeter"; shape?: number | string }
  | { ask: "side-length"; shape?: number | string }
  | { ask: "area"; shape?: number | string };

/** The givens of side-length: the perimeter the statement tells, if it tells one. */
export type PlaneGivens = { perimeter?: number };

const members = { perimeter: ["shape"], "side-length": ["shape"], area: ["shape"] } as const;

const ways = ["right", "left", "down", "up"] as const;
type Way = (typeof ways)[number] | "slant";
const opposite: Record<(typeof ways)[number], (typeof ways)[number]> = {
  right: "left",
  left: "right",
  down: "up",
  up: "down",
};

type Side = { k: number; way: Way; len?: number; ticks?: number; ask: boolean; at: string };

function wayOf(a: [number, number], b: [number, number]): Way {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  if (dy === 0) return dx > 0 ? "right" : "left";
  if (dx === 0) return dy > 0 ? "down" : "up";
  return "slant";
}

/** sidesOf reads each side of a figure: its way, and its length where a label or ticks fix it. */
function sidesOf(sh: PlaneShape, i: number): { sides: Side[]; units: Set<string> } {
  const K = sh.corners.length;
  const units = new Set<string>();
  const sides = sh.corners.map((c, k): Side => {
    const m = sh.sides?.[k] ?? undefined;
    const side: Side = {
      k,
      way: wayOf(c, sh.corners[(k + 1) % K]!),
      ask: m?.label === "?",
      at: `shapes[${i}].sides[${k}]`,
    };
    if (m?.ticks !== undefined) side.ticks = m.ticks;
    const l = m?.label === undefined ? undefined : lengthOf(m.label);
    if (l) {
      side.len = l.value;
      units.add(l.unit);
    }
    return side;
  });
  sh.corners.forEach((_, k) => {
    const m = sh.sides?.[k];
    const side = sides[k]!;
    if (side.len !== undefined || m?.ticks === undefined) return;
    const twin = sh.corners.findIndex(
      (_, j) => sh.sides?.[j]?.ticks === m.ticks && sides[j]!.len !== undefined,
    );
    if (twin >= 0) side.len = sides[twin]!.len!;
  });
  return { sides, units };
}

const sum = (sides: readonly Side[]) => sides.reduce((m, s) => m + s.len!, 0);
const known = (sides: readonly Side[]) => sides.every((s) => s.len !== undefined);
const straight = (sides: readonly Side[]) => sides.every((s) => s.way !== "slant");

/** totalOf is the total of a pair of ways, right and left or down and up, if the marks fix it. */
function totalOf(sides: readonly Side[], way: (typeof ways)[number]): number | undefined {
  for (const w of [way, opposite[way]]) {
    const these = sides.filter((s) => s.way === w);
    if (known(these)) return sum(these);
  }
  return undefined;
}

/** perimeterOf is the length round a figure, if the marks fix it. */
function perimeterOf(sides: readonly Side[]): number | undefined {
  if (known(sides)) return sum(sides);
  if (!straight(sides)) return undefined;
  const across = totalOf(sides, "right");
  const down = totalOf(sides, "down");
  return across === undefined || down === undefined ? undefined : 2 * (across + down);
}

/** askedOf is the length of the side "?", if the marks, and the perimeter if given, fix it. */
function askedOf(sides: readonly Side[], perimeter: number | undefined): number | undefined {
  const asked = sides.find((s) => s.ask)!;
  if (asked.len !== undefined) return asked.len;
  const others = sides.filter((s) => s !== asked);
  if (straight(sides)) {
    const way = asked.way as (typeof ways)[number];
    const same = others.filter((s) => s.way === way);
    const across = sides.filter((s) => s.way === opposite[way]);
    let total = known(across) ? sum(across) : undefined;
    if (total === undefined && perimeter !== undefined) {
      const turned = way === "right" || way === "left" ? "down" : "right";
      const other = totalOf(sides, turned);
      if (other !== undefined) total = perimeter / 2 - other;
    }
    if (total !== undefined && known(same)) return total - sum(same);
  }
  if (perimeter !== undefined && known(others)) return perimeter - sum(others);
  return undefined;
}

/** finest is the power of ten that makes every length whole: labels may say tenths, as "2.5 cm". */
function finest(sides: readonly Side[]): number {
  let by = 1;
  const whole = (len: number) => Math.abs(len * by - Math.round(len * by)) < 1e-6;
  while (sides.some((s) => s.len !== undefined && !whole(s.len))) by *= 10;
  return by;
}

/**
 * lengthsOf is every side of a figure of sides across and up and down, in whole units, with those
 * the labels and ticks leave open found by the totals of their pair: a pair with one open length —
 * of one side, or of the sides with the same ticks — gives it, and may give the other pair its own.
 */
function lengthsOf(sides: readonly Side[], by: number): (number | undefined)[] {
  const lens = sides.map((s) => (s.len === undefined ? undefined : Math.round(s.len * by)));
  const same = (a: Side, b: Side) => a === b || (a.ticks !== undefined && a.ticks === b.ticks);
  for (let round = 0; round < 2; round++)
    for (const way of ["right", "down"] as const) {
      const pair = sides.filter((s) => s.way === way || s.way === opposite[way]);
      const open = pair.filter((s) => lens[s.k] === undefined);
      if (open.length === 0 || !open.every((s) => same(s, open[0]!))) continue;
      const sign = (s: Side) => (s.way === way ? 1 : -1);
      const times = open.reduce((m, s) => m + sign(s), 0);
      if (times === 0) continue;
      const rest = pair.reduce((m, s) => m + sign(s) * (lens[s.k] ?? 0), 0);
      for (const s of sides)
        if (lens[s.k] === undefined && same(s, open[0]!)) lens[s.k] = -rest / times;
    }
  return lens;
}

/**
 * cornersOf walks round a figure by the lengths of its sides: each side's start, the first at 0, 0;
 * none when the walk does not end where it began.
 */
function cornersOf(sides: readonly Side[], lens: readonly number[]): [number, number][] {
  const at: [number, number] = [0, 0];
  const out = sides.map((s, k): [number, number] => {
    const from: [number, number] = [...at];
    const along = s.way === "right" || s.way === "left" ? 0 : 1;
    at[along] += (s.way === "right" || s.way === "down" ? 1 : -1) * lens[k]!;
    return from;
  });
  return at[0] === 0 && at[1] === 0 ? out : [];
}

/**
 * isOutline tells whether the corners go round one figure and close: no two sides meet but at the
 * corner two in a row share. Every side runs across or up and down.
 */
function isOutline(corners: readonly [number, number][]): boolean {
  const K = corners.length;
  const box = (k: number) => {
    const [a, b] = [corners[k]!, corners[(k + 1) % K]!];
    return [0, 1].map((i) => [Math.min(a[i]!, b[i]!), Math.max(a[i]!, b[i]!)] as const);
  };
  const boxes = corners.map((_, k) => box(k));
  return boxes.every((a, j) =>
    boxes.slice(j + 1).every((b, m) => {
      const k = j + 1 + m;
      const shared = [0, 1].map((i) => Math.min(a[i]![1], b[i]![1]) - Math.max(a[i]![0], b[i]![0]));
      if (shared.some((d) => d < 0)) return true;
      // Two sides in a row share a corner, and nothing more.
      return (k === j + 1 || (j === 0 && k === K - 1)) && shared.every((d) => d === 0);
    }),
  );
}

/** areaOf is the area inside a figure, or why the marks do not fix it, at the path of what is wrong. */
function areaOf(sides: readonly Side[], path: string): { area: number } | { why: string } {
  const slant = sides.find((s) => s.way === "slant");
  if (slant) return { why: `${slant.at}: slants; area reads sides that run across or up and down` };
  const by = finest(sides);
  const lens = lengthsOf(sides, by);
  const open = lens.indexOf(undefined);
  if (open >= 0) return { why: `${sides[open]!.at}: the marks do not fix its length` };
  const none = lens.findIndex((l) => l! <= 0 || !Number.isInteger(l));
  if (none >= 0)
    return {
      why: `${sides[none]!.at}: would be ${lens[none]! / by} long; a side is a whole number from 1, or as fine as the labels`,
    };
  const corners = cornersOf(sides, lens as number[]);
  if (corners.length === 0 || !isOutline(corners))
    return {
      why: `${path}.sides: the lengths do not go once round a figure; its sides do not close, cross or touch`,
    };
  const twice = corners.reduce((m, [x, y], k) => {
    const [u, v] = corners[(k + 1) % corners.length]!;
    return m + x * v - u * y;
  }, 0);
  return { area: Math.abs(twice) / 2 / (by * by) };
}

function targetOf(scene: PlaneScene, q: { shape?: unknown }, problems: Problems): number {
  if (q.shape !== undefined)
    return (
      refOf(
        q.shape,
        scene.shapes.map((s) => s.label),
        "shapes",
        "question.shape",
        problems,
      ) ?? -1
    );
  if (scene.shapes.length > 1)
    problems.push(
      `question.shape: the scene has ${scene.shapes.length} figures; name the one asked by its index or label`,
    );
  return 0;
}

function check(question: unknown, givens: unknown, scene: PlaneScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  let perimeter: number | undefined;
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(
        givens,
        ask === "side-length" ? ["perimeter"] : [],
        "givens",
        problems,
        `the givens of ${ask}`,
      );
      if (givens.perimeter !== undefined && ask === "side-length") {
        const before = problems.length;
        int(givens.perimeter, "givens.perimeter", problems, 1, largestNumber);
        if (problems.length === before) perimeter = givens.perimeter as number;
      }
    }
  }
  if (!scene) {
    sceneless(ask, "a scene of plane, the figure", problems);
    return problems;
  }
  const i = targetOf(scene, q, problems);
  if (i < 0 || problems.length > 0) return problems;
  const sh = scene.shapes[i]!;
  const path = `shapes[${i}]`;
  if (sh.angles?.some((m) => m !== null))
    problems.push(`${path}.angles: ${ask} reads the sides alone; leave the angle marks out`);
  if (sh.letters !== undefined)
    problems.push(`${path}.letters: ${ask} reads the sides alone; leave the letters out`);
  const { sides, units } = sidesOf(sh, i);
  if (units.size > 1) problems.push(`${path}.sides: lengths in two units; give every side one`);
  sh.sides?.forEach((m, k) => {
    if (m?.label !== undefined && m.label !== "?" && lengthOf(m.label) === undefined)
      problems.push(`${path}.sides[${k}].label: says no length, as "9 cm" or "?"`);
  });
  const asked = sides.filter((s) => s.ask);
  if (problems.length > 0) return problems;
  if (ask === "area") {
    const found = areaOf(sides, path);
    if (asked.length > 0)
      problems.push(`${asked[0]!.at}.label: area reads lengths, and this side is a "?"`);
    else if ("why" in found) problems.push(found.why);
    return problems;
  }
  if (ask === "perimeter") {
    if (asked.length > 0)
      problems.push(`${asked[0]!.at}.label: perimeter reads lengths, and this side is a "?"`);
    else if (perimeterOf(sides) === undefined)
      problems.push(`${path}.sides: the marks do not fix the length round the figure`);
    return problems;
  }
  if (asked.length !== 1) {
    problems.push(
      `${path}.sides: side-length asks the one side labelled "?", and ${asked.length} are`,
    );
    return problems;
  }
  const len = askedOf(sides, perimeter);
  if (len === undefined)
    problems.push(
      `${asked[0]!.at}: the marks${perimeter === undefined ? "" : " and the perimeter"} do not fix its length`,
    );
  else if (!Number.isInteger(len) || len < 1)
    problems.push(`${asked[0]!.at}: would be ${len} long; a side is a whole number from 1`);
  return problems;
}

/** The facts of a figure: the marks of its sides and corners, its letters and its text inside. */
function facts(scene: PlaneScene): string[] {
  return scene.shapes.flatMap((sh, i) => [
    ...(sh.sides ?? []).flatMap((m, k) => (m === null ? [] : [`shapes[${i}].sides[${k}]`])),
    ...(sh.angles ?? []).flatMap((m, k) => (m === null ? [] : [`shapes[${i}].angles[${k}]`])),
    ...(sh.letters === undefined ? [] : [`shapes[${i}].letters`]),
    ...(sh.label === undefined ? [] : [`shapes[${i}].label`]),
  ]);
}

function solve(
  scene: PlaneScene | undefined,
  question: PlaneQuestion,
  givens: PlaneGivens | undefined,
): Proof {
  if (!scene) return noScene;
  const i = targetOf(scene, question, []);
  const reads = [
    `shapes[${i}]`,
    ...(typeof question.shape === "string" ? scene.shapes.map((_, j) => `shapes[${j}].label`) : []),
  ];
  const { sides } = sidesOf(scene.shapes[i]!, i);
  if (question.ask === "area")
    return solved({ number: (areaOf(sides, "") as { area: number }).area }, reads);
  const answer =
    question.ask === "perimeter" ? perimeterOf(sides)! : askedOf(sides, givens?.perimeter)!;
  return solved({ number: answer }, reads);
}

/** planeSolver reads the lengths round a figure: the questions of PlaneQuestion. */
export const planeSolver: Solver<PlaneScene, PlaneQuestion, PlaneGivens | undefined> = {
  name: "plane",
  kinds: ["plane"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
