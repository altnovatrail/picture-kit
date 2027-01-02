import {
  add,
  decimal,
  div,
  isZero,
  mul,
  one,
  type Rat,
  rat,
  sayRat,
  sub,
  toNumber,
  zero,
} from "../kinds/exact.ts";
import { crossing, inside } from "../kinds/plane-parts.ts";
import {
  type Amount,
  addAmount,
  amountOf,
  areaOf,
  cross,
  dotF,
  type F,
  type Figure,
  fAdd,
  fDiv,
  fIsZero,
  floatOf,
  fMul,
  fNumber,
  fOf,
  fSame,
  fScale,
  fSign,
  fSub,
  fZero,
  length2,
  nearTurn,
  onSegment,
  type Piece,
  type Pt,
  ptOf,
  ptSame,
  ptSub,
  ratSqrt,
  settled,
  sqrtF,
  swept,
  turnOf,
  wayOf,
  wholeTurn,
} from "../kinds/shade-parts.ts";
import { list, type Obj, oneOf, type Problems } from "../read.ts";
import { asDrawn, lengthOf, type Measure, type Scale, type Term, termsOf } from "./shade-size.ts";

// What moves in a figure that is drawn to scale, and the trace it leaves: a way of straight pieces
// and arcs, a wheel that rolls round something, a rope that winds round a shape, a shape that turns
// about a point.

/** pointsOf reads a list of different named points of the figure. */
export function pointsOf(
  fig: Figure,
  value: unknown,
  path: string,
  least: number,
  most: number,
  problems: Problems,
): { names: string[]; pts: Pt[] } | undefined {
  const before = problems.length;
  const names = list(value, path, problems, least, most) as string[];
  const pts = names.map((name, i) => pointAt(fig, name, `${path}[${i}]`, problems));
  if (problems.length > before) return undefined;
  pts.forEach((p, i) => {
    const at = pts.findIndex((q) => ptSame(p!, q!));
    if (at < i)
      problems.push(`${path}[${i}]: stands where ${names[at]} does; name each point once`);
  });
  return problems.length > before ? undefined : { names, pts: pts as Pt[] };
}

/** pointAt reads the name of one point of the figure. */
export function pointAt(
  fig: Figure,
  name: unknown,
  path: string,
  problems: Problems,
): Pt | undefined {
  const at = typeof name === "string" ? fig.points.get(name) : undefined;
  if (!at) problems.push(`${path}: must name a corner or a point of the figure`);
  return at;
}

const keyOf = (d: number, pts: readonly Pt[]) =>
  pts.map((p) => `${fNumber(d, p.x)},${fNumber(d, p.y)}`).join(" ");

/** lineKey is one text for a way of pieces, whichever names its points have and whichever end it is told from. */
export const lineKey = (d: number, pieces: readonly Piece[]): string =>
  pieces
    .map(({ from, to, arc }) => {
      const ends = [keyOf(d, [from]), keyOf(d, [to])].sort().join(" ");
      return arc ? `${ends} round ${keyOf(d, [arc.o])} by ${Math.abs(arc.degrees)}` : ends;
    })
    .sort()
    .join("; ");

/** pathLength measures a way given in the question as a region's path is, closed or not. */
export function pathLength(
  fig: Figure,
  value: unknown,
  path: string,
  problems: Problems,
): Measure | undefined {
  const way = wayOf(fig.d, fig.points, value, path, problems, 12);
  if (!way) return undefined;
  const terms = termsOf(fig.d, way.pieces);
  if (!terms) {
    problems.push(
      `${path}: an arc of it turns by no whole number of steps of 30° or 45°, so its length is no amount`,
    );
    return undefined;
  }
  return { of: "length", terms, key: `line ${lineKey(fig.d, way.pieces)}`, at: path };
}

// --- shapes of straight sides -----------------------------------------------------------------

const sidesOf = (pts: readonly Pt[]): [Pt, Pt][] =>
  pts.map((p, i) => [p, pts[(i + 1) % pts.length]!]);

/** simple refuses corners whose sides cross or touch. */
function simple(d: number, pts: readonly Pt[], path: string, problems: Problems): boolean {
  if (
    !crossing(
      pts.map((p) => floatOf(d, p)),
      1e-7,
    )
  )
    return true;
  problems.push(
    `${path}: two sides cross or touch; name the corners in their order round the shape`,
  );
  return false;
}

/** bends is 1 or -1 where every corner bends the same way, clockwise for 1, and 0 where one bends in or not at all. */
function bends(d: number, pts: readonly Pt[]): number {
  const signs = sidesOf(pts).map(([p, q], i) =>
    fSign(d, cross(d, ptSub(q, p), ptSub(pts[(i + 2) % pts.length]!, q))),
  );
  return signs.every((s) => s === signs[0]) ? signs[0]! : 0;
}

/** far2 is the square of how far a point stands from a side, exactly. */
function far2(d: number, [p, q]: [Pt, Pt], at: Pt): F {
  const u = ptSub(q, p);
  const long = dotF(d, u, u);
  const t = dotF(d, u, ptSub(at, p));
  if (fSign(d, t) <= 0) return length2(d, p, at);
  if (fSign(d, fSub(long, t)) <= 0) return length2(d, q, at);
  const c = cross(d, u, ptSub(at, p));
  return fDiv(d, fMul(d, c, c), long);
}

/** least is the smallest of numbers of the field. */
const least = (d: number, all: readonly F[]): F =>
  all.reduce((low, x) => (fSign(d, fSub(x, low)) < 0 ? x : low));
const largest = (d: number, all: readonly F[]): F =>
  all.reduce((high, x) => (fSign(d, fSub(x, high)) > 0 ? x : high));

// --- a wheel that rolls --------------------------------------------------------------------------

/** circlesAt are the squares of the radii of the circles drawn round a point, each once. */
function circlesAt(fig: Figure, o: Pt): F[] {
  const drawn = [
    ...(fig.shape === "circle" ? [fig.frame] : []),
    ...fig.curves.map((c) => c.pieces),
    ...fig.regions.flatMap((r) => [r.outer, ...r.holes]),
  ];
  const out: F[] = [];
  for (const pieces of drawn) {
    const r2 = pieces[0]!.arc?.r2;
    if (!r2 || out.some((x) => fSame(x, r2))) continue;
    const round = pieces.every((p) => p.arc && ptSame(p.arc.o, o) && fSame(p.arc.r2, r2));
    const turn = pieces.reduce((sum, p) => sum + (p.arc?.degrees ?? 0), 0);
    if (round && Math.abs(Math.abs(turn) - 360) < 1e-6) out.push(r2);
  }
  return out;
}

type Circle = { name: string; o: Pt; r: Rat };

/** circleAt reads the one circle round a point, its radius a number; or undefined, recording why. */
function circleAt(
  fig: Figure,
  name: string,
  o: Pt,
  path: string,
  problems: Problems,
): Circle | undefined {
  const all = circlesAt(fig, o);
  const r = all.length === 1 ? ratSqrt(all[0]!.a) : undefined;
  if (r) return { name, o, r };
  problems.push(
    all.length === 0
      ? `${path}: no circle is drawn round ${name}`
      : all.length > 1
        ? `${path}: more than one circle is drawn round ${name}`
        : `${path}: the radius of the circle round ${name} is no whole number and no fraction`,
  );
  return undefined;
}

/** A way of the wheel's centre: what it is made of, and how often the wheel turns, where π is not needed for it. */
type Rolled = { terms: Term[]; turns?: Rat };

const ring = (r: Rat, times = rat(2)): Term => ({ times, square: fOf(mul(r, r)), round: true });

/** roundOne rolls the wheel once round one circle: outside it or inside it, as it lies. */
function roundOne(d: number, wheel: Circle, c: Circle): Rolled | string {
  const apart = length2(d, wheel.o, c.o);
  const r = [add(c.r, wheel.r), sub(c.r, wheel.r)].find((x) => fSame(apart, fOf(mul(x, x))));
  if (!r || r.n <= 0n) return `the wheel does not touch the circle round ${c.name}`;
  return { terms: [ring(r)], turns: div(r, wheel.r) };
}

/** roundSides rolls the wheel once round a shape of straight sides, outside it or inside it, as it lies. */
function roundSides(d: number, wheel: Circle, pts: readonly Pt[]): Rolled | string {
  const sides = sidesOf(pts);
  const r2 = fOf(mul(wheel.r, wheel.r));
  if (
    !fSame(
      least(
        d,
        sides.map((side) => far2(d, side, wheel.o)),
      ),
      r2,
    )
  )
    return "the wheel does not touch the shape";
  const straight = sides.map(
    ([p, q]): Term => ({ times: one, square: length2(d, p, q), round: false }),
  );
  if (
    !inside(
      floatOf(d, wheel.o),
      pts.map((p) => floatOf(d, p)),
    )
  ) {
    if (bends(d, pts) === 0)
      return "a corner bends in or lies on a side, and there the wheel's way is another one";
    return { terms: [...straight, ring(wheel.r)] };
  }
  const square = sides.every(([p, q], i) =>
    fIsZero(dotF(d, ptSub(q, p), ptSub(pts[(i + 2) % pts.length]!, q))),
  );
  if (!square || pts.length !== 4)
    return "the wheel rolls inside a shape with four right angles alone";
  if (straight.some((side) => fSign(d, fSub(side.square, fScale(r2, rat(4)))) <= 0))
    return "the shape is too narrow for the wheel to roll round inside it";
  return { terms: [...straight, { times: rat(-8), square: r2, round: false }] };
}

type Arc = { on: number; from: Pt; to: Pt; turn: number | undefined };

/**
 * meetings are the two points as far from o as a and as far from q as b, radii; "apart" where there
 * are none or one, and undefined where the field does not hold them.
 */
function meetings(d: number, o: Pt, a: Rat, q: Pt, b: Rat): [Pt, Pt] | "apart" | undefined {
  const u = ptSub(q, o);
  const long = dotF(d, u, u);
  const both = add(a, b);
  if (fSign(d, fSub(long, fOf(mul(both, both)))) >= 0) return "apart";
  const along = fDiv(d, fAdd(long, fOf(sub(mul(a, a), mul(b, b)))), fScale(long, rat(2)));
  const up = sqrtF(d, fSub(fDiv(d, fOf(mul(a, a)), long), fMul(d, along, along)));
  if (!up) return undefined;
  const at = (h: F) =>
    ptOf(
      fAdd(o.x, fSub(fMul(d, u.x, along), fMul(d, u.y, h))),
      fAdd(o.y, fAdd(fMul(d, u.y, along), fMul(d, u.x, h))),
    );
  return [at(up), at(fScale(up, rat(-1)))];
}

/**
 * roundMany rolls the wheel once round two to four circles from outside. Its centre goes on the edge
 * of the circles made larger by the wheel's radius: an arc round each, from one place where the
 * wheel touches two of them to the next.
 */
function roundMany(d: number, wheel: Circle, cs: readonly Circle[]): Rolled | string {
  const noStep = "an arc of the centre's way turns by no whole number of steps of 30° or 45°";
  const reach = cs.map((c) => add(c.r, wheel.r));
  const within = (p: Pt, k: number) =>
    fSign(d, fSub(length2(d, p, cs[k]!.o), fOf(mul(reach[k]!, reach[k]!)))) < 0;
  const places: Pt[][] = cs.map(() => []);
  for (let i = 0; i < cs.length; i++)
    for (let j = i + 1; j < cs.length; j++) {
      const [a, b] = [cs[i]!, cs[j]!];
      const both = add(a.r, b.r);
      if (fSign(d, fSub(length2(d, a.o, b.o), fOf(mul(both, both)))) < 0)
        return `the circles round ${a.name} and ${b.name} cross, or one lies inside the other`;
      const found = meetings(d, a.o, reach[i]!, b.o, reach[j]!);
      if (!found) return noStep;
      if (found === "apart") continue;
      for (const p of found) {
        if (cs.some((_, k) => k !== i && k !== j && within(p, k))) continue;
        for (const k of [i, j]) if (!places[k]!.some((q) => ptSame(p, q))) places[k]!.push(p);
      }
    }
  const touches = (k: number) =>
    fSame(length2(d, wheel.o, cs[k]!.o), fOf(mul(reach[k]!, reach[k]!)));
  const alone = cs.filter((_, k) => places[k]!.length === 0);
  if (alone.length > 0) {
    const missed = alone.find((c) => !touches(cs.indexOf(c))) ?? alone[0]!;
    return `the wheel never comes to the circle round ${missed.name}`;
  }
  const arcs: Arc[] = places.flatMap((points, on) => {
    const { o } = cs[on]!;
    const angle = (p: Pt) => nearTurn(d, o, points[0]!, p, "clockwise") % 360;
    const round = [...points].sort((a, b) => angle(a) - angle(b));
    return round.flatMap((from, i): Arc[] => {
      const to = round[(i + 1) % round.length]!;
      const nearly = nearTurn(d, o, from, to, "clockwise");
      const [c, p] = [floatOf(d, o), floatOf(d, from)];
      const t = Math.atan2(p.y - c.y, p.x - c.x) + (nearly * Math.PI) / 360;
      const r = toNumber(reach[on]!);
      const mid = { x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) };
      const hidden = cs.some((other, k) => {
        const q = floatOf(d, other.o);
        return k !== on && Math.hypot(mid.x - q.x, mid.y - q.y) < toNumber(reach[k]!) - 1e-9;
      });
      return hidden ? [] : [{ on, from, to, turn: turnOf(d, o, from, to, "clockwise") }];
    });
  });
  const start = arcs.find(({ on, from, to }) => {
    const { o } = cs[on]!;
    if (!touches(on)) return false;
    return (
      ptSame(from, wheel.o) ||
      nearTurn(d, o, from, wheel.o, "clockwise") <= nearTurn(d, o, from, to, "clockwise") + 1e-9
    );
  });
  if (!start) return "the wheel does not touch the circles from outside, or lies over one of them";
  const loop = [start];
  while (!ptSame(loop.at(-1)!.to, start.from)) {
    const next = arcs.find((a) => !loop.includes(a) && ptSame(a.from, loop.at(-1)!.to));
    if (!next) return "the wheel's way round the circles does not close";
    loop.push(next);
  }
  const missed = cs.findIndex((_, k) => !loop.some((a) => a.on === k));
  if (missed >= 0) return `the wheel never comes to the circle round ${cs[missed]!.name}`;
  if (loop.some((a) => a.turn === undefined)) return noStep;
  const pieces = loop.map(
    ({ on, from, to, turn }): Piece => ({
      from,
      to,
      arc: { o: cs[on]!.o, r2: fOf(mul(reach[on]!, reach[on]!)), degrees: turn! },
    }),
  );
  // Round the gap between circles the same arcs run the other way about.
  const around = pieces.reduce((sum, p) => {
    const { exact } = swept(d, p);
    return sum + fNumber(d, fOf(exact.r, exact.s)) + toNumber(exact.p) * Math.PI;
  }, 0);
  if (around < 0) return "the wheel lies in the gap between the circles, not outside them";
  return {
    terms: termsOf(d, pieces)!,
    turns: loop.reduce(
      (sum, a) => add(sum, div(mul(reach[a.on]!, rat(a.turn!, 360)), wheel.r)),
      zero,
    ),
  };
}

/** rolls reads a question of a wheel that rolls once round something, and measures its turns or the way of its centre. */
export function rolls(
  fig: Figure,
  q: Obj,
  path: string,
  pi: Rat | undefined,
  problems: Problems,
): Measure | undefined {
  const before = problems.length;
  const { d } = fig;
  oneOf(q.want, ["turns", "way"] as const, `${path}.want`, problems);
  const o = pointAt(fig, q.wheel, `${path}.wheel`, problems);
  const round = pointsOf(fig, q.round, `${path}.round`, 1, 6, problems);
  if (problems.length > before || !o || !round) return undefined;
  const wheel = circleAt(fig, q.wheel as string, o, `${path}.wheel`, problems);
  if (!wheel) return undefined;
  const { names, pts } = round;
  const centres = pts.filter((p) => circlesAt(fig, p).length > 0).length;
  let found: Rolled | string;
  if (centres === 0 && pts.length >= 3) {
    if (!simple(d, pts, `${path}.round`, problems)) return undefined;
    found = roundSides(d, wheel, pts);
  } else {
    if (pts.length > 4)
      problems.push(
        `${path}.round: at most 4 circles, or 3 to 6 corners none of which is a centre`,
      );
    const cs = pts.map((p, i) => circleAt(fig, names[i]!, p, `${path}.round[${i}]`, problems));
    if (problems.length > before) return undefined;
    found = cs.length === 1 ? roundOne(d, wheel, cs[0]!) : roundMany(d, wheel, cs as Circle[]);
  }
  if (typeof found === "string") {
    problems.push(`${path}.round: ${found}`);
    return undefined;
  }
  const key = `rolls ${q.want} ${keyOf(d, [o])} ${[...names].sort().join(" ")}`;
  if (q.want === "way") return { of: "length", terms: found.terms, key, at: `${path}.round` };
  if (found.turns) return { of: "turns", turns: found.turns, key };
  // Round straight sides the way holds lengths with no π, so the turns need what π is taken as.
  const way = lengthOf(d, found.terms, asDrawn);
  if (!way || !isZero(way.s)) {
    problems.push(`${path}.round: a side is no whole number and no fraction long`);
    return undefined;
  }
  if (!pi) {
    problems.push(
      "givens.pi: how often the wheel turns along straight sides holds π; say what π is taken as",
    );
    return undefined;
  }
  const edge = mul(rat(2), wheel.r);
  const turns = add(div(way.r, mul(edge, pi)), div(way.p, edge));
  if (!decimal(turns, 4)) {
    problems.push(
      `givens.pi: with π as ${sayRat(pi)} the wheel turns ${sayRat(turns)} times, no decimal`,
    );
    return undefined;
  }
  return { of: "turns", turns, key };
}

// --- a rope round a shape -----------------------------------------------------------------------

/** ropeArea is what a rope tied at a point of a shape's edge reaches outside it, at a scale. */
export function ropeArea(
  fig: Figure,
  q: Obj,
  rope: Rat,
  scale: Scale,
  problems: Problems,
): Amount | undefined {
  const { d } = fig;
  const before = problems.length;
  const round = pointsOf(fig, q.round, "question.round", 3, 6, problems);
  const at = pointAt(fig, q.at, "question.at", problems);
  if (!round || !at || !simple(d, round.pts, "question.round", problems)) return undefined;
  const { names, pts } = round;
  const way = bends(d, pts);
  if (way === 0) {
    problems.push(
      "question.round: a corner bends in or lies on a side; name a shape that bends at every corner one way",
    );
    return undefined;
  }
  const side = sidesOf(pts).findIndex(([p, r]) => onSegment(d, p, r, at));
  if (side < 0) {
    problems.push(`question.at: ${q.at} does not stand on the edge of the shape`);
    return undefined;
  }
  if (scale.pi !== 0) {
    problems.push("givens.pi: say what π is taken as, for known tells an amount with π");
    return undefined;
  }
  const n = pts.length;
  const real = (p: Pt, r: Pt) => fMul(d, length2(d, p, r), scale.areas);
  const nearly = (p: Pt, r: Pt) => Math.sqrt(fNumber(d, real(p, r)));
  const long = sidesOf(pts).reduce((sum, [p, r]) => sum + nearly(p, r), 0);
  const whole = sidesOf(pts).map(([p, r]) => sqrtF(d, real(p, r)));
  const twice = fOf(mul(rope, rat(2)));
  const over = whole.every((l) => l !== undefined)
    ? fSign(
        d,
        fSub(
          twice,
          whole.reduce<F>((sum, l) => fAdd(sum, l!), fZero),
        ),
      ) > 0
    : 2 * toNumber(rope) > long - 1e-9;
  if (over) {
    problems.push(
      "givens.rope: is longer than half the way round the shape, so its two ends may reach the same place",
    );
    return undefined;
  }
  let sum = amountOf(zero, zero, mul(mul(rope, rope), rat(1, 2)));
  /** Adds what the rope reaches as it bends at corner i, so much of it left there. */
  const turned = (i: number, left: F): void => {
    const [u, v] = [ptSub(pts[i]!, pts[(i + n - 1) % n]!), ptSub(pts[(i + 1) % n]!, pts[i]!)];
    const turn =
      (Math.atan2(fNumber(d, cross(d, u, v)), fNumber(d, dotF(d, u, v))) * 180) / Math.PI;
    const degrees = wholeTurn(d, u, v, turn);
    const square = fMul(d, left, left);
    if (degrees === undefined)
      problems.push(
        `question.round: the shape turns at ${names[i]} by no whole number of steps of 30° or 45°`,
      );
    else if (!isZero(square.b))
      problems.push(
        `question.round: the rope left at ${names[i]} is no whole number and no fraction`,
      );
    else sum = addAmount(sum, amountOf(zero, zero, mul(square.a, rat(Math.abs(degrees), 360))));
  };
  const all = fOf(rope);
  const corner = pts.findIndex((p) => ptSame(p, at));
  if (corner >= 0) turned(corner, all);
  // From the point, or from the corner it is, one way round and the other.
  for (const step of [1, -1]) {
    let i = corner >= 0 ? corner + step : step > 0 ? side + 1 : side;
    let here = at;
    let left = all;
    for (let k = 0; k < n && problems.length === before; k++) {
      const next = pts[((i % n) + n) % n]!;
      const wall = sqrtF(d, real(here, next));
      if (!wall) {
        if (nearly(here, next) < fNumber(d, left) - 1e-9)
          problems.push(
            "question.round: a side the rope lies on is no whole number and no fraction long",
          );
        break;
      }
      left = fSub(left, wall);
      if (fSign(d, left) <= 0) break;
      turned(((i % n) + n) % n, left);
      here = next;
      i += step;
    }
  }
  return problems.length > before ? undefined : sum;
}

// --- a shape that turns -------------------------------------------------------------------------

/**
 * widest is the widest angle, in degrees, that a shape cuts out of the circles about a point, each of
 * which meets it in one piece: along each side the angle grows or shrinks steadily, so it is widest
 * on a circle through a corner or through the nearest point of a side. places are the shape's edge in
 * order, clockwise, from its nearest point to its farthest and back.
 */
function widest(places: readonly P[], farthest: number): number {
  const first = Math.hypot(places[0]!.x, places[0]!.y);
  /** The angles along a chain from the nearest point on, by the distance. */
  const chain = (points: readonly P[], start: number) => {
    const out = [{ r: first, angle: start }];
    points.slice(1).forEach((p, i) => {
      const q = points[i]!;
      const turn =
        first < 1e-9 && i === 0 ? 0 : Math.atan2(q.x * p.y - q.y * p.x, q.x * p.x + q.y * p.y);
      out.push({ r: Math.hypot(p.x, p.y), angle: out.at(-1)!.angle + turn });
    });
    return { points, out };
  };
  const ahead = places.slice(0, farthest + 1);
  const behind = [places[0]!, ...places.slice(farthest).reverse()];
  // A shape that touches the point starts there with the angle between its two sides.
  const open = (a: P, b: P) => {
    const turn = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
    return turn > 1e-12 ? turn : turn + 2 * Math.PI;
  };
  const [one, other] = [
    chain(ahead, 0),
    chain(behind, first < 1e-9 ? open(ahead[1]!, behind[1]!) : 0),
  ];
  /** The angle at which a chain crosses the circle of radius r. */
  const at = ({ points, out }: ReturnType<typeof chain>, r: number): number => {
    const i = out.findIndex((p) => p.r >= r - 1e-9);
    if (i <= 0 || Math.abs(out[i]!.r - r) < 1e-9) return out[Math.max(i, 0)]!.angle;
    const [p, q] = [points[i - 1]!, points[i]!];
    const u = { x: q.x - p.x, y: q.y - p.y };
    const [a, b, c] = [u.x * u.x + u.y * u.y, p.x * u.x + p.y * u.y, p.x * p.x + p.y * p.y - r * r];
    const t = (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a;
    const m = { x: p.x + u.x * t, y: p.y + u.y * t };
    const turn =
      out[i - 1]!.r < 1e-9 ? 0 : Math.atan2(p.x * m.y - p.y * m.x, p.x * m.x + p.y * m.y);
    return out[i - 1]!.angle + turn;
  };
  const radii = [...one.out, ...other.out].map((p) => p.r);
  return Math.max(...radii.map((r) => ((at(other, r) - at(one, r)) * 180) / Math.PI));
}
type P = { x: number; y: number };

/** sweptArea reads a question of a shape that turns about a point, and measures what it passes over. */
export function sweptArea(fig: Figure, q: Obj, problems: Problems): Measure | undefined {
  const { d } = fig;
  const before = problems.length;
  const shape = pointsOf(fig, q.shape, "question.shape", 2, 6, problems);
  const o = pointAt(fig, q.about, "question.about", problems);
  const turn = q.turn;
  if (typeof turn !== "number" || turn <= 0 || turn > 360 || (turn % 30 !== 0 && turn % 45 !== 0))
    problems.push("question.turn: must be a whole number of steps of 30° or of 45°, at most 360");
  if (problems.length > before || !shape || !o) return undefined;
  const { pts } = shape;
  const stick = pts.length === 2;
  if (!stick && !simple(d, pts, "question.shape", problems)) return undefined;
  // The edge's corners, and the nearest point of each side between its ends, by the square of their distance.
  const sides: [Pt, Pt][] = stick ? [[pts[0]!, pts[1]!]] : sidesOf(pts);
  const places = sides.flatMap(([p, r]) => {
    const u = ptSub(r, p);
    const long = dotF(d, u, u);
    const t = dotF(d, u, ptSub(o, p));
    const between = fSign(d, t) > 0 && fSign(d, fSub(long, t)) > 0;
    const foot = between
      ? [ptOf(fAdd(p.x, fDiv(d, fMul(d, u.x, t), long)), fAdd(p.y, fDiv(d, fMul(d, u.y, t), long)))]
      : [];
    return [p, ...foot];
  });
  if (stick) places.push(pts[1]!);
  const far = places.map((p) => length2(d, p, o));
  const holds =
    !stick &&
    !far.some((x) => fIsZero(x)) &&
    inside(
      floatOf(d, o),
      pts.map((p) => floatOf(d, p)),
    );
  const near = holds ? fZero : least(d, far);
  const ends = fSub(largest(d, far), near);
  if (turn !== 360) {
    const n = far.length;
    const below = (i: number, k: number) => fSign(d, fSub(far[(k + n) % n]!, far[i]!)) > 0;
    const lows = far.filter((_, i) => below(i, i - 1) && below(i, (i + 1) % n)).length;
    if (stick ? n > 2 : holds || lows !== 1) {
      problems.push(
        "question.about: a circle about the point meets the shape in more than one piece, so before a full turn what it passes over is not told by its nearest and farthest points",
      );
      return undefined;
    }
    if (!stick) {
      const clockwise = bendsRound(d, pts) > 0;
      const order = clockwise ? places : [...places].reverse();
      const low = order.findIndex((p) => fSame(length2(d, p, o), near));
      const turned = [...order.slice(low), ...order.slice(0, low)];
      const top = turned.findIndex((p) => fSame(length2(d, p, o), fAdd(near, ends)));
      const wide = widest(
        turned.map((p) => floatOf(d, ptSub(p, o))),
        top,
      );
      if (wide + (turn as number) > 360 + 1e-7) {
        problems.push(
          "question.turn: the shape comes back onto its own first place before the turn ends; turn it less, or all the way round",
        );
        return undefined;
      }
    }
  }
  if (!isZero(ends.b)) {
    problems.push(`question.shape: what it passes over holds √${d} times π, which is no amount`);
    return undefined;
  }
  const own =
    stick || turn === 360
      ? amountOf(zero)
      : settled(
          d,
          areaOf(
            d,
            sides.map(([from, to]) => ({ from, to })),
          ),
        )!;
  const area = addAmount(own, amountOf(zero, zero, mul(ends.a, rat(turn as number, 360))));
  return { of: "area", area, key: `swept ${shape.names.join(" ")} ${q.about} ${turn}` };
}

/** bendsRound is above 0 where the corners run clockwise on the page. */
const bendsRound = (d: number, pts: readonly Pt[]) =>
  sidesOf(pts).reduce((sum, [p, r]) => sum + fNumber(d, cross(d, p, r)), 0);
