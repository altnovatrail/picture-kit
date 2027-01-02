import { placeIndex, wayOf } from "../kinds/motion.ts";
import {
  abs,
  add,
  cmp,
  div,
  mul,
  neg,
  type Q,
  q,
  same,
  sign,
  sub,
  write,
  zero,
} from "../kinds/motion-parts.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { listOf } from "../words.ts";
import {
  type AnyMotion,
  type Found,
  isHills,
  numberAnswer,
  readGivens,
  readsUntold,
  readUntold,
  together,
  wholes,
} from "./motion-parts.ts";
import { type Proof, unsolved } from "./proof.ts";

/**
 * The questions of a road that tells no speed, no distance or no hill, where what the statement tells
 * is enough. Every number is in the givens, whole and from 1 to 10000 but where it says another
 * thing, in the units of the statement; what is worked out is exact, and an answer no decimal writes
 * is not proved. Each answers a number. The task has no scene, or one that shows none of the numbers:
 * `hills` reads a scene of hills, the others one of movers on a road with rate "untold", with no clock,
 * no start and no turns, of which they read the movers, where they set off and which way.
 *
 * - `hills`: there and back over hills whose lengths nobody tells. Givens: `up` and `down`, how far
 *   one goes in a unit of time uphill and downhill, up the less; `level`, the same on the level, where
 *   the road has level pieces and only then; and one or two of `there`, `back`, `both` — how long
 *   the way there takes, the way back, the two together —, `later`, how much longer the way back takes
 *   than the way there, and `length`, how long the road is one way. With want "length", how long the
 *   road is one way; with "time", how long there and back takes; with "up-there", how much of the
 *   road goes up on the way there; with "more-down", how much more of it goes down than up then, 0 or
 *   more. Refused: what the givens tell already, givens that contradict one another or the scene, and
 *   what does not follow. So length and time follow from each other, but with level pieces only where a
 *   level piece costs as much time as half of it up and half of it down; up-there needs the time both
 *   ways, or the length, and what parts there from back, and no level piece; more-down what parts there
 *   from back alone, whatever level is.
 * - `usual-day`: a car is every day at a place at the moment somebody comes there, and takes them home
 *   at once; today they come earlier, walk along its road and meet it, and it turns there. Givens, in
 *   minutes: `late`, 0 to 10000, how much later than usual the car sets off, 0 when left out; and of
 *   `early`, 0 to 10000, how much earlier than usual they are at the place, `walk`, how long they
 *   walk, and `home`, -10000 to 10000, how much earlier than usual they are home, below 0 for later,
 *   the two that are not asked. With want "walk", "early" or "home", that one; with "meet", m, how long
 *   before its usual end the car turns, for which home alone is enough; with "times", how many times as
 *   fast as the walkers the car is, walk / m. Twice m is late + home, and walk is early + late - m.
 *   Refused: m, a walk or an early of less than it can be, givens that contradict one another. The
 *   scene is two movers that go towards each other.
 * - `share-a-ride`: two or three people or groups, and one thing that carries one of them at a time,
 *   all from one place to another. Givens: `way`, how long the way is; `walk`, a list of how far each
 *   walks in a unit of time, in the order in which they ride; `ride`, how far one rides in it, more than
 *   any walks. Each rides once, leaves the thing by the road for the next and walks on; or with `back`,
 *   true, a driver brings it back for the second of two who walk equally fast. With want "time", the
 *   least time until all are there; with "ride", how far `of`, 0 for the one who rides first, rides
 *   then; with "lies", how long the thing lies by the road, of two people without `back`. All get there
 *   together. Refused: three of whom one would be there early though never riding. The scene is movers
 *   that go one way from one place.
 * - `ways-while`: how far `of` goes while another goes a told way, each at a steady speed. Givens:
 *   `pairs`, one to three {"of": ["Ravi", "Sofi"], "go": [200, 160]}, how far two go in the same time;
 *   and `while`, {"of": "Ravi", "goes": 240}. `of` and every name of the givens is a text, with a
 *   scene the label of a mover. With `left`, 1 to 10000, the answer is what is left of so long a way.
 *   Any chain of pairs ties the two; not proved where none does, where pairs contradict each other,
 *   or where the way is longer than `left`. Refused: two pairs of the same two, and without `left` a
 *   pair that tells the way asked as it stands.
 */
export type MotionRoadQuestion =
  | { ask: "hills"; want: "length" | "time" | "up-there" | "more-down" }
  | { ask: "usual-day"; want: "walk" | "early" | "home" | "meet" | "times" }
  | { ask: "share-a-ride"; want: "time" | "lies" }
  | { ask: "share-a-ride"; want: "ride"; of: number }
  | { ask: "ways-while"; of: string; left?: number };

/** What hills tells: how fast one goes, and one or two of five things. */
export type HillsGivens = {
  up: number;
  down: number;
  level?: number;
  there?: number;
  back?: number;
  both?: number;
  later?: number;
  length?: number;
};
export type UsualDayGivens = { early?: number; late?: number; home?: number; walk?: number };
export type ShareGivens = { way: number; walk: number[]; ride: number; back?: true };
export type WaysGivens = {
  pairs: { of: [string, string]; go: [number, number] }[];
  while: { of: string; goes: number };
};
export type MotionRoadGivens = HillsGivens | UsualDayGivens | ShareGivens | WaysGivens;

export const roadMembers = {
  hills: ["want"],
  "usual-day": ["want"],
  "share-a-ride": ["want", "of"],
  "ways-while": ["of", "left"],
} as const;
type Ask = keyof typeof roadMembers;

export function asksRoad(ask: unknown): ask is Ask {
  return typeof ask === "string" && Object.hasOwn(roadMembers, ask);
}

const nameMost = 12;
const inverse = (a: Q): Q => div(q(1), a);

// --- hills ------------------------------------------------------------------------------------

const hillWants = ["length", "time", "up-there", "more-down"] as const;
type HillWant = (typeof hillWants)[number];
const hillTold = ["there", "back", "both", "later", "length"] as const;

/** ways is how long the two ways take together and how much longer the way back does, if it follows. */
function ways(g: HillsGivens, both: Q | undefined): { both?: Q; later?: Q } {
  const of = (x: number | undefined) => (x === undefined ? undefined : q(x));
  const [there, back, later] = [of(g.there), of(g.back), of(g.later)];
  const twice = (x: Q) => add(x, x);
  if (there && back) return { both: add(there, back), later: sub(back, there) };
  const one = there ?? back;
  if (!one) return { ...(both ? { both } : {}), ...(later ? { later } : {}) };
  const way = q(there ? 1 : -1);
  if (both) return { both, later: mul(way, sub(both, twice(one))) };
  return later ? { both: add(twice(one), mul(way, later)), later } : {};
}

/**
 * hillsOf finds what is asked of the hills. In a unit up and down together cost h, and k is how much
 * more of it up costs than down: both ways the whole road costs h for each unit, if a level one does
 * too, and the way back is longer by k for each unit more that goes down than up.
 */
function hillsOf(g: HillsGivens, want: HillWant, hills?: readonly string[]): Found {
  const [up, down] = [inverse(q(g.up)), inverse(q(g.down))];
  const [h, k] = [add(up, down), sub(up, down)];
  const level = g.level === undefined ? undefined : div(q(2), q(g.level));
  const fits = level === undefined || same(level, h);
  const whole = g.length !== undefined && fits ? mul(q(g.length), h) : undefined;
  if (whole && g.both !== undefined && !same(whole, q(g.both)))
    return `givens.both: a way of ${g.length} there and back takes ${write(whole)}, not ${g.both}`;
  const { both, later } = ways(g, g.both === undefined ? whole : q(g.both));
  const more = later && div(later, k);
  const most = g.length === undefined ? both && div(both, h) : q(g.length);
  const odd = contradiction(more, most, level !== undefined, hills);
  if (odd) return odd;
  if (want === "more-down") {
    if (!more) return open("how much longer the way back takes");
    if (sign(more) < 0) return "question.want: on the way there more of the road goes up than down";
    return more;
  }
  if (want === "up-there" && level !== undefined)
    return "question.want: how much is level nobody tells, so how much goes up does not follow";
  if (!fits && (want === "length" || !both))
    return `givens.level: a unit of level road costs ${write(level)} there and back and one of hills ${write(h)}, so the time and the length do not tell each other`;
  if (!both) return open("how long there and back takes");
  if (want === "time") return both;
  const length = div(both, h);
  if (want === "length") return length;
  if (!more) return open("how much longer the way back takes");
  return div(sub(length, more), q(2));
}

const open = (what: string) => `givens: do not tell ${what}, which the question needs`;

/**
 * contradiction says why no road fits what is told: more is how much more of it goes down than up,
 * most how long it is, or would be if it cost what its hills do: its hills are not longer.
 */
function contradiction(
  more: Q | undefined,
  most: Q | undefined,
  level: boolean,
  hills: readonly string[] | undefined,
): string | undefined {
  if (most && sign(most) <= 0) return "givens: the times leave none for the way there, or back";
  if (!more) return undefined;
  const steep = most && cmp(abs(more), most);
  if (steep !== undefined && (steep > 0 || (steep === 0 && (level || hills))))
    return "givens: the way back differs from the way there by more than any such hills make it";
  if (hills && !hills.includes("down") && sign(more) >= 0)
    return "givens: the way back takes no less, and on the way there the road never goes down";
  if (hills && !hills.includes("up") && sign(more) <= 0)
    return "givens: the way back takes no longer, and on the way there the road never goes up";
  return undefined;
}

function checkHills(
  want: unknown,
  givens: unknown,
  scene: AnyMotion | undefined,
  problems: Problems,
) {
  const wanted = oneOf(want, hillWants, "question.want", problems);
  const g = readGivens(
    givens,
    ["up", "down", "level", ...hillTold],
    "hills",
    '{"up": 3, "down": 6, "both": 8}',
    problems,
  );
  if (!g) return;
  for (const key of ["up", "down"]) int(g[key], `givens.${key}`, problems, 1, largestNumber);
  wholes(g, ["level", ...hillTold], problems);
  const told = hillTold.filter((key) => g[key] !== undefined);
  if (told.length < 1 || told.length > 2)
    problems.push(`givens: give one or two of ${listOf(hillTold)}`);
  const asked = wanted === "time" ? "both" : wanted;
  if (g[asked] !== undefined) problems.push(`givens.${asked}: is what is asked; leave it out`);
  if (scene && !isHills(scene))
    problems.push("hills: the question reads a road of hills, and the scene shows movers");
  const hills = scene && isHills(scene) ? scene.hills : undefined;
  if (hills && hills.includes("level") !== (g.level !== undefined))
    problems.push(
      g.level === undefined
        ? "givens.level: the road has level pieces; tell how far one goes there in a unit of time"
        : "givens.level: no piece of the road is level; leave it out",
    );
  if (problems.length > 0) return;
  if ((g.up as number) >= (g.down as number)) {
    problems.push("givens.up: must be less than down, for one goes slower uphill");
    return;
  }
  const found = hillsOf(g as HillsGivens, wanted, hills);
  if (typeof found === "string") problems.push(found);
}

// --- a usual day and this one -----------------------------------------------------------------

const dayWants = ["walk", "early", "home", "meet", "times"] as const;
type Day = Record<(typeof dayWants)[number], Q>;

/** dayOf finds all that parts this day from a usual one: 2 meet = late + home, walk = early + late - meet. */
function dayOf(g: UsualDayGivens, want: string): Day | string {
  const late = q(g.late ?? 0);
  const of = (x: number | undefined) => (x === undefined ? undefined : q(x));
  const [early, home, walk] = [of(g.early), of(g.home), of(g.walk)];
  const meet = home
    ? div(add(late, home), q(2))
    : early && walk
      ? sub(add(early, late), walk)
      : undefined;
  if (!meet) return `givens: do not tell ${want}; give two of early, home and walk`;
  if (sign(meet) <= 0)
    return `givens: the car would turn ${write(neg(meet))} minutes after its usual end, not before it`;
  const day = {
    meet,
    home: sub(add(meet, meet), late),
    early: early ?? (walk ? sub(add(walk, meet), late) : undefined),
    walk: walk ?? (early ? sub(add(early, late), meet) : undefined),
  };
  if (!day.early || !day.walk) {
    if (want !== "meet") return `givens: do not tell ${want}; give one of early and walk too`;
    return { ...day, early: zero, walk: zero, times: zero };
  }
  if (!same(add(day.walk, meet), add(day.early, late)))
    return `givens.walk: they walk ${write(sub(add(day.early, late), meet))} minutes by the others, not ${g.walk}`;
  if (sign(day.walk) <= 0) return "givens: the car meets them before they set off to walk";
  if (sign(day.early) < 0)
    return "givens: they would be at the place later than usual, not earlier";
  return { ...(day as Omit<Day, "times">), times: div(day.walk, meet) };
}

function checkDay(
  want: unknown,
  givens: unknown,
  scene: AnyMotion | undefined,
  problems: Problems,
) {
  const wanted = oneOf(want, dayWants, "question.want", problems);
  const own = ["early", "late", "home", "walk"];
  const g = readGivens(givens, own, "usual-day", '{"early": 40, "home": 10}', problems);
  const s = scene && readUntold(scene, "usual-day", ["road"], problems);
  if (s) {
    const [a, b] = s.movers;
    const towards = (x: typeof a, y: typeof a) =>
      (placeIndex(s, y!.from) - placeIndex(s, x!.from)) * wayOf(x!.way) > 0;
    if (s.movers.length !== 2 || !towards(a, b) || !towards(b, a))
      problems.push(
        "movers: usual-day is of two, the car and who walks, that go towards each other",
      );
  }
  if (!g) return;
  wholes(g, ["early", "late"], problems, 0);
  wholes(g, ["home"], problems, -largestNumber);
  wholes(g, ["walk"], problems);
  if (g[wanted] !== undefined) problems.push(`givens.${wanted}: is what is asked; leave it out`);
  if (problems.length > 0) return;
  const day = dayOf(g as UsualDayGivens, wanted);
  if (typeof day === "string") problems.push(day);
}

// --- one ride for two or three ----------------------------------------------------------------

type Share = { time: Q; rides: Q[] };

/**
 * shareOf finds the least time. Whoever goes d of the way w by riding and the rest at a walk v takes
 * (w - d) / v + d / r at the least, less for a longer d, and what the thing carries them forward is w in
 * all at the most, for it never comes back: so nobody is faster than when all take one time and the
 * rides fill the way. A driver who brings it back goes d, back over 2 d - w, and d again.
 */
function shareOf({ way, walk, ride, back }: ShareGivens): Share | string {
  const [w, r] = [q(way), q(ride)];
  const walks = walk.map((v) => q(v));
  if (back) {
    const v = walks[0]!;
    const d = div(mul(w, add(v, r)), add(mul(q(3), v), r));
    return { time: add(div(sub(w, d), v), div(d, r)), rides: [d, d] };
  }
  // A unit ridden saves 1/v - 1/r; of who saves it, each has to ride (w / v - time) / (1/v - 1/r).
  const saves = walks.map((v) => inverse(sub(inverse(v), inverse(r))));
  const sum = (of: readonly Q[]) => of.reduce((a, b) => add(a, b), zero);
  const time = div(sub(sum(walks.map((v, i) => mul(div(w, v), saves[i]!))), w), sum(saves));
  const rides = walks.map((v, i) => mul(sub(div(w, v), time), saves[i]!));
  const early = rides.findIndex((d) => sign(d) < 0);
  if (early >= 0)
    return `givens.walk[${early}]: is there before the others with no ride at all, so they do not share it alike`;
  // Nobody waits for the thing: who leaves it walks on, is there no later than who comes for it to
  // ride, and so has left it before.
  return { time, rides };
}

function checkShare(qq: Obj, givens: unknown, scene: AnyMotion | undefined, problems: Problems) {
  const want = oneOf(qq.want, ["time", "ride", "lies"], "question.want", problems);
  const example = '{"way": 12, "walk": [4, 4], "ride": 12}';
  const own = ["way", "walk", "ride", "back"];
  const g = readGivens(givens, own, "share-a-ride", example, problems);
  const s = scene && readUntold(scene, "share-a-ride", ["road"], problems);
  if (s) {
    together(s, "share-a-ride", problems);
    if (new Set(s.movers.map((m) => m.way)).size > 1)
      problems.push("movers: share-a-ride is of movers that all go one way");
  }
  if (!g) return;
  const before = problems.length;
  for (const key of ["way", "ride"]) int(g[key], `givens.${key}`, problems, 1, largestNumber);
  const walk = list(g.walk, "givens.walk", problems, 2, 3);
  walk.forEach((v, i) => {
    int(v, `givens.walk[${i}]`, problems, 1, largestNumber);
  });
  if (want === "ride") int(qq.of, "question.of", problems, 0, Math.max(0, walk.length - 1));
  else if (qq.of !== undefined) problems.push('question.of: only want "ride" is of one of them');
  if (g.back !== undefined && g.back !== true)
    problems.push("givens.back: must be true, or left out");
  if (problems.length > before) return;
  if (walk.some((v) => (v as number) >= (g.ride as number)))
    problems.push("givens.ride: must be more than any of them walks");
  if (g.back && (walk.length !== 2 || walk[0] !== walk[1]))
    problems.push("givens.back: a driver comes back for the second of two who walk equally fast");
  if (want === "lies" && (g.back || walk.length !== 2))
    problems.push("question.want: lies asks of two people who leave the thing by the road once");
  if (problems.length > before) return;
  const found = shareOf(g as ShareGivens);
  if (typeof found === "string") problems.push(found);
}

// --- ways in the same time --------------------------------------------------------------------

function nameIn(
  value: unknown,
  path: string,
  scene: string[] | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  const name = text(value, path, problems, nameMost);
  if (problems.length === before && scene && !scene.includes(name))
    problems.push(`${path}: no mover of the scene is labelled ${name}`);
}

function checkWays(qq: Obj, givens: unknown, scene: AnyMotion | undefined, problems: Problems) {
  const example =
    '{"pairs": [{"of": ["Ravi", "Sofi"], "go": [200, 160]}], "while": {"of": "Ravi", "goes": 240}}';
  const s = scene && readUntold(scene, "ways-while", ["road", "ring"], problems);
  const names = s?.movers.map((m) => m.label ?? "");
  nameIn(qq.of, "question.of", names, problems);
  if (qq.left !== undefined) int(qq.left, "question.left", problems, 1, largestNumber);
  const g = readGivens(givens, ["pairs", "while"], "ways-while", example, problems);
  if (!g) return;
  list(g.pairs, "givens.pairs", problems, 1, 3).forEach((pair, i) => {
    const path = `givens.pairs[${i}]`;
    if (!isObj(pair)) {
      problems.push(`${path}: must be two and how far they go, as in ${example}`);
      return;
    }
    only(pair, ["of", "go"], path, problems, "a pair");
    const of = list(pair.of, `${path}.of`, problems, 2, 2);
    of.forEach((name, j) => {
      nameIn(name, `${path}.of[${j}]`, names, problems);
    });
    if (of.length === 2 && of[0] === of[1]) problems.push(`${path}.of: names one twice`);
    list(pair.go, `${path}.go`, problems, 2, 2).forEach((far, j) => {
      int(far, `${path}.go[${j}]`, problems, 1, largestNumber);
    });
  });
  const told = g.while;
  if (!isObj(told)) {
    problems.push(`givens.while: must say how far one goes, as in ${example}`);
    return;
  }
  only(told, ["of", "goes"], "givens.while", problems, "while");
  nameIn(told.of, "givens.while.of", names, problems);
  int(told.goes, "givens.while.goes", problems, 1, largestNumber);
  if (told.of === qq.of) problems.push("givens.while.of: is the one whose way is asked");
  if (problems.length === 0) checkPairs(qq, givens as WaysGivens, problems);
}

/** checkPairs refuses a pair that tells nothing more, or that tells what is asked with no work left. */
function checkPairs(qq: Obj, { pairs, while: told }: WaysGivens, problems: Problems): void {
  pairs.forEach(({ of, go }, i) => {
    const before = pairs.slice(0, i).findIndex((p) => p.of.every((name) => of.includes(name)));
    if (before >= 0) problems.push(`givens.pairs[${i}]: is of the same two as pairs[${before}]`);
    const at = of.indexOf(told.of);
    if (qq.left === undefined && go[at] === told.goes && of[1 - at] === qq.of)
      problems.push(`givens.pairs[${i}]: tells the answer as it stands`);
  });
}

/** speedsOf gives each one a speed, those of one chain of pairs beside each other, or says what contradicts. */
function speedsOf(pairs: WaysGivens["pairs"]): Map<string, { chain: number; speed: Q }> | string {
  const speeds = new Map<string, { chain: number; speed: Q }>();
  const rest = [...pairs];
  for (let chain = 0; rest.length > 0; chain++) {
    speeds.set(rest[0]!.of[0], { chain, speed: q(rest[0]!.go[0]) });
    for (;;) {
      const at = rest.findIndex((p) => p.of.some((name) => speeds.has(name)));
      if (at < 0) break;
      const [{ of, go }] = rest.splice(at, 1) as [WaysGivens["pairs"][0]];
      const one = speeds.get(of[0]);
      const two = speeds.get(of[1]);
      const other = one
        ? div(mul(one.speed, q(go[1])), q(go[0]))
        : div(mul(two!.speed, q(go[0])), q(go[1]));
      if (one && two && !same(other, two.speed))
        return `the pairs contradict each other on ${of[0]} and ${of[1]}`;
      if (!one) speeds.set(of[0], { chain, speed: other });
      if (!two) speeds.set(of[1], { chain, speed: other });
    }
  }
  return speeds;
}

function solveWays(
  question: Extract<MotionRoadQuestion, { ask: "ways-while" }>,
  g: WaysGivens,
): Found {
  const speeds = speedsOf(g.pairs);
  if (typeof speeds === "string") return speeds;
  const [own, other] = [speeds.get(question.of), speeds.get(g.while.of)];
  if (own?.chain !== other?.chain || !own || !other)
    return `no chain of pairs ties ${question.of} to ${g.while.of}`;
  const goes = div(mul(q(g.while.goes), own.speed), other.speed);
  if (question.left === undefined) return goes;
  const left = sub(q(question.left), goes);
  if (sign(left) < 0) return `${question.of} goes ${write(goes)}, more than ${question.left}`;
  return left;
}

// --- the questions ----------------------------------------------------------------------------

/** checkRoad refuses what a question of MotionRoadQuestion cannot read, or that the givens do not tell. */
export function checkRoad(
  qq: Obj,
  ask: Ask,
  givens: unknown,
  scene: AnyMotion | undefined,
  problems: Problems,
): void {
  if (ask === "hills") checkHills(qq.want, givens, scene, problems);
  else if (ask === "usual-day") checkDay(qq.want, givens, scene, problems);
  else if (ask === "share-a-ride") checkShare(qq, givens, scene, problems);
  else checkWays(qq, givens, scene, problems);
}

export function solveRoad(
  scene: AnyMotion | undefined,
  question: MotionRoadQuestion,
  givens: MotionRoadGivens,
): Proof {
  const reads = readsUntold(scene);
  const answer = (found: Found) =>
    typeof found === "string" ? unsolved(found, reads) : numberAnswer(found, "", reads);
  switch (question.ask) {
    case "hills": {
      const hills = scene && isHills(scene) ? scene.hills : undefined;
      return answer(hillsOf(givens as HillsGivens, question.want, hills));
    }
    case "usual-day":
      return answer((dayOf(givens as UsualDayGivens, question.want) as Day)[question.want]);
    case "share-a-ride": {
      const g = givens as ShareGivens;
      const { time, rides } = shareOf(g) as Share;
      if (question.want === "time") return answer(time);
      if (question.want === "ride") return answer(rides[question.of]!);
      return answer(sub(div(rides[0]!, q(g.walk[1]!)), div(rides[0]!, q(g.ride))));
    }
    default: {
      const named = [question.of, ...(givens as WaysGivens).pairs.flatMap((p) => p.of)];
      const movers = scene && !isHills(scene) ? scene.movers : [];
      // Who is in no pair is a mover the question does not need.
      const idle = movers.flatMap((m, i) => (named.includes(m.label!) ? [] : [`movers[${i}]`]));
      const found = solveWays(question, givens as WaysGivens);
      const own = reads.filter((r) => !idle.includes(r));
      return typeof found === "string" ? unsolved(found, own) : numberAnswer(found, "", own);
    }
  }
}
