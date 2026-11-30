import type { Drawn, Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { el, n, type P, poly } from "../svg.ts";
import { drawThing } from "../things.ts";

/**
 * A target: a round board of rings, from the centre out, each with its
 * score; or a round board cut into equal parts, clockwise from the top, with
 * a bull's-eye in the middle or not; or a ring toss board, pegs in a row,
 * each with its score. Darts that hit a board are named by the ring or the
 * part they hit, and the picture puts each tip well inside it, every dart
 * leaning the same way and none covering a score or another dart; hoops on a
 * peg are counted per peg. One to four boards stand side by side, each with
 * a name and a score below it, or a "?" for the score asked.
 */
export type Score = number | { score?: number; ask?: true; color?: ColorName };
export type Peg = { score?: number; ask?: true; hoops?: number };
export type Board = {
  rings?: Score[];
  zones?: Score[];
  bull?: Score;
  pegs?: Peg[];
  hits?: (number | "bull")[];
  color?: ColorName;
  label?: string;
  total?: number | "ask";
};
export type TargetScene = { kind: "target"; targets: Board[] };

const ringColors: ColorName[] = ["yellow", "red", "blue", "white", "green", "purple"];
const zoneColors: ColorName[] = [
  "red",
  "blue",
  "green",
  "orange",
  "purple",
  "pink",
  "white",
  "gray",
];
const mostTargets = 4;
const mostHits = 12;
const mostHoops = 4;
const leastBand = 21;
const labelMost = 8;
const scoreMost = 999;
/** The way every dart leans, from its tip to its flights. */
const lean: P = { x: Math.sin((40 * Math.PI) / 180), y: -Math.cos((40 * Math.PI) / 180) };

/**
 * radiusOf is the radius of each of t round boards: they stand in a row, four
 * in two rows of two, and a dart in the outer ring may reach about 20 pixels
 * past the rim, so that a row keeps within the widest picture.
 */
function radiusOf(t: number): number {
  return t === 1 ? 150 : t === 2 ? 136 : t === 3 ? 84 : 120;
}

function scoreOf(s: Score): { score?: number; ask: boolean; color?: ColorName } {
  if (typeof s === "number") return { score: s, ask: false };
  return {
    ...(s.score !== undefined ? { score: s.score } : {}),
    ask: s.ask === true,
    ...(s.color ? { color: s.color } : {}),
  };
}

// --- geometry -----------------------------------------------------------------

type Rect = { x0: number; y0: number; x1: number; y1: number };

function polar(r: number, degrees: number): P {
  const a = (degrees * Math.PI) / 180;
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
}

/** along is a point of a dart: t along it from its tip, side across it, at its scale k. */
function along(tip: P, t: number, side = 0, k = 1): P {
  return {
    x: tip.x + k * (lean.x * t - lean.y * side),
    y: tip.y + k * (lean.y * t + lean.x * side),
  };
}

/** dartScale is how large a board's darts are drawn: larger on a larger board. */
function dartScale(R: number): number {
  return Math.max(0.9, Math.min(1.25, R / 115));
}

function pointSegment(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function crosses(a: P, b: P, c: P, d: P): boolean {
  const side = (p: P, q: P, r: P) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function segments(a: P, b: P, c: P, d: P): number {
  if (crosses(a, b, c, d)) return 0;
  return Math.min(
    pointSegment(a, c, d),
    pointSegment(b, c, d),
    pointSegment(c, a, b),
    pointSegment(d, a, b),
  );
}

function segmentRect(a: P, b: P, r: Rect): number {
  const inside = (p: P) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
  if (inside(a) || inside(b)) return 0;
  const c = [
    { x: r.x0, y: r.y0 },
    { x: r.x1, y: r.y0 },
    { x: r.x1, y: r.y1 },
    { x: r.x0, y: r.y1 },
  ];
  return Math.min(...c.map((p, i) => segments(a, b, p, c[(i + 1) % 4]!)));
}

/** A dart is two capsules: its needle and barrel, then its flights, wider. */
function capsules(tip: P, k: number): { a: P; b: P; r: number }[] {
  return [
    { a: tip, b: along(tip, 20, 0, k), r: 4 * k },
    { a: along(tip, 20, 0, k), b: along(tip, 33, 0, k), r: 8 * k },
  ];
}

function dartBox(tip: P, k: number): Rect {
  const pts = [-8, 8].flatMap((side) => [along(tip, 33, side, k), along(tip, 27, side, k)]);
  pts.push(tip);
  return {
    x0: Math.min(...pts.map((p) => p.x)) - 2,
    y0: Math.min(...pts.map((p) => p.y)) - 2,
    x1: Math.max(...pts.map((p) => p.x)) + 2,
    y1: Math.max(...pts.map((p) => p.y)) + 2,
  };
}

function clearOf(tip: P, darts: readonly P[], labels: readonly Rect[], k: number): boolean {
  const mine = capsules(tip, k);
  for (const other of darts)
    for (const c of capsules(other, k))
      for (const m of mine) if (segments(m.a, m.b, c.a, c.b) < m.r + c.r + 1) return false;
  for (const r of labels)
    for (const m of mine) if (segmentRect(m.a, m.b, r) < m.r + 2) return false;
  return true;
}

/** A label of a score: where it stands and the box it takes. */
type Label = { at: P; size: number; box: Rect };

function labelOf(s: Score, at: P, size: number): Label {
  const { score, ask } = scoreOf(s);
  const w = ask ? size + 8 : textWidth(String(score), size) + 6;
  const h = ask ? size + 8 : size + 2;
  return {
    at,
    size,
    box: { x0: at.x - w / 2, y0: at.y - h / 2, x1: at.x + w / 2, y1: at.y + h / 2 },
  };
}

/** The layout of a round board: its rings or parts, their labels, and where each dart sits. */
type Round = {
  R: number;
  k: number;
  band: number;
  bullR: number;
  labels: Label[];
  tips: P[];
  short?: number | "bull";
};

/** inRing tells whether a tip lies well inside ring j, counted from 1 at the centre. */
function inRing(p: P, j: number, band: number): boolean {
  const r = Math.hypot(p.x, p.y);
  return r >= (j - 1) * band + (j === 1 ? 0 : 5) && r <= j * band - 5;
}

/** inZone tells whether a tip lies well inside part i of k, or in the bull when i is "bull". */
function inZone(p: P, i: number | "bull", k: number, bullR: number, R: number): boolean {
  const r = Math.hypot(p.x, p.y);
  if (i === "bull") return r <= bullR - 5;
  if (r < bullR + 5 || r > R - 5) return false;
  const span = 360 / k;
  for (const edge of [-90 + (i - 1) * span, -90 + i * span]) {
    const e = polar(1, edge);
    if (Math.abs(p.x * e.y - p.y * e.x) < 5 && p.x * e.x + p.y * e.y > 0) return false;
  }
  let a = (Math.atan2(p.y, p.x) * 180) / Math.PI + 90;
  a = ((a % 360) + 360) % 360;
  return a > (i - 1) * span && a < i * span;
}

/**
 * roundOf lays out a round board at its radius: the labels of its scores,
 * then each dart, in the order of its hits, at the first of its candidate
 * places whose tip is well inside its ring or part and whose dart covers no
 * label and no other dart. Darts lean up and to the right, so the scores of
 * the rings stand below the centre, where no dart reaches over them; a hit
 * centre or bull's-eye moves its score down to leave its upper half to the
 * darts. The candidates of a ring are spread round it, each ring turned from
 * the last, so that darts stand apart.
 */
function roundOf(b: Board, R: number): Round {
  const hits = b.hits ?? [];
  const labels: Label[] = [];
  const tips: P[] = [];
  const k_ = dartScale(R);
  if (b.rings) {
    const k = b.rings.length;
    const band = R / k;
    const size = Math.min(18, Math.floor(band * 0.75));
    const hitCentre = hits.includes(1);
    b.rings.forEach((s, j) => {
      const at = j === 0 ? { x: 0, y: hitCentre ? band * 0.52 : 0 } : { x: 0, y: (j + 0.5) * band };
      labels.push(labelOf(s, at, size));
    });
    const boxes = labels.map((l) => l.box);
    for (const ring of hits) {
      const j = ring as number;
      const many = hits.filter((h) => h === j).length;
      const base = 200 + 47 * j;
      const radii = j === 1 ? [0.45 * band, 0.25 * band, 0.65 * band] : [(j - 0.5) * band];
      const angles = [
        ...Array.from({ length: many }, (_, i) => base + (i * 360) / many),
        ...Array.from({ length: 36 }, (_, i) => base + 5 + i * 10),
      ];
      const spot = radii
        .flatMap((r) => angles.map((a) => polar(r, a)))
        .find((p) => inRing(p, j, band) && clearOf(p, tips, boxes, k_));
      if (!spot) return { R, k: k_, band, bullR: 0, labels, tips, short: j };
      tips.push(spot);
    }
    return { R, k: k_, band, bullR: 0, labels, tips };
  }
  const zones = b.zones!;
  const k = zones.length;
  const bullR = b.bull !== undefined ? R * 0.28 : 0;
  const span = 360 / k;
  const size = Math.min(18, Math.floor((R - bullR) * 0.3));
  const at = bullR > 0 ? (bullR + R) / 2 : R * 0.6;
  zones.forEach((s, i) => {
    labels.push(labelOf(s, polar(at, -90 + (i + 0.5) * span), size));
  });
  const hitBull = hits.includes("bull");
  if (b.bull !== undefined)
    labels.push(
      labelOf(
        b.bull,
        { x: 0, y: hitBull ? bullR * 0.52 : 0 },
        Math.min(18, Math.floor(bullR * 0.6)),
      ),
    );
  const boxes = labels.map((l) => l.box);
  for (const zone of hits) {
    const candidates: P[] = [];
    if (zone === "bull") {
      for (const r of [0.5, 0.3, 0.7])
        for (let a = 0; a < 360; a += 20) candidates.push(polar(bullR * r, 200 + a));
    } else {
      const from = -90 + (zone - 1) * span;
      for (const r of [0.78, 0.5, 0.64, 0.9, 0.36])
        for (const f of [0.3, 0.7, 0.5, 0.15, 0.85, 0.4, 0.6]) {
          const rr = bullR + (R - bullR) * r;
          if (rr > bullR + 6) candidates.push(polar(rr, from + f * span));
        }
    }
    const spot = candidates.find(
      (p) => inZone(p, zone, k, bullR, R) && clearOf(p, tips, boxes, k_),
    );
    if (!spot) return { R, k: k_, band: 0, bullR, labels, tips, short: zone };
    tips.push(spot);
  }
  return { R, k: k_, band: 0, bullR, labels, tips };
}

/** The layout of a ring toss board. */
type Toss = { pitch: number; width: number };

/** perRowOf is how many of t boards stand in a row: four stand in two rows of two. */
function perRowOf(t: number): number {
  return t === 4 ? 2 : t;
}

/** roomOf is how wide the pegs of a ring toss board may spread when t boards stand together. */
function roomOf(t: number): number {
  const perRow = perRowOf(t);
  return Math.floor((640 - 2 * margin - (perRow - 1) * 24) / perRow) - 24;
}

function tossOf(b: Board, room: number): Toss {
  const k = b.pegs!.length;
  const pitch = Math.min(84, Math.floor(room / k));
  return { pitch, width: k * pitch + 24 };
}

// --- drawing ------------------------------------------------------------------

function drawDart(pen: Pen, tip: P, color: ColorName, k: number): void {
  const c = colors[color];
  const at = (t: number, side = 0) => along(tip, t, side, k);
  const parts =
    el("path", {
      d: poly([tip, at(9)], false),
      stroke: ink,
      "stroke-width": 2.2,
      "stroke-linecap": "round",
    }) +
    el("path", {
      d: poly([at(8, -2.8), at(20, -3.4), at(20, 3.4), at(8, 2.8)]),
      fill: colors.gray.fill,
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    }) +
    el("path", { d: poly([at(20), at(27)], false), stroke: ink, "stroke-width": 2 }) +
    el("path", {
      d: poly([at(22), at(28, -7.5), at(33, -6.5), at(31)]),
      fill: c.fill,
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    }) +
    el("path", {
      d: poly([at(22), at(28, 7.5), at(33, 6.5), at(31)]),
      fill: c.fill,
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    }) +
    el("circle", {
      cx: tip.x,
      cy: tip.y,
      r: 2.8 * k,
      fill: ink,
      stroke: "#ffffff",
      "stroke-width": 1,
    });
  pen.add(`<g class="dart">${parts}</g>`);
}

function drawLabel(pen: Pen, s: Score, l: Label, fill: ColorName): void {
  const { score, ask } = scoreOf(s);
  if (ask) drawThing(pen, { ask: true }, l.at.x, l.at.y, l.size + 6);
  else pen.text(l.at.x, l.at.y, String(score), { size: l.size, fill: textOn(fill) });
}

function sectorPath(r0: number, r1: number, a0: number, a1: number): string {
  const p0 = polar(r1, a0);
  const p1 = polar(r1, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  if (r0 <= 0)
    return `M0 0L${n(p0.x)} ${n(p0.y)}A${n(r1)} ${n(r1)} 0 ${large} 1 ${n(p1.x)} ${n(p1.y)}Z`;
  const q0 = polar(r0, a0);
  const q1 = polar(r0, a1);
  return `M${n(q0.x)} ${n(q0.y)}L${n(p0.x)} ${n(p0.y)}A${n(r1)} ${n(r1)} 0 ${large} 1 ${n(p1.x)} ${n(p1.y)}L${n(q1.x)} ${n(q1.y)}A${n(r0)} ${n(r0)} 0 ${large} 0 ${n(q0.x)} ${n(q0.y)}Z`;
}

/** drawRound draws a round board centred at 0, 0 and gives the box it takes. */
function drawRound(pen: Pen, b: Board, R: number): Rect {
  const round = roundOf(b, R);
  if (b.rings) {
    const k = b.rings.length;
    for (let j = k; j >= 1; j--) {
      const s = scoreOf(b.rings[j - 1]!);
      pen.el("circle", {
        cx: 0,
        cy: 0,
        r: j * round.band,
        fill: colors[s.color ?? ringColors[j - 1]!].fill,
        stroke: ink,
        "stroke-width": j === k ? outline : 2,
        class: "ring",
      });
    }
    b.rings.forEach((s, j) => {
      drawLabel(pen, s, round.labels[j]!, scoreOf(s).color ?? ringColors[j]!);
    });
  } else {
    const zones = b.zones!;
    const span = 360 / zones.length;
    zones.forEach((s, i) => {
      pen.el("path", {
        d: sectorPath(round.bullR, R, -90 + i * span, -90 + (i + 1) * span),
        fill: colors[scoreOf(s).color ?? zoneColors[i % zoneColors.length]!].fill,
        stroke: ink,
        "stroke-width": 2,
        "stroke-linejoin": "round",
        class: "zone",
      });
    });
    pen.el("circle", { cx: 0, cy: 0, r: R, fill: "none", stroke: ink, "stroke-width": outline });
    if (b.bull !== undefined)
      pen.el("circle", {
        cx: 0,
        cy: 0,
        r: round.bullR,
        fill: colors[scoreOf(b.bull).color ?? "yellow"].fill,
        stroke: ink,
        "stroke-width": 2,
        class: "bull",
      });
    zones.forEach((s, i) => {
      drawLabel(pen, s, round.labels[i]!, scoreOf(s).color ?? zoneColors[i % zoneColors.length]!);
    });
    if (b.bull !== undefined)
      drawLabel(pen, b.bull, round.labels[zones.length]!, scoreOf(b.bull).color ?? "yellow");
  }
  for (const tip of round.tips) drawDart(pen, tip, b.color ?? "green", round.k);
  const boxes = round.tips.map((tip) => dartBox(tip, round.k));
  return {
    x0: Math.min(-R - 2, ...boxes.map((x) => x.x0)),
    y0: Math.min(-R - 2, ...boxes.map((x) => x.y0)),
    x1: Math.max(R + 2, ...boxes.map((x) => x.x1)),
    y1: Math.max(R + 2, ...boxes.map((x) => x.y1)),
  };
}

/** drawToss draws a ring toss board, its left end at 0 and its floor at 0, and gives its box. */
function drawToss(pen: Pen, b: Board, toss: Toss): Rect {
  const pegs = b.pegs!;
  const hoop = colors[b.color ?? "red"];
  const pegH = 104;
  const board = { y0: -18, y1: 14 };
  pen.el("rect", {
    x: 0,
    y: board.y0,
    width: toss.width,
    height: board.y1 - board.y0,
    rx: 8,
    fill: colors.brown.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  pegs.forEach((peg, i) => {
    const cx = 12 + (i + 0.5) * toss.pitch;
    const foot = board.y0 + 6;
    const hoops = peg.hoops ?? 0;
    const ring = (h: number, half: "back" | "front") => {
      const y = foot - 7 - h * 12;
      const rx = Math.min(26, toss.pitch / 2 - 6);
      const d =
        half === "back"
          ? `M${n(cx - rx)} ${n(y)}A${n(rx)} 7 0 0 1 ${n(cx + rx)} ${n(y)}`
          : `M${n(cx - rx)} ${n(y)}A${n(rx)} 7 0 0 0 ${n(cx + rx)} ${n(y)}`;
      pen.el("path", {
        d,
        fill: "none",
        stroke: ink,
        "stroke-width": 8.5,
        "stroke-linecap": "round",
      });
      pen.el("path", {
        d,
        fill: "none",
        stroke: hoop.fill,
        "stroke-width": 4.5,
        "stroke-linecap": "round",
        ...(half === "front" ? { class: "hoop" } : {}),
      });
    };
    for (let h = 0; h < hoops; h++) ring(h, "back");
    pen.el("path", {
      d: `M${n(cx - 6)} ${n(foot)}V${n(foot - pegH + 6)}A6 6 0 0 1 ${n(cx + 6)} ${n(foot - pegH + 6)}V${n(foot)}Z`,
      fill: colors.yellow.fill,
      stroke: ink,
      "stroke-width": 2,
      class: "peg",
    });
    for (let h = 0; h < hoops; h++) ring(h, "front");
    const tag = { y: (board.y0 + board.y1) / 2 + 22 };
    if (peg.ask) drawThing(pen, { ask: true }, cx, tag.y, 30);
    else {
      const w = Math.max(28, textWidth(String(peg.score), 17) + 12);
      pen.el("rect", {
        x: cx - w / 2,
        y: tag.y - 13,
        width: w,
        height: 26,
        rx: 7,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 2,
      });
      pen.text(cx, tag.y, String(peg.score), { size: 17 });
    }
  });
  return { x0: 0, y0: board.y0 - pegH, x1: toss.width, y1: board.y1 + 28 };
}

/** drawBelow writes a board's name and its score under it, and gives the height they take. */
function drawBelow(pen: Pen, b: Board, cx: number, y: number): number {
  let h = 0;
  if (b.label) {
    pen.text(cx, y + 14, b.label, { size: 18 });
    h += 28;
  }
  if (b.total !== undefined) {
    const top = y + h + 4;
    if (b.total === "ask") drawThing(pen, { ask: true }, cx, top + 17, 36);
    else {
      const w = Math.max(40, textWidth(String(b.total), 20) + 18);
      pen.el("rect", {
        x: cx - w / 2,
        y: top,
        width: w,
        height: 34,
        rx: 9,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 2,
        class: "total",
      });
      pen.text(cx, top + 17, String(b.total), { size: 20 });
    }
    h += 40;
  }
  return h;
}

// --- checking -------------------------------------------------------------------

function checkScore(s: unknown, path: string, problems: Problems): void {
  if (typeof s === "number") {
    int(s, path, problems, 0, scoreMost);
    return;
  }
  if (!isObj(s)) {
    problems.push(
      `${path}: must be a score, a whole number, or {"score", "color"}, or {"ask": true}`,
    );
    return;
  }
  only(s, ["score", "ask", "color"], path, problems);
  if (s.ask !== undefined && s.ask !== true)
    problems.push(`${path}.ask: must be true, or left out`);
  if (s.ask === true) {
    if (s.score !== undefined)
      problems.push(`${path}.score: an asked score shows none; leave it out`);
  } else int(s.score, `${path}.score`, problems, 0, scoreMost);
  if (s.color !== undefined && !isColor(s.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
}

function checkBoard(b: unknown, path: string, t: number, problems: Problems): void {
  if (!isObj(b)) {
    problems.push(`${path}: must be a board: rings, zones or pegs`);
    return;
  }
  only(b, ["rings", "zones", "bull", "pegs", "hits", "color", "label", "total"], path, problems);
  const shapes = ["rings", "zones", "pegs"].filter((m) => b[m] !== undefined);
  if (shapes.length !== 1) {
    problems.push(
      `${path}: has exactly one of rings, zones and pegs${shapes.length > 1 ? `, not ${shapes.join(" and ")}` : ""}`,
    );
    return;
  }
  const before = problems.length;
  const R = radiusOf(t);
  if (b.rings !== undefined) {
    const most = Math.min(6, Math.floor(R / leastBand));
    const rings = list(b.rings, `${path}.rings`, problems, 2, 6);
    if (rings.length > most && rings.length <= 6)
      problems.push(
        `${path}.rings: ${rings.length} rings are too thin when ${t} boards stand together; at most ${most}`,
      );
    rings.forEach((s, j) => {
      checkScore(s, `${path}.rings[${j}]`, problems);
    });
  }
  if (b.zones !== undefined)
    list(b.zones, `${path}.zones`, problems, 2, 8).forEach((s, j) => {
      checkScore(s, `${path}.zones[${j}]`, problems);
    });
  if (b.bull !== undefined) {
    if (b.zones === undefined)
      problems.push(`${path}.bull: only a board of zones has a bull's-eye`);
    else checkScore(b.bull, `${path}.bull`, problems);
  }
  if (b.pegs !== undefined) {
    const most = Math.min(6, Math.floor(roomOf(t) / 44));
    const pegs = list(b.pegs, `${path}.pegs`, problems, 2, 6);
    if (pegs.length > most && pegs.length <= 6)
      problems.push(
        `${path}.pegs: ${pegs.length} pegs do not fit when ${t} boards stand together; at most ${most}`,
      );
    pegs.forEach((p, j) => {
      const at = `${path}.pegs[${j}]`;
      if (!isObj(p)) {
        problems.push(`${at}: must be a peg: a score, and the hoops on it`);
        return;
      }
      only(p, ["score", "ask", "hoops"], at, problems);
      if (p.ask !== undefined && p.ask !== true)
        problems.push(`${at}.ask: must be true, or left out`);
      if (p.ask === true) {
        if (p.score !== undefined)
          problems.push(`${at}.score: an asked score shows none; leave it out`);
      } else int(p.score, `${at}.score`, problems, 0, scoreMost);
      if (p.hoops !== undefined) int(p.hoops, `${at}.hoops`, problems, 0, mostHoops);
    });
    if (b.hits !== undefined)
      problems.push(`${path}.hits: a ring toss board counts hoops on its pegs, not hits`);
  }
  if (b.hits !== undefined && b.pegs === undefined) {
    const k = Array.isArray(b.rings) ? b.rings.length : Array.isArray(b.zones) ? b.zones.length : 0;
    list(b.hits, `${path}.hits`, problems, 1, mostHits).forEach((h, j) => {
      const at = `${path}.hits[${j}]`;
      if (h === "bull") {
        if (b.bull === undefined) problems.push(`${at}: the board has no bull's-eye`);
        return;
      }
      int(h, at, problems, 1, k);
    });
  }
  if (b.color !== undefined && !isColor(b.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  if (b.label !== undefined) text(b.label, `${path}.label`, problems, labelMost);
  if (b.total !== undefined && b.total !== "ask") int(b.total, `${path}.total`, problems, 0, 9999);
  if (problems.length > before) return;
  const board = b as unknown as Board;
  if (board.pegs === undefined && (board.hits?.length ?? 0) > 0) {
    const region = roundOf(board, R).short;
    if (region !== undefined) {
      const where =
        region === "bull" ? "the bull's-eye" : board.rings ? `ring ${region}` : `zone ${region}`;
      const asked = (board.hits ?? []).filter((h) => h === region).length;
      const most = capacityOf(board, R, region, asked);
      const fit = most === 0 ? "none fits" : most === 1 ? "only 1 fits" : `at most ${most} fit`;
      problems.push(
        `${path}.hits: ${asked} ${asked === 1 ? "dart does" : "darts do"} not fit in ${where}; ${fit} there at this size`,
      );
    }
  }
  if (typeof board.total === "number") {
    const sum = sumOf(board);
    if (sum !== undefined && sum !== board.total)
      problems.push(
        `${path}.total: the ${board.pegs ? "hoops" : "darts"} score ${sum}, not ${board.total}`,
      );
  }
}

/**
 * capacityOf is how many of its darts a region takes at most, the board's
 * other hits as they are: the most that a refusal may promise will pass.
 */
function capacityOf(b: Board, R: number, region: number | "bull", asked: number): number {
  for (let m = asked - 1; m > 0; m--) {
    let drop = asked - m;
    const hits = [...(b.hits ?? [])]
      .reverse()
      .filter((h) => !(h === region && drop-- > 0))
      .reverse();
    if (roundOf({ ...b, hits }, R).short === undefined) return m;
  }
  return 0;
}

/** sumOf is what a board's darts or hoops score, or undefined when a score they need is asked. */
export function sumOf(b: Board): number | undefined {
  if (b.pegs) {
    let sum = 0;
    for (const p of b.pegs) {
      if ((p.hoops ?? 0) === 0) continue;
      if (p.ask) return undefined;
      sum += (p.score ?? 0) * (p.hoops ?? 0);
    }
    return sum;
  }
  let sum = 0;
  for (const h of b.hits ?? []) {
    const s = scoreOf(h === "bull" ? b.bull! : (b.rings ?? b.zones)![h - 1]!);
    if (s.ask) return undefined;
    sum += s.score ?? 0;
  }
  return sum;
}

// --- words ----------------------------------------------------------------------------

function an(words: string): string {
  return `${/^[aeiou]/.test(words) ? "an" : "a"} ${words}`;
}

function joinAnd(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function worth(s: Score): string {
  const { score, ask } = scoreOf(s);
  return ask ? 'marked "?"' : `worth ${score}`;
}

function ordinal(i: number): string {
  const end =
    i % 10 === 1 && i !== 11
      ? "st"
      : i % 10 === 2 && i !== 12
        ? "nd"
        : i % 10 === 3 && i !== 13
          ? "rd"
          : "th";
  return `${i}${end}`;
}

function sayBoard(b: Board): string {
  const out: string[] = [];
  const dart = colors[b.color ?? (b.pegs ? "red" : "green")].word;
  if (b.rings) {
    const k = b.rings.length;
    const parts = b.rings.map((s, j) => {
      const c = colors[scoreOf(s).color ?? ringColors[j]!].word;
      return j === 0 ? `${an(c)} centre ${worth(s)}` : `${an(c)} ring ${worth(s)}`;
    });
    out.push(`a target of ${k} rings; from the centre out: ${joinAnd(parts)}.`);
    const hits = b.hits ?? [];
    if (hits.length > 0) {
      const counts = b.rings
        .map((s, j) => ({ j: j + 1, s, k: hits.filter((h) => h === j + 1).length }))
        .filter((x) => x.k > 0)
        .map(({ j, s, k: m }) => {
          const c = colors[scoreOf(s).color ?? ringColors[j - 1]!].word;
          return `${m} in the ${c} ${j === 1 ? "centre" : "ring"} (${scoreOf(s).ask ? "?" : scoreOf(s).score})`;
        });
      out.push(
        `${hits.length} ${dart} dart${hits.length === 1 ? " has" : "s have"} hit it: ${joinAnd(counts)}.`,
      );
    }
  } else if (b.zones) {
    const k = b.zones.length;
    const parts = b.zones.map(
      (s, i) =>
        `${an(colors[scoreOf(s).color ?? zoneColors[i % zoneColors.length]!].word)} part ${worth(s)}`,
    );
    out.push(
      `a round target cut into ${k} equal parts; clockwise from the top: ${joinAnd(parts)}.`,
    );
    if (b.bull !== undefined)
      out.push(
        `In the middle, ${an(colors[scoreOf(b.bull).color ?? "yellow"].word)} circle ${worth(b.bull)}.`,
      );
    const hits = b.hits ?? [];
    if (hits.length > 0) {
      const places: string[] = [];
      if (hits.includes("bull")) {
        const s = scoreOf(b.bull!);
        places.push(
          `${hits.filter((h) => h === "bull").length} in the middle circle (${s.ask ? "?" : s.score})`,
        );
      }
      b.zones.forEach((s, i) => {
        const m = hits.filter((h) => h === i + 1).length;
        if (m === 0) return;
        const c = colors[scoreOf(s).color ?? zoneColors[i % zoneColors.length]!].word;
        places.push(`${m} in the ${c} part (${scoreOf(s).ask ? "?" : scoreOf(s).score})`);
      });
      out.push(
        `${hits.length} ${dart} dart${hits.length === 1 ? " has" : "s have"} hit it: ${joinAnd(places)}.`,
      );
    }
  } else {
    const pegs = b.pegs!;
    out.push(
      `a ring toss board with ${pegs.length} pegs in a row, worth from the left ${joinAnd(pegs.map((p) => (p.ask ? "?" : String(p.score))))}.`,
    );
    const on = pegs
      .map((p, i) => ({ i, k: p.hoops ?? 0, p }))
      .filter((x) => x.k > 0)
      .map(({ i, k, p }) => `${k} on the ${ordinal(i + 1)} peg (${p.ask ? "?" : p.score})`);
    const total = pegs.reduce((s, p) => s + (p.hoops ?? 0), 0);
    out.push(
      total === 0
        ? "No hoop is on a peg."
        : `${total} ${dart} hoop${total === 1 ? " is" : "s are"} on the pegs: ${joinAnd(on)}${on.length < pegs.length ? "; the other pegs have none" : ""}.`,
    );
  }
  if (b.total !== undefined)
    out.push(
      b.total === "ask"
        ? "Under it, a question mark for its score."
        : `Under it, the score ${b.total}.`,
    );
  return out.join(" ");
}

export const target: Kind = {
  kind: "target",
  members: ["kind", "targets"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const boards = list(scene.targets, "targets", problems, 1, mostTargets);
    boards.forEach((b, i) => {
      checkBoard(b, `targets[${i}]`, boards.length, problems);
    });
  },
  draw(scene: Obj, pen: Pen): Drawn {
    const boards = (scene as unknown as TargetScene).targets;
    const t = boards.length;
    const R = radiusOf(t);
    const perRow = perRowOf(t);
    const room = roomOf(t);
    const drawn = boards.map((b) => {
      const sub = pen.sub();
      const toss = b.pegs ? tossOf(b, room) : undefined;
      const box = toss ? drawToss(sub, b, toss) : drawRound(sub, b, R);
      const below = pen.sub();
      const h = drawBelow(below, b, 0, 0);
      // The middle of the board itself, which its name and score stand under.
      return { sub, box, below, h, middle: toss ? toss.width / 2 : 0 };
    });
    // Boards of a row share the line of their centres, or of their floors, and the line of their names.
    let y = margin;
    let width = 0;
    for (let row = 0; row * perRow < t; row++) {
      const items = drawn.slice(row * perRow, row * perRow + perRow);
      const up = Math.max(...items.map((d) => -d.box.y0));
      const down = Math.max(...items.map((d) => d.box.y1));
      const belowH = Math.max(...items.map((d) => d.h));
      let x = margin;
      for (const d of items) {
        const ox = x - d.box.x0;
        pen.place(d.sub, ox, y + up);
        pen.place(d.below, ox + d.middle, y + up + down + 8);
        x += d.box.x1 - d.box.x0 + 24;
      }
      width = Math.max(width, x - 24 + margin);
      y += up + down + (belowH > 0 ? belowH + 8 : 0) + 16;
    }
    return { width, height: y - 16 + margin };
  },
  describe(scene: Obj) {
    const boards = (scene as unknown as TargetScene).targets;
    if (boards.length === 1) {
      const b = boards[0]!;
      const s = sayBoard(b);
      return `${b.label ? `"${b.label}": ` : ""}${s[0]!.toUpperCase()}${s.slice(1)}`;
    }
    const rows =
      boards.length === 4 ? "4 boards in two rows of two" : `${boards.length} boards side by side`;
    return `${rows}. ${boards
      .map((b, i) => `Board ${i + 1}${b.label ? `, "${b.label}"` : ""}: ${sayBoard(b)}`)
      .join(" ")}`;
  },
};
