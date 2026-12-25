import type { Drawn, Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems, text } from "../read.ts";
import { colorsRu, coloured, counted, listRu, noun, ordinalRu, plural } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { el, n, type P, poly } from "../svg.ts";
import { drawThing } from "../things.ts";
import { article } from "../words.ts";

/**
 * A target: a round board of rings, from the centre out, each with its
 * score; or a round board cut into equal parts, clockwise from the top, with
 * a bull's-eye in the middle or not; or a ring toss board, pegs in a row,
 * each with its score. Darts that hit a board are named by the ring or the
 * part they hit, and the picture draws each dart whole inside it, tip, body
 * and flights, crossing into no other ring or part and never past the board's
 * edge: leaning the same way where it fits, else along its ring, and shorter
 * where it must; none covers a score or another dart. Hoops on a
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
const scoreMost = largestNumber;
/** The largest score that every ring, part and peg has room for. */
const scoreSure = 999;
/** The way a dart leans where it fits so, from its tip to its flights. */
const lean: P = { x: Math.sin((40 * Math.PI) / 180), y: -Math.cos((40 * Math.PI) / 180) };
/** How far a dart's outline keeps from the lines of its ring or part. */
const clearance = 3;

/**
 * radiusOf is the radius of each of t round boards: they stand in a row, four
 * in two rows of two, so that a row keeps within the widest picture.
 */
export function radiusOf(t: number): number {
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

/** A dart as drawn: its tip, the way from its tip to its flights, and its scale. */
export type Dart = { tip: P; d: P; k: number };

/** along is a point of a dart: t along it from its tip, side across it, at its scale. */
function along(dart: Dart, t: number, side = 0): P {
  const { tip, d, k } = dart;
  return {
    x: tip.x + k * (d.x * t - d.y * side),
    y: tip.y + k * (d.y * t + d.x * side),
  };
}

/** dartScale is how large a board's darts are drawn: larger on a larger board. */
function dartScale(R: number): number {
  return Math.max(0.9, Math.min(1.25, R / 115));
}

/**
 * dartOutline is a polygon round all a dart draws — the ball of its tip, its barrel and its
 * flights, with their strokes —, in order round it.
 */
export function dartOutline(dart: Dart): P[] {
  const r = 2.8 * dart.k + 0.5;
  const ball = [-0.5, -0.25, 0, 0.25, 0.5].map((f) => {
    const a = Math.PI * (1 + f);
    return {
      x: dart.tip.x + r * (dart.d.x * Math.cos(a) - dart.d.y * Math.sin(a)),
      y: dart.tip.y + r * (dart.d.y * Math.cos(a) + dart.d.x * Math.sin(a)),
    };
  });
  const side = (sign: number) =>
    (
      [
        [8, 3.6],
        [20, 4.2],
        [28, 8.4],
        [33.8, 7.4],
      ] as const
    ).map(([t, w]) => along(dart, t, sign * w));
  return [...ball, ...side(1), along(dart, 34), ...side(-1).reverse()];
}

/** A region of a round board: a ring between two radii, cut to a part between two angles or not. */
export type Region = { r0: number; r1: number; from?: number; to?: number };

/** fitsIn tells whether a dart lies whole inside a region, clear of its lines. */
export function fitsIn(dart: Dart, region: Region, m = clearance): boolean {
  const out = dartOutline(dart);
  if (out.some((p) => Math.hypot(p.x, p.y) > region.r1 - m)) return false;
  if (region.r0 > 0) {
    const o = { x: 0, y: 0 };
    for (let i = 0; i < out.length; i++)
      if (pointSegment(o, out[i]!, out[(i + 1) % out.length]!) < region.r0 + m) return false;
  }
  if (region.from !== undefined && region.to !== undefined) {
    const a = polar(1, region.from);
    const b = polar(1, region.to);
    for (const p of out) if (a.x * p.y - a.y * p.x < m || b.x * p.y - b.y * p.x > -m) return false;
  }
  return true;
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
function capsules(dart: Dart): { a: P; b: P; r: number }[] {
  return [
    { a: dart.tip, b: along(dart, 20), r: 4 * dart.k },
    { a: along(dart, 20), b: along(dart, 33), r: 8 * dart.k },
  ];
}

function clearOf(dart: Dart, darts: readonly Dart[], labels: readonly Rect[]): boolean {
  const mine = capsules(dart);
  for (const other of darts)
    for (const c of capsules(other))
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

/** The layout of a round board: its rings or parts, their labels, and each dart as drawn. */
export type Round = {
  R: number;
  band: number;
  bullR: number;
  labels: Label[];
  darts: Dart[];
  /** Each dart's region, in the order of the darts. */
  regions: Region[];
  short?: number | "bull";
};

/** The scales a dart is tried at, the board's own first, down to the shortest a dart is drawn. */
function scalesOf(R: number): number[] {
  const k = dartScale(R);
  return [k, k * 0.85, k * 0.72, 0.62, 0.55].filter((x, i, all) => i === 0 || x < all[i - 1]!);
}

/**
 * place finds a dart of scale k for a region: first leaning the common way with its tip at one
 * of the spots, then lying along the ring, its middle at one of the spots, then at other turns;
 * the first whole inside the region, clear of the labels and of the darts placed before.
 */
function place(
  region: Region,
  spots: readonly P[],
  k: number,
  darts: readonly Dart[],
  labels: readonly Rect[],
): Dart | undefined {
  const turns = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180].map(
    (t) => (t * Math.PI) / 180,
  );
  {
    const tries: Dart[] = spots.map((tip) => ({ tip, d: lean, k }));
    for (const mid of spots) {
      const r = Math.hypot(mid.x, mid.y);
      if (r === 0) continue;
      // Along the ring, the flights the higher end.
      let d = { x: -mid.y / r, y: mid.x / r };
      if (d.y > 0 || (d.y === 0 && d.x < 0)) d = { x: -d.x, y: -d.y };
      tries.push({ tip: { x: mid.x - d.x * 17 * k, y: mid.y - d.y * 17 * k }, d, k });
    }
    for (const turn of turns.slice(1))
      for (const mid of spots) {
        const d = {
          x: lean.x * Math.cos(turn) - lean.y * Math.sin(turn),
          y: lean.x * Math.sin(turn) + lean.y * Math.cos(turn),
        };
        tries.push({ tip: { x: mid.x - d.x * 17 * k, y: mid.y - d.y * 17 * k }, d, k });
      }
    return tries.find((t) => fitsIn(t, region) && clearOf(t, darts, labels));
  }
}

/**
 * roundOf lays out a round board at its radius, its darts all of one size: the largest, from
 * the board's own down, at which every dart fits; where none does, the layout at the smallest
 * says which ring or part could not take its darts.
 */
export function roundOf(b: Board, R: number): Round {
  let last: Round | undefined;
  for (const k of scalesOf(R)) {
    last = layAt(b, R, k);
    if (last.short === undefined) return last;
  }
  return last!;
}

/**
 * layAt lays out a round board at its radius, its darts at scale k: the labels of its scores,
 * then each dart, in the order of its hits, whole inside its ring or part,
 * covering no label and no other dart. The scores of the rings stand below
 * the centre; a hit centre or bull's-eye moves its score down to leave its
 * upper half to the darts. The spots of a ring are spread round it, each ring
 * turned from the last, so that darts stand apart.
 */
function layAt(b: Board, R: number, k_: number): Round {
  const hits = b.hits ?? [];
  const labels: Label[] = [];
  const darts: Dart[] = [];
  const regions: Region[] = [];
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
      const radii = j === 1 ? [0.45 * band, 0.25 * band, 0.65 * band, 0] : [(j - 0.5) * band];
      const angles = [
        ...Array.from({ length: many }, (_, i) => base + (i * 360) / many),
        ...Array.from({ length: 36 }, (_, i) => base + 5 + i * 10),
      ];
      const region = { r0: (j - 1) * band, r1: j * band };
      const spots = radii.flatMap((r) => angles.map((a) => polar(r, a)));
      const dart = place(region, spots, k_, darts, boxes);
      if (!dart) return { R, band, bullR: 0, labels, darts, regions, short: j };
      darts.push(dart);
      regions.push(region);
    }
    return { R, band, bullR: 0, labels, darts, regions };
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
    const spots: P[] = [];
    let region: Region;
    if (zone === "bull") {
      region = { r0: 0, r1: bullR };
      for (const r of [0.5, 0.3, 0.7])
        for (let a = 0; a < 360; a += 20) spots.push(polar(bullR * r, 200 + a));
      spots.push({ x: 0, y: 0 });
    } else {
      const from = -90 + (zone - 1) * span;
      region = { r0: bullR, r1: R, from, to: from + span };
      for (const r of [0.78, 0.5, 0.64, 0.9, 0.36])
        for (const f of [0.3, 0.7, 0.5, 0.15, 0.85, 0.4, 0.6]) {
          const rr = bullR + (R - bullR) * r;
          if (rr > bullR + 6) spots.push(polar(rr, from + f * span));
        }
    }
    const dart = place(region, spots, k_, darts, boxes);
    if (!dart) return { R, band: 0, bullR, labels, darts, regions, short: zone };
    darts.push(dart);
    regions.push(region);
  }
  return { R, band: 0, bullR, labels, darts, regions };
}

/** holdsLabel tells whether a region of a round board holds the box of a label within its lines. */
function holdsLabel({ box }: Label, { r0, r1, from, to }: Region): boolean {
  const corners = [box.x0, box.x1].flatMap((x) => [box.y0, box.y1].map((y) => ({ x, y })));
  if (corners.some((p) => Math.hypot(p.x, p.y) > r1 - 1)) return false;
  const near = {
    x: Math.max(box.x0, Math.min(0, box.x1)),
    y: Math.max(box.y0, Math.min(0, box.y1)),
  };
  if (r0 > 0 && Math.hypot(near.x, near.y) < r0 + 1) return false;
  if (from === undefined || to === undefined) return true;
  const a = polar(1, from);
  const b = polar(1, to);
  return corners.every((p) => a.x * p.y - a.y * p.x > 1 && b.x * p.y - b.y * p.x < -1);
}

/** checkScores records a long score with no room in its ring, its part or on its peg. */
function checkScores(b: Board, t: number, path: string, problems: Problems): void {
  const tell = (at: string, score: number) =>
    problems.push(`${path}.${at}: has no room for ${score}; draw fewer, or a shorter score`);
  if (b.pegs) {
    const { pitch } = tossOf(b, roomOf(t));
    b.pegs.forEach((p, j) => {
      if ((p.score ?? 0) > scoreSure && pegTag(p.score!) > pitch - 4)
        tell(`pegs[${j}].score`, p.score!);
    });
    return;
  }
  const R = radiusOf(t);
  const { labels, band, bullR } = roundOf(b, R);
  const scores = b.rings ?? [...b.zones!, ...(b.bull !== undefined ? [b.bull] : [])];
  const span = 360 / (b.zones?.length ?? 1);
  scores.forEach((s, j) => {
    const { score = 0 } = scoreOf(s);
    if (score <= scoreSure) return;
    const bull = b.zones !== undefined && j === b.zones.length;
    const region: Region = b.rings
      ? { r0: j * band, r1: (j + 1) * band }
      : bull
        ? { r0: 0, r1: bullR }
        : { r0: bullR, r1: R, from: -90 + j * span, to: -90 + (j + 1) * span };
    if (!holdsLabel(labels[j]!, region))
      tell(b.rings ? `rings[${j}]` : bull ? "bull" : `zones[${j}]`, score);
  });
}

/** pegTag is how wide the tag of a peg's score is. */
const pegTag = (score: number) => Math.max(28, textWidth(String(score), 17) + 12);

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

function drawDart(pen: Pen, dart: Dart, color: ColorName): void {
  const c = colors[color];
  const { tip, k } = dart;
  const at = (t: number, side = 0) => along(dart, t, side);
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

export function sectorPath(r0: number, r1: number, a0: number, a1: number): string {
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
  for (const dart of round.darts) drawDart(pen, dart, b.color ?? "green");
  return { x0: -R - 2, y0: -R - 2, x1: R + 2, y1: R + 2 };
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
      const w = pegTag(peg.score!);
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
    pen.text(cx, y + 14, pen.tongue.own(b.label), { size: 18 });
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
  if (b.total !== undefined && b.total !== "ask") int(b.total, `${path}.total`, problems, 0, 99999);
  if (problems.length > before) return;
  const board = b as unknown as Board;
  checkScores(board, t, path, problems);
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
      return j === 0 ? `${article(c)} centre ${worth(s)}` : `${article(c)} ring ${worth(s)}`;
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
        `${article(colors[scoreOf(s).color ?? zoneColors[i % zoneColors.length]!].word)} part ${worth(s)}`,
    );
    out.push(
      `a round target cut into ${k} equal parts; clockwise from the top: ${joinAnd(parts)}.`,
    );
    if (b.bull !== undefined)
      out.push(
        `In the middle, ${article(colors[scoreOf(b.bull).color ?? "yellow"].word)} circle ${worth(b.bull)}.`,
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

// --- words in Russian ---------------------------------------------------------------

const point = noun("n", "очко", "очка", "очков", "очки");
const dartRu = noun("m", "дротик", "дротика", "дротиков", "дротики");
const hoopRu = noun("n", "кольцо", "кольца", "колец", "кольца");
const ring = hoopRu;
const pegRu = noun("m", "колышек", "колышка", "колышков", "колышки");
const targetRu = noun("f", "мишень", "мишени", "мишеней", "мишени");
const boardRu = noun("n", "поле", "поля", "полей", "поля");

function worthRu(s: Score): string {
  const { score, ask } = scoreOf(s);
  return ask ? "«?»" : counted(score!, point);
}

function valueRu(s: Score): string {
  const { score, ask } = scoreOf(s);
  return ask ? "?" : String(score);
}

/** accusative puts a feminine adjective in the accusative: "синяя" → "синюю", "красная" → "красную". */
const accusative = (word: string) => word.replace(/яя$/, "юю").replace(/ая$/, "ую");

/** ordinalAt is the place of one of six pegs after "на": "на первом", "на третьем". */
function ordinalAt(i: number): string {
  const word = ordinalRu(i);
  return word === "третий" ? "третьем" : `${word.slice(0, -2)}ом`;
}

function hitsRu(b: Board, places: string[]): string {
  const k = b.hits!.length;
  const darts = coloured(b.color ?? "green", dartRu);
  return `В мишень ${k === 1 ? "попал" : "попали"} ${counted(k, darts)}: ${listRu(places)}.`;
}

/**
 * sayBoardRu says a board; a round board of a list, named "Мишень 1" already, starts with its rings
 * or parts.
 */
function sayBoardRu(b: Board, listed = false): string {
  const out: string[] = [];
  if (b.rings) {
    const k = b.rings.length;
    const parts = b.rings.map((s, j) => {
      const c = colorsRu[scoreOf(s).color ?? ringColors[j]!];
      return `${j === 0 ? `${c.m} центр` : `${c.n} кольцо`} — ${worthRu(s)}`;
    });
    out.push(
      `${listed ? counted(k, ring) : `мишень из ${k} ${plural(k, "кольца", "колец", "колец")}`}; от центра наружу: ${listRu(parts)}.`,
    );
    const hits = b.hits ?? [];
    if (hits.length > 0)
      out.push(
        hitsRu(
          b,
          b.rings
            .map((s, j) => ({ j, s, k: hits.filter((h) => h === j + 1).length }))
            .filter((x) => x.k > 0)
            .map(({ j, s, k: m }) => {
              const c = colorsRu[scoreOf(s).color ?? ringColors[j]!];
              return `${m} — в ${j === 0 ? `${c.m} центр` : `${c.n} кольцо`} (${valueRu(s)})`;
            }),
        ),
      );
  } else if (b.zones) {
    const k = b.zones.length;
    const colour = (s: Score, i: number) =>
      colorsRu[scoreOf(s).color ?? zoneColors[i % zoneColors.length]!];
    const parts = b.zones.map((s, i) => `${colour(s, i).f} часть — ${worthRu(s)}`);
    out.push(
      `${listed ? `${k} ${plural(k, "равная часть", "равные части", "равных частей")}` : `круглая мишень, разделённая на ${k} ${plural(k, "равную часть", "равные части", "равных частей")}`}; по часовой стрелке от верха: ${listRu(parts)}.`,
    );
    if (b.bull !== undefined)
      out.push(
        `В середине ${colorsRu[scoreOf(b.bull).color ?? "yellow"].m} круг — ${worthRu(b.bull)}.`,
      );
    const hits = b.hits ?? [];
    if (hits.length > 0) {
      const places: string[] = [];
      if (hits.includes("bull"))
        places.push(
          `${hits.filter((h) => h === "bull").length} — в средний круг (${valueRu(b.bull!)})`,
        );
      b.zones.forEach((s, i) => {
        const m = hits.filter((h) => h === i + 1).length;
        if (m > 0) places.push(`${m} — в ${accusative(colour(s, i).f)} часть (${valueRu(s)})`);
      });
      out.push(hitsRu(b, places));
    }
  } else {
    const pegs = b.pegs!;
    out.push(
      `кольцеброс: ${counted(pegs.length, pegRu)} в ряд, очки слева направо: ${listRu(pegs.map((p) => (p.ask ? "?" : String(p.score))))}.`,
    );
    const on = pegs
      .map((p, i) => ({ i, k: p.hoops ?? 0, p }))
      .filter((x) => x.k > 0)
      .map(({ i, k, p }) => `${k} — на ${ordinalAt(i + 1)} колышке (${p.ask ? "?" : p.score})`);
    const total = pegs.reduce((s, p) => s + (p.hoops ?? 0), 0);
    out.push(
      total === 0
        ? "На колышках нет колец."
        : `На колышках ${counted(total, coloured(b.color ?? "red", hoopRu))}: ${listRu(on)}${on.length < pegs.length ? "; на остальных колышках колец нет" : ""}.`,
    );
  }
  if (b.total !== undefined)
    out.push(b.total === "ask" ? "Внизу знак вопроса вместо счёта." : `Внизу счёт: ${b.total}.`);
  return out.join(" ");
}

function describeRu(boards: readonly Board[], tongue: Tongue): string {
  const label = (b: Board) => (b.label ? `«${tongue.own(b.label)}»` : "");
  if (boards.length === 1) {
    const b = boards[0]!;
    const s = sayBoardRu(b);
    return `${b.label ? `${label(b)}: ` : ""}${s[0]!.toUpperCase()}${s.slice(1)}`;
  }
  const round = boards.every((b) => !b.pegs);
  const one = round ? targetRu : boardRu;
  const rows =
    boards.length === 4
      ? `4 ${one.few} в два ряда по ${round ? "две" : "два"}`
      : `${counted(boards.length, one)} рядом`;
  const name = round ? "Мишень" : "Поле";
  return `${rows}. ${boards
    .map((b, i) => `${name} ${i + 1}${b.label ? `, ${label(b)}` : ""}: ${sayBoardRu(b, round)}`)
    .join(" ")}`;
}

export const target: Kind = {
  kind: "target",
  members: ["kind", "targets"],
  languages: ["en", "ru"],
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
  describe(scene: Obj, tongue: Tongue = english) {
    const boards = (scene as unknown as TargetScene).targets;
    if (tongue.lang === "ru") return describeRu(boards, tongue);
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
