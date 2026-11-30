import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, ground, ink, isColor, outline } from "../style.ts";
import { n, type P } from "../svg.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";

/**
 * Ropes: ropes and strings laid on a table, each a smooth line through points
 * of a grid, open with two ends or closed in a loop, and pegs standing on the
 * table. Ropes cross only at a point that two passes share, and there the
 * scene says which strand goes under; the picture draws the strand on top
 * whole and breaks the one below, so every crossing reads one way. An end
 * may carry a thing — a ball of a colour, a child, a kite.
 */
export type Point = [number, number] | [number, number, "under"];
export type Rope = {
  path: Point[];
  color?: ColorName;
  closed?: boolean;
  start?: Thing;
  end?: Thing;
  label?: string;
};
export type Peg = { at: [number, number]; label?: string };
export type RopesScene = { kind: "ropes"; ropes: Rope[]; pegs?: Peg[] };

const members = ["kind", "ropes", "pegs"] as const;
/** One step of the grid, in pixels. */
const unit = 44;
const across = 12;
const down = 8;
const thick = 12;
const core = thick - 2 * outline;
const halo = thick + 9;
/** How far along a strand, each way from a crossing, the strand on top is drawn again. */
const reach = 26;
const pegRadius = 10;
const thingSize = 40;
const defaults: readonly ColorName[] = ["red", "blue", "green", "orange", "purple", "yellow"];

type Sample = P & { s: number };
type Visit = { rope: number; index: number; under: boolean };
type Crossing = { at: P; key: string; visits: [Visit, Visit] };
type Laid = {
  ropes: {
    rope: Rope;
    color: ColorName;
    d: string;
    samples: Sample[];
    starts: number[];
    points: P[];
  }[];
  crossings: Crossing[];
  labels: { at: P; text: string }[];
  shift: P;
  width: number;
  height: number;
};

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
const keyOf = (x: number, y: number) => `${x},${y}`;
const sayPoint = (x: number, y: number) => `(${x}, ${y})`;

function article(words: string): string {
  return /^[aeiou]/.test(words) ? `an ${words}` : `a ${words}`;
}

/** bezier is the smooth line through the points, a cubic piece between each two. */
function pieces(points: readonly P[], closed: boolean): [P, P, P, P][] {
  const k = points.length;
  const at = (i: number): P => {
    if (closed) return points[((i % k) + k) % k]!;
    return points[Math.max(0, Math.min(k - 1, i))]!;
  };
  const out: [P, P, P, P][] = [];
  const last = closed ? k : k - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    out.push([
      p1,
      { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2,
    ]);
  }
  return out;
}

function pointOn(c: [P, P, P, P], t: number): P {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return {
    x: a * c[0].x + b * c[1].x + d * c[2].x + e * c[3].x,
    y: a * c[0].y + b * c[1].y + d * c[2].y + e * c[3].y,
  };
}

/** samples walks a rope every two pixels or so, with the length walked so far. */
function samplesOf(curves: [P, P, P, P][]): { samples: Sample[]; starts: number[] } {
  const samples: Sample[] = [];
  const starts: number[] = [];
  let s = 0;
  curves.forEach((c, i) => {
    const rough = dist(c[0], c[1]) + dist(c[1], c[2]) + dist(c[2], c[3]);
    const k = Math.max(4, Math.ceil(rough / 2));
    starts.push(samples.length === 0 ? 0 : samples.length - 1);
    for (let j = i === 0 ? 0 : 1; j <= k; j++) {
      const p = pointOn(c, j / k);
      if (samples.length > 0) s += dist(samples.at(-1)!, p);
      samples.push({ ...p, s });
    }
  });
  return { samples, starts };
}

function segmentsMeet(a: P, b: P, c: P, d: P): P | undefined {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const q = { x: d.x - c.x, y: d.y - c.y };
  const cross = r.x * q.y - r.y * q.x;
  if (Math.abs(cross) < 1e-12) return undefined;
  const t = ((c.x - a.x) * q.y - (c.y - a.y) * q.x) / cross;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / cross;
  if (t < 0 || t > 1 || u < 0 || u > 1) return undefined;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

const toPx = (x: number, y: number): P => ({ x: x * unit, y: y * unit });

function checkScene(scene: Obj, problems: Problems): RopesScene | undefined {
  only(scene, members, "scene", problems);
  const coordinate = (v: unknown, path: string, most: number) => {
    if (typeof v !== "number" || !Number.isInteger(v * 2) || v < 0 || v > most) {
      problems.push(`${path}: must be a number from 0 to ${most}, in steps of 0.5`);
      return false;
    }
    return true;
  };
  list(scene.ropes, "ropes", problems, 1, 6).forEach((r, i) => {
    const path = `ropes[${i}]`;
    if (!isObj(r)) {
      problems.push(`${path}: must be a rope with a path`);
      return;
    }
    only(r, ["path", "color", "closed", "start", "end", "label"], path, problems);
    if (r.closed !== undefined && typeof r.closed !== "boolean")
      problems.push(`${path}.closed: must be true or false`);
    const closed = r.closed === true;
    const points = list(r.path, `${path}.path`, problems, closed ? 3 : 2, 24);
    points.forEach((p, j) => {
      const ppath = `${path}.path[${j}]`;
      if (!Array.isArray(p) || p.length < 2 || p.length > 3) {
        problems.push(`${ppath}: must be [across, down] or [across, down, "under"]`);
        return;
      }
      coordinate(p[0], `${ppath}[0]`, across);
      coordinate(p[1], `${ppath}[1]`, down);
      if (p.length === 3 && p[2] !== "under")
        problems.push(`${ppath}[2]: may only be "under", where the rope goes under another strand`);
      const prev = points[j - 1];
      if (Array.isArray(prev) && prev[0] === p[0] && prev[1] === p[1])
        problems.push(`${ppath}: is the same point as the one before; leave it out`);
    });
    if (closed && points.length > 2) {
      const a = points[0];
      const z = points.at(-1);
      if (Array.isArray(a) && Array.isArray(z) && a[0] === z[0] && a[1] === z[1])
        problems.push(
          `${path}.path: a closed rope comes back to its first point by itself; leave out the last point`,
        );
    }
    if (r.color !== undefined && !isColor(r.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    for (const end of ["start", "end"] as const) {
      if (r[end] === undefined) continue;
      if (closed) problems.push(`${path}.${end}: a closed rope has no ends`);
      else checkThing(r[end], `${path}.${end}`, problems);
    }
    if (r.label !== undefined) text(r.label, `${path}.label`, problems, 3);
  });
  if (scene.pegs !== undefined)
    list(scene.pegs, "pegs", problems, 1, 12).forEach((g, i) => {
      const path = `pegs[${i}]`;
      if (!isObj(g)) {
        problems.push(`${path}: must be a peg with at`);
        return;
      }
      only(g, ["at", "label"], path, problems);
      const at = list(g.at, `${path}.at`, problems, 2, 2);
      if (at.length === 2) {
        coordinate(at[0], `${path}.at[0]`, across);
        coordinate(at[1], `${path}.at[1]`, down);
      }
      if (g.label !== undefined) text(g.label, `${path}.label`, problems, 2);
    });
  return problems.length > 0 ? undefined : (scene as unknown as RopesScene);
}

/** lay finds the crossings, draws nothing, and records what cannot be drawn clearly. */
function lay(s: RopesScene, problems: Problems): Laid | undefined {
  // Crossings: the points two passes share.
  const visits = new Map<string, Visit[]>();
  s.ropes.forEach((r, ri) => {
    r.path.forEach((p, index) => {
      const key = keyOf(p[0], p[1]);
      const list_ = visits.get(key) ?? [];
      list_.push({ rope: ri, index, under: p[2] === "under" });
      visits.set(key, list_);
    });
  });
  const crossings: Crossing[] = [];
  for (const [key, v] of visits) {
    const [x, y] = key.split(",").map(Number) as [number, number];
    const first = v[0]!;
    const where = `ropes[${first.rope}].path[${first.index}]`;
    if (v.length > 2) {
      problems.push(`${where}: ${v.length} strands pass ${sayPoint(x, y)}; a crossing has two`);
      continue;
    }
    if (v.length === 1) {
      if (first.under)
        problems.push(`${where}: is marked "under", but no other strand passes ${sayPoint(x, y)}`);
      continue;
    }
    const second = v[1]!;
    for (const one of v) {
      const rope = s.ropes[one.rope]!;
      if (!rope.closed && (one.index === 0 || one.index === rope.path.length - 1))
        problems.push(
          `ropes[${one.rope}].path[${one.index}]: an end of a rope cannot be a crossing at ${sayPoint(x, y)}`,
        );
    }
    if (first.under === second.under)
      problems.push(
        `ropes[${second.rope}].path[${second.index}]: two strands cross at ${sayPoint(x, y)}; mark exactly one of the two passes "under"`,
      );
    crossings.push({ at: toPx(x, y), key, visits: [first, second] });
  }
  if (problems.length > 0) return undefined;
  // The lines, and how each pass meets the other at a crossing.
  const ropes = s.ropes.map((rope, i) => {
    const points = rope.path.map((p) => toPx(p[0], p[1]));
    const curves = pieces(points, rope.closed === true);
    const { samples, starts } = samplesOf(curves);
    const d =
      `M${n(points[0]!.x)} ${n(points[0]!.y)}` +
      curves
        .map(
          (c) => `C${n(c[1].x)} ${n(c[1].y)} ${n(c[2].x)} ${n(c[2].y)} ${n(c[3].x)} ${n(c[3].y)}`,
        )
        .join("") +
      (rope.closed ? "Z" : "");
    return {
      rope,
      color: rope.color ?? defaults[i % defaults.length]!,
      d,
      samples,
      starts,
      points,
    };
  });
  const tangent = (v: Visit): P => {
    const pts = ropes[v.rope]!.points;
    const k = pts.length;
    const closed = s.ropes[v.rope]!.closed === true;
    const prev = pts[closed ? (v.index - 1 + k) % k : v.index - 1]!;
    const next = pts[closed ? (v.index + 1) % k : v.index + 1]!;
    return { x: next.x - prev.x, y: next.y - prev.y };
  };
  for (const c of crossings) {
    const a = tangent(c.visits[0]);
    const b = tangent(c.visits[1]);
    const cos = Math.abs(a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y));
    if (cos > Math.cos((35 * Math.PI) / 180)) {
      const [x, y] = c.key.split(",");
      problems.push(
        `ropes[${c.visits[1].rope}].path[${c.visits[1].index}]: the strands at (${x}, ${y}) run almost alongside; they must cross there at a clear angle`,
      );
    }
  }
  if (problems.length > 0) return undefined;
  // No other crossing, and no strand passing close by another.
  const nearCrossing = (p: P, d: number) => crossings.some((c) => dist(c.at, p) < d);
  const where = (p: P) =>
    sayPoint(Math.round((p.x / unit) * 2) / 2, Math.round((p.y / unit) * 2) / 2);
  const said = new Set<string>();
  const say = (words: string) => {
    if (!said.has(words)) problems.push(words);
    said.add(words);
  };
  for (let i = 0; i < ropes.length; i++)
    for (let j = i; j < ropes.length; j++) {
      const a = ropes[i]!.samples;
      const b = ropes[j]!.samples;
      const ropeName = j === i ? "itself" : `ropes[${j}]`;
      for (let x = 0; x + 1 < a.length; x++)
        for (let y = j === i ? x + 1 : 0; y + 1 < b.length; y++) {
          const p = a[x]!;
          const q = b[y]!;
          if (j === i) {
            const apart = Math.abs(p.s - q.s);
            const loop = a.at(-1)!.s;
            const round = s.ropes[i]!.closed ? Math.min(apart, loop - apart) : apart;
            if (round < 40) continue;
          }
          if (Math.abs(p.x - q.x) > 24 || Math.abs(p.y - q.y) > 24) continue;
          const at = segmentsMeet(p, a[x + 1]!, q, b[y + 1]!);
          if (at && !nearCrossing(at, 6)) {
            say(
              `ropes[${i}]: crosses ${ropeName} near ${where(at)}, where no point of both paths is; put the crossing on a point that both paths pass`,
            );
            continue;
          }
          if (dist(p, q) < thick + 5 && !nearCrossing(p, reach + 4) && !nearCrossing(q, reach + 4))
            say(
              `ropes[${i}]: comes too close to ${ropeName} near ${where(p)}; keep the strands apart or let them cross at a shared point`,
            );
        }
    }
  // Pegs stand clear of the ropes, ends and things clear of other strands.
  for (const [k, g] of (s.pegs ?? []).entries()) {
    const at = toPx(g.at[0], g.at[1]);
    for (const [i, r] of ropes.entries())
      if (r.samples.some((p) => dist(p, at) < pegRadius + thick / 2 - 1))
        say(
          `pegs[${k}]: ropes[${i}] runs through the peg at ${sayPoint(g.at[0], g.at[1])}; let the rope pass beside it`,
        );
  }
  for (const [i, r] of ropes.entries()) {
    if (r.rope.closed) continue;
    for (const end of ["start", "end"] as const) {
      const at = end === "start" ? r.points[0]! : r.points.at(-1)!;
      const room = r.rope[end] !== undefined ? thingSize / 2 + thick / 2 + 2 : 9 + thick / 2;
      const own = end === "start" ? 0 : r.samples.at(-1)!.s;
      for (const [j, o] of ropes.entries())
        if (
          o.samples.some((p) => (j !== i || Math.abs(p.s - own) > room + 20) && dist(p, at) < room)
        )
          say(
            `ropes[${i}].${end}: the end at ${where(at)} touches ${j === i ? "its own rope" : `ropes[${j}]`}; move the end away`,
          );
    }
  }
  if (problems.length > 0) return undefined;
  // Labels stand beyond the first point, away from the rope.
  const labels: { at: P; text: string }[] = [];
  for (const [i, r] of ropes.entries()) {
    if (!r.rope.label) continue;
    const a = r.points[0]!;
    const b = r.points[1]!;
    const l = dist(a, b);
    const back = r.rope.closed ? 22 : r.rope.start !== undefined ? thingSize / 2 + 18 : 24;
    // A loop's label stands outside it, away from the middle of its points.
    const mid = {
      x: r.points.reduce((t, p) => t + p.x, 0) / r.points.length,
      y: r.points.reduce((t, p) => t + p.y, 0) / r.points.length,
    };
    const out = dist(a, mid);
    const dir = r.rope.closed
      ? out > 0
        ? { x: (a.x - mid.x) / out, y: (a.y - mid.y) / out }
        : { x: 0, y: -1 }
      : { x: (a.x - b.x) / l, y: (a.y - b.y) / l };
    const at = { x: a.x + dir.x * back, y: a.y + dir.y * back };
    if (ropes.some((o) => o.samples.some((p) => dist(p, at) < 17)))
      say(
        `ropes[${i}].label: there is no room for the label beside the rope's first point; leave a free step before it`,
      );
    labels.push({ at, text: r.rope.label });
  }
  if (problems.length > 0) return undefined;
  // The picture's box, from everything drawn.
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const grow = (p: P, r: number) => {
    minX = Math.min(minX, p.x - r);
    maxX = Math.max(maxX, p.x + r);
    minY = Math.min(minY, p.y - r);
    maxY = Math.max(maxY, p.y + r);
  };
  for (const r of ropes) {
    for (const p of r.samples) grow(p, thick / 2 + 1);
    if (r.rope.closed) continue;
    if (r.rope.start !== undefined) grow(r.points[0]!, thingSize / 2);
    if (r.rope.end !== undefined) grow(r.points.at(-1)!, thingSize / 2);
  }
  for (const g of s.pegs ?? []) grow(toPx(g.at[0], g.at[1]), pegRadius + (g.label ? 30 : 2));
  for (const l of labels) grow(l.at, textWidth(l.text, 17) / 2 + 9);
  const dx = margin - minX;
  const dy = margin - minY;
  const move = (p: P): P => ({ x: p.x + dx, y: p.y + dy });
  return {
    ropes: s.ropes.map((rope, i) => {
      const points = rope.path.map((p) => move(toPx(p[0], p[1])));
      const curves = pieces(points, rope.closed === true);
      const d =
        `M${n(points[0]!.x)} ${n(points[0]!.y)}` +
        curves
          .map(
            (c) => `C${n(c[1].x)} ${n(c[1].y)} ${n(c[2].x)} ${n(c[2].y)} ${n(c[3].x)} ${n(c[3].y)}`,
          )
          .join("") +
        (rope.closed ? "Z" : "");
      const samples = ropes[i]!.samples.map((p) => ({ ...move(p), s: p.s }));
      return { rope, color: ropes[i]!.color, d, samples, starts: ropes[i]!.starts, points };
    }),
    crossings: crossings.map((c) => ({ ...c, at: move(c.at) })),
    labels: labels.map((l) => ({ ...l, at: move(l.at) })),
    shift: { x: dx, y: dy },
    width: maxX - minX + 2 * margin,
    height: maxY - minY + 2 * margin,
  };
}

/** around is the piece of a rope that runs within reach of a sample, in order along the rope. */
function around(samples: readonly Sample[], centre: number, closed: boolean): Sample[] {
  // A closed rope's last sample is its first again.
  const k = closed ? samples.length - 1 : samples.length;
  const walk = (dir: 1 | -1) => {
    const out: Sample[] = [];
    let walked = 0;
    let i = centre;
    for (let step = 0; step < k - 1; step++) {
      const j = closed ? (i + dir + k) % k : i + dir;
      if (j < 0 || j >= k) break;
      walked += dist(samples[i]!, samples[j]!);
      if (walked > reach) break;
      out.push(samples[j]!);
      i = j;
    }
    return out;
  };
  return [...walk(-1).reverse(), samples[centre]!, ...walk(1)];
}

/** trim cuts a length off both ends of a line of points. */
function trim(piece: readonly P[], by: number): P[] {
  const cut = (pts: readonly P[]): P[] => {
    let left = by;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const l = dist(a, b);
      if (l >= left) {
        const t = left / l;
        return [{ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, ...pts.slice(i + 1)];
      }
      left -= l;
    }
    return [...pts];
  };
  return cut(cut(piece).reverse()).reverse();
}

const line = (pts: readonly P[]) =>
  pts.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)} ${n(p.y)}`).join("");

/** strand draws a rope: an outline of ink with the rope's colour inside. */
function strand(pen: Pen, d: string, color: ColorName, inked = d, caps = "round"): void {
  for (const [path, stroke, width] of [
    [inked, ink, thick],
    [d, colors[color].fill, core],
  ] as const)
    pen.el("path", {
      d: path,
      fill: "none",
      stroke,
      "stroke-width": width,
      "stroke-linecap": caps,
      "stroke-linejoin": "round",
    });
}

export const ropes: Kind = {
  kind: "ropes",
  members,
  check(scene: Obj, problems: Problems) {
    const typed = checkScene(scene, problems);
    if (typed) lay(typed, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as RopesScene;
    const laid = lay(s, [])!;
    for (const g of s.pegs ?? []) {
      const at = { x: g.at[0] * unit + laid.shift.x, y: g.at[1] * unit + laid.shift.y };
      pen.el("circle", {
        cx: at.x,
        cy: at.y,
        r: pegRadius,
        fill: colors.brown.fill,
        stroke: ink,
        "stroke-width": outline,
        class: "peg",
      });
      pen.el("circle", { cx: at.x, cy: at.y, r: 4, fill: colors.brown.dark });
      if (g.label) pen.text(at.x + pegRadius + 12, at.y - pegRadius - 6, g.label, { size: 16 });
    }
    for (const r of laid.ropes) {
      pen.add('<g class="rope">');
      strand(pen, r.d, r.color);
      pen.add("</g>");
    }
    // At each crossing the pass on top is drawn again over a gap in the ground's colour.
    // The gap stops short of the outline, and the outline of the colour, so that the
    // piece joins its rope with no seam.
    for (const c of laid.crossings) {
      const over = c.visits.find((v) => !v.under)!;
      const r = laid.ropes[over.rope]!;
      const piece = around(r.samples, r.starts[over.index]!, r.rope.closed === true);
      pen.add('<g class="over">');
      pen.el("path", {
        d: line(trim(piece, 3)),
        fill: "none",
        stroke: ground,
        "stroke-width": halo,
      });
      strand(pen, line(piece), r.color, line(trim(piece, 1.5)), "butt");
      pen.add("</g>");
    }
    for (const r of laid.ropes) {
      if (r.rope.closed) continue;
      for (const end of ["start", "end"] as const) {
        const at = end === "start" ? r.points[0]! : r.points.at(-1)!;
        const thing = r.rope[end];
        if (thing !== undefined) drawThing(pen, thing, at.x, at.y, thingSize);
        else
          pen.el("circle", {
            cx: at.x,
            cy: at.y,
            r: 8,
            fill: colors[r.color].dark,
            stroke: ink,
            "stroke-width": outline,
            class: "end",
          });
      }
    }
    for (const l of laid.labels) {
      const w = textWidth(l.text, 17) + 14;
      pen.el("rect", {
        x: l.at.x - w / 2,
        y: l.at.y - 13,
        width: w,
        height: 26,
        rx: 7,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 1.4,
      });
      pen.text(l.at.x, l.at.y, l.text, { size: 17 });
    }
    return { width: laid.width, height: laid.height };
  },
  describe(scene: Obj) {
    const s = scene as unknown as RopesScene;
    const k = s.ropes.length;
    const pegs = s.pegs ?? [];
    const name = (i: number) => {
      const r = s.ropes[i]!;
      return r.label ? `rope ${r.label}` : k === 1 ? "the rope" : `rope ${i + 1}`;
    };
    const capital = (w: string) => `${w[0]!.toUpperCase()}${w.slice(1)}`;
    const out: string[] = [
      `${k === 1 ? "A rope" : `${k} ropes`} on a table${pegs.length > 0 ? `, and ${pegs.length} peg${pegs.length === 1 ? "" : "s"}` : ""}. Places are given as (across, down), in steps of the grid from the top left corner.`,
    ];
    // Crossings, told along each rope from its start: over or under, and what.
    const at = new Map<string, Visit[]>();
    s.ropes.forEach((r, ri) => {
      r.path.forEach((p, index) => {
        const key = keyOf(p[0], p[1]);
        at.set(key, [...(at.get(key) ?? []), { rope: ri, index, under: p[2] === "under" }]);
      });
    });
    s.ropes.forEach((r, i) => {
      const color = colors[r.color ?? defaults[i % defaults.length]!].word;
      const pts = r.path.map((p) => sayPoint(p[0], p[1]));
      const route = r.closed
        ? `a closed loop through ${pts.join(", ")} and back to ${pts[0]}`
        : `from ${pts[0]}${pts.length > 2 ? ` through ${pts.slice(1, -1).join(", ")}` : ""} to ${pts.at(-1)}`;
      const meets = r.path
        .map((p, index) => {
          const v = at.get(keyOf(p[0], p[1]))!;
          if (v.length < 2) return "";
          const other = v.find((o) => !(o.rope === i && o.index === index))!;
          const what = other.rope === i ? "itself" : name(other.rope);
          return `${p[2] === "under" ? "under" : "over"} ${what} at ${sayPoint(p[0], p[1])}`;
        })
        .filter(Boolean);
      const crossing =
        meets.length > 0
          ? ` Going along it${r.closed ? "" : " from its start"}, it passes ${meets.join(", then ")}.`
          : " It crosses nothing.";
      out.push(`${capital(name(i))}: ${color}, ${route}.${crossing}`);
    });
    // The things at the ends are told by place, top to bottom and left to right, and not
    // rope by rope: which thing a rope joins to which is what a picture may ask.
    const ends: { x: number; y: number; thing: Thing }[] = [];
    for (const r of s.ropes) {
      if (r.closed) continue;
      const a = r.path[0]!;
      const z = r.path.at(-1)!;
      if (r.start !== undefined) ends.push({ x: a[0], y: a[1], thing: r.start });
      if (r.end !== undefined) ends.push({ x: z[0], y: z[1], thing: r.end });
    }
    ends.sort((a, b) => a.y - b.y || a.x - b.x);
    if (ends.length > 0)
      out.push(
        `At the ends of the ropes: ${ends.map((e) => `${article(wordOf(e.thing))} at ${sayPoint(e.x, e.y)}`).join(", ")}.`,
      );
    if (pegs.length > 0)
      out.push(
        `Pegs: ${pegs.map((g, i) => `${g.label ? `peg ${g.label}` : `peg ${i + 1}`} at ${sayPoint(g.at[0], g.at[1])}`).join(", ")}.`,
      );
    return out.join(" ");
  },
};
