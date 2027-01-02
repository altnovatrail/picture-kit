import { squareOf, stepOf } from "../kinds/angles-grid.ts";
import { type AnglesScene, type Figure, figureOf, lettered } from "../kinds/angles-parts.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about mirror images and ways made straight by a mirror. They read a scene of angles
 * on squared paper, `grid`, its points by their letters, and work with whole squares and their
 * squares; a line through two points need not be drawn.
 *
 * - `same-far`: a thing stood at the point `was` and is now at the point `now`.
 *   `want` "reaches": whether `now` is not farther from the point `from` than `was`, a truth — a
 *   cord tight from `from` to `was` reaches it. `want` "same": whether both are equally far from
 *   `from`, a truth. `want` "where" takes `on`, two letters, in place of `from`: how many squares
 *   from the first of them lies the point of the line through the two that is equally far from
 *   `was` and `now`, a number. Refused where no point or every point of the line is, or the distance
 *   is no whole number.
 * - `image`: the lettered point that is the mirror image of the point `of` in the line through the
 *   two points `over`, its letter, a text. Refused where `of` lies on that line; no answer where no
 *   letter stands at the image.
 * - `shortest-touch`: how long the shortest way is from the point `start` to a point of the segment
 *   `over`, two letters, and on to the point `end`, in squares, a number. Refused where the two do
 *   not lie on one side of the line, both off it; where the straight way to the image of `end`
 *   misses the segment; or where it is no whole number.
 * - `ball`: a ball leaves a corner of a table of squares along the diagonals of the squares, and
 *   bounces off the sides until it comes to a corner. The table is the scene's one shape, a
 *   rectangle along the lines of the paper whose four corners have letters, and `start` is the
 *   letter of the corner; or, with no scene and no `start`, givens.table, [across, down]. Each side
 *   is 2 to 100 squares. `want` "hits": how many times the ball bounces, the last corner not
 *   counted, a number; "squares": how many squares it crosses, none of them twice, a number; "corner", with a scene alone: the letter of the corner it comes to, a text.
 *
 * Nothing is searched. Every question of a scene but ball reads every point, line, shape and mark of
 * it but an angle marked "?"; ball reads the table alone.
 */
export type MirrorQuestion =
  | { ask: "same-far"; was: string; now: string; want: "reaches" | "same"; from: string }
  | { ask: "same-far"; was: string; now: string; want: "where"; on: [string, string] }
  | { ask: "image"; of: string; over: [string, string] }
  | { ask: "shortest-touch"; start: string; end: string; over: [string, string] }
  | { ask: "ball"; want: "hits" | "squares" | "corner"; start?: string };

/** What the statement adds for ball with no scene: the squares of the table, across and down. */
export type MirrorGivens = { table?: [number, number] };

const members = {
  "same-far": ["from", "on", "was", "now", "want"],
  image: ["of", "over"],
  "shortest-touch": ["start", "end", "over"],
  ball: ["start", "want"],
} as const;

const wants = ["reaches", "same", "where"] as const;
const ballWants = ["hits", "squares", "corner"] as const;
const leastSide = 2;
const mostSide = 100;

/** A way in whole squares: across to the right, and down. */
type Step = readonly [number, number];
const dot = (u: Step, v: Step) => u[0] * v[0] + u[1] * v[1];
const cross = (u: Step, v: Step) => u[0] * v[1] - u[1] * v[0];

/** wholeRoot is the whole number whose square is top ÷ bottom, if there is one. */
function wholeRoot(top: number, bottom: number): number | undefined {
  const root = Math.round(Math.sqrt(top / bottom));
  return root * root * bottom === top ? root : undefined;
}

/** pointsOf reads the letters a question names: each member one point, no two the same, and on and over two points of a line. */
function pointsOf(q: Obj, names: readonly string[], fig: Figure, problems: Problems): void {
  const known = (value: unknown, path: string): boolean => {
    if (typeof value === "string" && lettered.test(value) && fig.at.has(value)) return true;
    problems.push(`${path}: must name a lettered point of the figure`);
    return false;
  };
  const seen = new Map<unknown, string>();
  for (const name of names) {
    const path = `question.${name}`;
    const value = q[name];
    if (name !== "on" && name !== "over") {
      if (!known(value, path)) continue;
      if (seen.has(value)) problems.push(`${path}: ${String(value)} is ${seen.get(value)} already`);
      seen.set(value, path);
      continue;
    }
    const both = list(value, path, problems, 2, 2);
    const named = both.map((v, i) => known(v, `${path}[${i}]`));
    if (named.every(Boolean) && both.length === 2 && both[0] === both[1])
      problems.push(`${path}: must name two different points`);
  }
}

/** Found is an answer, or why there is none that can be given. */
type Found = { number: number } | { why: string };

/** whereOn is how far from a, along the line a to b, lies the point equally far from p and q. */
function whereOn(fig: Figure, [a, b]: readonly [string, string], p: string, q: string): Found {
  // a + t·u is as far from p as from q where 2t·u·(q − p) = |q − a|² − |p − a|².
  const u = stepOf(fig, a, b);
  const along = 2 * dot(u, stepOf(fig, p, q));
  const more = squareOf(fig, a, q) - squareOf(fig, a, p);
  if (along === 0)
    return {
      why: `${more === 0 ? "every point" : "no point"} of the line ${a}${b} is equally far from ${p} and ${q}`,
    };
  const far = wholeRoot(more * more * dot(u, u), along * along);
  return far === undefined
    ? {
        why: `the point of ${a}${b} equally far from ${p} and ${q} lies no whole number of squares from ${a}`,
      }
    : { number: far };
}

/** imageOf is where the mirror image of a point in the line a to b stands, in squares, each number over the same whole one. */
function imageOf(fig: Figure, p: string, [a, b]: readonly [string, string]) {
  const u = stepOf(fig, a, b);
  const v = stepOf(fig, a, p);
  const at = fig.at.get(a)!;
  const over = dot(u, u);
  const twice = 2 * dot(u, v);
  return {
    x: at.x * over + twice * u[0] - v[0] * over,
    y: at.y * over + twice * u[1] - v[1] * over,
    over,
  };
}

/** touchOf is the shortest way from s to a point of the segment a to b and on to e. */
function touchOf(fig: Figure, s: string, e: string, over: readonly [string, string]): Found {
  const [a, b] = over;
  const u = stepOf(fig, a, b);
  const [high, low] = [cross(u, stepOf(fig, a, s)), cross(u, stepOf(fig, a, e))];
  if (high * low <= 0)
    return { why: `${s} and ${e} must lie on one side of the line ${a}${b}, both off it` };
  // The straight way to the image cuts the line where the two heights part the way between the feet.
  const [from, to] = [dot(u, stepOf(fig, a, s)), dot(u, stepOf(fig, a, e))];
  const foot = Math.sign(high) * (from * low + to * high);
  if (foot < 0 || foot > dot(u, u) * Math.abs(high + low))
    return { why: `the shortest way by the line ${a}${b} touches it off the segment` };
  const image = imageOf(fig, e, over);
  const at = fig.at.get(s)!;
  const [x, y] = [image.x - at.x * image.over, image.y - at.y * image.over];
  const long = wholeRoot(x * x + y * y, image.over * image.over);
  return long === undefined
    ? { why: "the shortest way is no whole number of squares long" }
    : { number: long };
}

/** The table of a scene: the letters of its corners, going round, and its sides in squares. */
function tableOf(
  s: AnglesScene,
  fig: Figure,
  problems: Problems,
): { corners: string[]; across: number; down: number } | undefined {
  const corners = fig.shapes[0]?.names ?? [];
  const ways = corners.map((p, k) => stepOf(fig, p, corners[(k + 1) % corners.length]!));
  const upright = ways.every(([x, y], k) =>
    (k % 2 === 0) === (ways[0]![1] === 0) ? y === 0 : x === 0,
  );
  if (s.shapes?.length !== 1 || corners.length !== 4 || !upright) {
    problems.push(
      "shapes: ball needs one shape, a rectangle along the lines of the paper, its table",
    );
    return undefined;
  }
  if (corners.some((p) => !lettered.test(p))) {
    problems.push("shapes[0]: every corner of the table needs a letter");
    return undefined;
  }
  const side = (k: 0 | 1) => Math.max(...ways.map((w) => Math.abs(w[k])));
  const [across, down] = [side(0), side(1)];
  if (Math.min(across, down) < leastSide) {
    problems.push(`shapes[0]: the table must be at least ${leastSide} squares across and down`);
    return undefined;
  }
  return { corners, across, down };
}

const common = (a: number, b: number): number => (b === 0 ? a : common(b, a % b));

function checkBall(q: Obj, givens: unknown, scene: AnglesScene | undefined, problems: Problems) {
  oneOf(q.want, ballWants, "question.want", problems);
  if (scene) {
    noGivens(givens, problems, "ball with a scene");
    const table = tableOf(scene, figureOf(scene as unknown as Obj, [])!, problems);
    if (table && !table.corners.includes(q.start as string))
      problems.push(
        `question.start: must be the letter of a corner of the table: ${table.corners.join(", ")}`,
      );
    return;
  }
  if (q.want === "corner")
    problems.push("question.want: corner names a corner by its letter, which needs a scene");
  if (q.start !== undefined)
    problems.push("question.start: a table with no scene has no letters; leave it out");
  if (!isObj(givens)) {
    problems.push("givens.table: must be [across, down], the squares of the table");
    return;
  }
  only(givens, ["table"], "givens", problems, "the givens of ball");
  const sides = list(givens.table, "givens.table", problems, 2, 2);
  sides.forEach((v, i) => {
    int(v, `givens.table[${i}]`, problems, leastSide, mostSide);
  });
}

/** foundOf works out a question whose answer is a number that may not be there; undefined for any other. */
function foundOf(fig: Figure, q: MirrorQuestion): Found | undefined {
  if (q.ask === "same-far" && q.want === "where") return whereOn(fig, q.on, q.was, q.now);
  if (q.ask === "shortest-touch") return touchOf(fig, q.start, q.end, q.over);
  return undefined;
}

function check(question: unknown, givens: unknown, scene: AnglesScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (scene && scene.grid !== true) {
    problems.push("scene.grid: the solver mirror reads a figure on squared paper; set grid");
    return problems;
  }
  if (ask === "ball") {
    checkBall(q, givens, scene, problems);
    return problems;
  }
  noGivens(givens, problems, ask);
  if (!scene) {
    sceneless(ask, "a figure of angles on squared paper", problems);
    return problems;
  }
  const fig = figureOf(scene as unknown as Obj, [])!;
  if (ask === "same-far") {
    oneOf(q.want, wants, "question.want", problems);
    if (problems.length > 0) return problems;
    const [takes, leaves] = q.want === "where" ? ["on", "from"] : ["from", "on"];
    if (q[leaves!] !== undefined)
      problems.push(`question.${leaves}: ${String(q.want)} takes ${takes} in place of it`);
    pointsOf(q, ["was", "now", takes!], fig, problems);
  } else pointsOf(q, members[ask], fig, problems);
  if (problems.length > 0) return problems;
  const asked = q as MirrorQuestion;
  if (
    asked.ask === "image" &&
    cross(stepOf(fig, ...asked.over), stepOf(fig, asked.over[0], asked.of)) === 0
  )
    problems.push(`question.of: ${asked.of} lies on the line ${asked.over.join("")} itself`);
  const found = foundOf(fig, asked);
  if (found && "why" in found) problems.push(`question.ask: ${found.why}`);
  return problems;
}

/** The facts of a figure on squared paper: each lettered point, line, shape, pair of equal segments and mark. */
function facts(s: AnglesScene): string[] {
  const at = (name: string, xs: readonly unknown[] | undefined) =>
    (xs ?? []).map((_, i) => `${name}[${i}]`);
  return [
    ...Object.keys(s.points)
      .filter((p) => lettered.test(p))
      .map((p) => `points.${p}`),
    ...at("lines", s.lines),
    ...at("shapes", s.shapes),
    ...at("equal", s.equal),
    ...at("angles", s.angles),
  ];
}

function solveBall(
  scene: AnglesScene | undefined,
  q: MirrorQuestion & { ask: "ball" },
  givens: MirrorGivens | undefined,
): Proof {
  const table = scene && tableOf(scene, figureOf(scene as unknown as Obj, [])!, []);
  const [across, down] = table ? [table.across, table.down] : givens!.table!;
  const reads = table ? ["shapes[0]", ...table.corners.map((p) => `points.${p}`)] : [];
  const g = common(across, down);
  // In the tables unfolded side by side the ball rolls straight to the first corner on its diagonal.
  const [wide, high] = [down / g, across / g];
  if (q.want === "squares") return solved({ number: across * wide }, reads);
  if (q.want === "hits") return solved({ number: wide + high - 2 }, reads);
  const at = table!.corners.indexOf(q.start!);
  const beside = (k: number) => table!.corners[(at + k) % 4]!;
  if (wide % 2 === 1 && high % 2 === 1) return solved({ text: beside(2) }, reads);
  const fig = figureOf(scene as unknown as Obj, [])!;
  const flat = stepOf(fig, q.start!, beside(1))[1] === 0;
  // An odd number of tables one way ends on the other side that way.
  return solved({ text: beside((wide % 2 === 1) === flat ? 1 : 3) }, reads);
}

function solve(
  scene: AnglesScene | undefined,
  question: MirrorQuestion,
  givens: MirrorGivens | undefined,
): Proof {
  if (question.ask === "ball") return solveBall(scene, question, givens);
  if (!scene) return noScene;
  const fig = figureOf(scene as unknown as Obj, [])!;
  const asks = (scene.angles ?? []).flatMap((m, i) => (m.label === "?" ? [`angles[${i}]`] : []));
  const reads = facts(scene).filter((f) => !asks.includes(f));
  const found = foundOf(fig, question);
  if (found) return "why" in found ? unsolved(found.why, reads) : solved(found, reads);
  if (question.ask === "image") {
    const { x, y, over } = imageOf(fig, question.of, question.over);
    const there = [...fig.at].find(
      ([name, p]) => lettered.test(name) && p.x * over === x && p.y * over === y,
    );
    return there
      ? solved({ text: there[0] }, reads)
      : unsolved(`no lettered point stands at the mirror image of ${question.of}`, reads);
  }
  const { from, was, now, want } = question as MirrorQuestion & { ask: "same-far"; from: string };
  const [before, after] = [squareOf(fig, from, was), squareOf(fig, from, now)];
  return solved({ truth: want === "same" ? after === before : after <= before }, reads);
}

/** mirrorSolver answers the questions of MirrorQuestion about mirror images on squared paper and a ball on a table. */
export const mirrorSolver: Solver<AnglesScene, MirrorQuestion, MirrorGivens | undefined> = {
  name: "mirror",
  kinds: ["angles"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
