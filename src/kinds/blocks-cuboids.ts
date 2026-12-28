import { SceneError } from "../error.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, listRu, measureRu, measuresRu } from "../ru.ts";
import { type ColorName, colors, ground, ink, isColor, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import type { Xyz } from "./blocks-parts.ts";
import { type Face, type Projector, projector, tones } from "./cubes.ts";

/**
 * Cuboids measured by their edges: a picture of blocks too large to be ruled into cubes of side 1.
 * One to three stand in a row, each in the isometric picture of the kind cubes with the lengths of
 * its width, depth and height written on its edges, in the scene's unit or in none. `ask` puts a
 * question mark on one edge; `bare`, for a cube, writes no lengths at all. `hole` is a hole through
 * the middle, its mouth on the face in sight that it goes through, its two lengths beside the cuboid
 * at a line to it. They are drawn to one scale, but one too small to see beside the others is drawn
 * larger, and the words say so.
 */
export const measures = ["mm", "cm", "dm", "m"] as const;
export type Measure = (typeof measures)[number];
export const edges = ["width", "depth", "height"] as const;
export type Edge = (typeof edges)[number];
/**
 * A hole right through the middle of a cuboid, the way of one edge: `through` "height" goes from top
 * to bottom, "depth" from front to back, "width" from side to side. `size` is how long it is along
 * the other two edges, in the order width, depth, height: [width, depth] of a hole through the height.
 */
export type Hole = { through: Edge; size: [number, number] };
export type Cuboid = {
  size: Xyz;
  color?: ColorName;
  label?: string;
  /** Painted on all six faces, as the words say. */
  painted?: true;
  ask?: Edge;
  bare?: true;
  hole?: Hole;
};
export type CuboidsScene = { kind: "blocks"; cuboids: Cuboid[]; unit?: Measure };

const most = 3;
const longest = 1000;
/** The least an edge is drawn, and the most a cuboid is drawn high and wide, in pixels. */
const least = 18;
const tallest = 280;
const widest = 340;
/** The least a side of a hole is drawn, and the least of the cuboid left on each side of it. */
const leastHole = 8;
const leastWall = 4;
const between = 30;
const labelHigh = 22;
/** The size of the lengths and the names on a sheet: larger on a phone's. */
const sizeOn = (tongue: Tongue): number => (tongue.phone ? 20 : 16);
/** The widths of the contents that a sheet tries, the narrowest first. */
const wideWidths = [640 - 2 * margin] as const;
const narrowWidths = [narrowWide, 460, 520, 570, ...wideWidths] as const;
const across = Math.cos(Math.PI / 6);
const noRoom =
  "cuboids: they do not fit side by side with their lengths; use fewer, closer in size";

export function isCube({ size }: Cuboid): boolean {
  return size.every((v) => v === size[0]);
}

/** acrossHole are the edges a hole through an edge runs along, by their places in size. */
export function acrossHole(through: Edge): [number, number] {
  return [0, 1, 2].filter((k) => edges[k] !== through) as [number, number];
}

/** seenAt tells whether a cuboid is large enough to see at a scale, and its hole with it. */
function seenAt(c: Cuboid, scale: number): boolean {
  if (scale * Math.min(...c.size) < least) return false;
  if (!c.hole) return true;
  const { through, size } = c.hole;
  return acrossHole(through).every(
    (k, i) => scale * size[i]! >= leastHole && (scale * (c.size[k]! - size[i]!)) / 2 >= leastWall,
  );
}

/** leastScale is the least scale at which a cuboid is seen, and its hole with it. */
function leastScale(c: Cuboid): number {
  const whole = least / Math.min(...c.size);
  if (!c.hole) return whole;
  const { through, size } = c.hole;
  const holes = acrossHole(through).flatMap((k, i) => [
    leastHole / size[i]!,
    (2 * leastWall) / (c.size[k]! - size[i]!),
  ]);
  return Math.max(whole, ...holes);
}

// --- the check --------------------------------------------------------------------------------

function checkHole(
  hole: unknown,
  size: readonly unknown[],
  path: string,
  problems: Problems,
): void {
  if (!isObj(hole)) {
    problems.push(`${path}: must be a hole, as {"through": "height", "size": [4, 4]}`);
    return;
  }
  only(hole, ["through", "size"], path, problems, "a hole");
  const before = problems.length;
  const through = oneOf(hole.through, edges, `${path}.through`, problems);
  const sides = list(hole.size, `${path}.size`, problems, 2, 2);
  sides.forEach((v, i) => {
    int(v, `${path}.size[${i}]`, problems, 1, longest);
  });
  if (problems.length > before) return;
  acrossHole(through).forEach((k, i) => {
    if ((sides[i] as number) >= (size[k] as number))
      problems.push(
        `${path}.size[${i}]: must be smaller than the ${edges[k]}, ${size[k]}, which it runs along`,
      );
  });
}

function checkCuboid(c: unknown, path: string, problems: Problems): void {
  if (!isObj(c)) {
    problems.push(`${path}: must be a cuboid, as {"size": [40, 25, 10]}`);
    return;
  }
  only(c, ["size", "color", "label", "painted", "ask", "bare", "hole"], path, problems, "a cuboid");
  const before = problems.length;
  const size = list(c.size, `${path}.size`, problems, 3, 3);
  size.forEach((v, k) => {
    int(v, `${path}.size[${k}]`, problems, 1, longest);
  });
  if (c.hole !== undefined && problems.length === before)
    checkHole(c.hole, size, `${path}.hole`, problems);
  if (c.hole !== undefined && c.bare)
    problems.push(`${path}.hole: a cuboid with no lengths cannot tell those of its hole`);
  if (c.color !== undefined && !isColor(c.color)) problems.push(`${path}.color: must be a colour`);
  if (c.label !== undefined) text(c.label, `${path}.label`, problems, 8);
  for (const flag of ["painted", "bare"] as const)
    if (c[flag] !== undefined && c[flag] !== true)
      problems.push(`${path}.${flag}: must be true, or left out`);
  if (c.painted && (c.color ?? "white") === "white")
    problems.push(`${path}.painted: white paint does not show; give the cuboid a colour`);
  if (c.ask !== undefined) oneOf(c.ask, edges, `${path}.ask`, problems);
  if (c.ask !== undefined && c.bare)
    problems.push(`${path}.ask: a cuboid with no lengths has no edge to ask of`);
  if (c.bare && size.some((v) => v !== size[0]))
    problems.push(`${path}.bare: only a cube stands with no lengths, as they would tell its shape`);
}

export function checkCuboids(scene: Obj, problems: Problems): void {
  only(scene, ["kind", "cuboids", "unit"], "scene", problems, "a scene of cuboids");
  const before = problems.length;
  const cuboids = list(scene.cuboids, "cuboids", problems, 1, most);
  cuboids.forEach((c, i) => {
    checkCuboid(c, `cuboids[${i}]`, problems);
  });
  if (scene.unit !== undefined) oneOf(scene.unit, measures, "unit", problems);
  if (problems.length > before) return;
  const s = scene as unknown as CuboidsScene;
  if (s.cuboids.filter((c) => c.ask).length > 1)
    problems.push("cuboids: a picture shows one question mark at most, where its question asks");
  s.cuboids.forEach((c, i) => {
    if (s.cuboids.slice(0, i).some((o) => c.label !== undefined && o.label === c.label))
      problems.push(`cuboids[${i}].label: names another cuboid too`);
    if (scaleOf(c, Number.POSITIVE_INFINITY) * Math.min(...c.size) < least)
      problems.push(
        `cuboids[${i}].size: it is too flat or too thin to draw; make its edges closer in length`,
      );
    else if (!seenAt(c, scaleOf(c, Number.POSITIVE_INFINITY)))
      problems.push(
        `cuboids[${i}].hole: it is too narrow to draw, or leaves too little beside it; make it nearer half the edges`,
      );
  });
  if (problems.length > before) return;
  if (!layoutIn(s, english, wideWidths[0])) problems.push(noRoom);
}

// --- the layout -------------------------------------------------------------------------------

/** scaleOf is the most pixels a unit of a cuboid takes in a width. */
function scaleOf({ size: [w, d, h] }: Cuboid, wide: number): number {
  return Math.min(Math.min(widest, wide) / (across * (w + d)), tallest / ((w + d) / 2 + h));
}

type Mark = { words: string; x: number; y: number; anchor: "start" | "middle" | "end" };
/** Placed is a cuboid about the lowest corner of its front, with its marks and how far it all reaches. */
type Placed = {
  c: Cuboid;
  at: Projector;
  marks: Mark[];
  /** The line from the edge of a hole to its mark. */
  lead?: [P, P];
  left: number;
  right: number;
  top: number;
};
type Layout = {
  placed: Placed[];
  width: number;
  height: number;
  base: number;
  /** Whether the longer still look longer than those drawn apart. */
  ordered: boolean;
};

function markOf(s: CuboidsScene, c: Cuboid, k: number, tongue: Tongue): string {
  return c.ask === edges[k] ? "?" : lengthOf(s, c.size[k]!, tongue);
}

/** lengthOf writes a length on the picture, in the scene's unit. */
function lengthOf(s: CuboidsScene, x: number, tongue: Tongue): string {
  const words = s.unit === undefined ? `${x}` : `${x} ${s.unit}`;
  return tongue.lang === "ru" ? measuresRu(words) : words;
}

/** mouthOf gives the point of a hole's mouth u along the first edge it runs along and v along the other. */
function mouthOf(c: Cuboid, hole: Hole): (u: number, v: number) => Xyz {
  const [i, j] = acrossHole(hole.through);
  const from = [(c.size[i]! - hole.size[0]) / 2, (c.size[j]! - hole.size[1]) / 2] as const;
  // The mouth in sight is on the top, the front or the right face, where the edge it goes through ends.
  return (u, v) => {
    const point: Xyz = [...c.size];
    point[i] = from[0] + u;
    point[j] = from[1] + v;
    return point;
  };
}

/**
 * holeMark writes a hole's two lengths beside the cuboid, at the end of a line that leaves the mouth
 * along an edge: to the left from the top and the front, to the right from the right face. From the
 * front it goes on until the words stand clear of the height's.
 */
function holeMark(
  s: CuboidsScene,
  c: Cuboid,
  hole: Hole,
  scale: number,
  at: Projector,
  tongue: Tongue,
): { mark: Mark; lead: [P, P] } {
  const [a, b] = hole.size;
  const words = hole.size.map((x) => lengthOf(s, x, tongue)).join(" × ");
  const mouth = mouthOf(c, hole);
  const right = hole.through === "width";
  const [x, y, z] = hole.through === "height" ? mouth(0, b / 2) : mouth(right ? a / 2 : 0, b);
  const out = (hole.through === "depth" ? Math.max(16, 44 - b * scale) : 16) / scale;
  const [start, end] = [at(x, y, z), right ? at(x, -out, z) : at(-out, y, z)];
  const side = right ? 5 : -5;
  return {
    mark: { words, x: end.x + side, y: end.y, anchor: right ? "start" : "end" },
    lead: [start, end],
  };
}

function place(s: CuboidsScene, c: Cuboid, scale: number, tongue: Tongue): Placed {
  const [w, d, h] = c.size;
  const origin = projector(scale, 0, 0)(w, d, 0);
  const at = projector(scale, -origin.x, -origin.y);
  const middle = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const labelSize = sizeOn(tongue);
  const [low, high] = [at(0, d, 0), at(0, d, h)];
  const [front, side, up] = [
    middle(low, at(w, d, 0)),
    middle(at(w, d, 0), at(w, 0, 0)),
    middle(low, high),
  ];
  const marks: Mark[] = c.bare
    ? []
    : [
        { words: markOf(s, c, 0, tongue), x: front.x - 6, y: front.y + 14, anchor: "end" },
        { words: markOf(s, c, 1, tongue), x: side.x + 6, y: side.y + 14, anchor: "start" },
        { words: markOf(s, c, 2, tongue), x: up.x - 8, y: up.y, anchor: "end" },
      ];
  const hole = c.hole && holeMark(s, c, c.hole, scale, at, tongue);
  if (hole) marks.push(hole.mark);
  const lefts = marks.map((m) => (m.anchor === "end" ? m.x - textWidth(m.words, labelSize) : 0));
  const rights = marks.map((m) => (m.anchor === "start" ? m.x + textWidth(m.words, labelSize) : 0));
  const half = c.label === undefined ? 0 : textWidth(tongue.own(c.label), labelSize) / 2;
  return {
    c,
    at,
    marks,
    ...(hole && { lead: hole.lead }),
    left: Math.min(low.x, -half, ...lefts),
    right: Math.max(at(w, 0, 0).x, half, ...rights),
    top: Math.min(at(0, 0, h).y, hole ? hole.mark.y - labelSize / 2 : 0),
  };
}

/** drawnApart tells the cuboids drawn larger than the scale of the others, as too small to see at it. */
function drawnApart(s: CuboidsScene): boolean[] {
  const scale = Math.min(...s.cuboids.map((c) => scaleOf(c, Number.POSITIVE_INFINITY)));
  return s.cuboids.map((c) => !seenAt(c, scale));
}

/**
 * inOrder tells whether each cuboid drawn to the common scale still looks longer than those drawn
 * apart whose longest edge is shorter. It asks for less than the true ratio, which one drawn apart
 * never keeps.
 */
function inOrder(s: CuboidsScene, apart: readonly boolean[], scales: readonly number[]): boolean {
  const long = s.cuboids.map((c) => Math.max(...c.size));
  return long.every(
    (small, i) =>
      !apart[i] ||
      long.every(
        (large, j) =>
          apart[j] ||
          large <= small ||
          (large * scales[j]!) / (small * scales[i]!) >= Math.min(1.25, Math.sqrt(large / small)),
      ),
  );
}

/** layoutIn lays the cuboids out in a row in a width, or gives nothing when they do not fit it. */
function layoutIn(s: CuboidsScene, tongue: Tongue, wide: number): Layout | undefined {
  const apart = drawnApart(s);
  let scale = Math.min(...s.cuboids.map((c) => scaleOf(c, wide)));
  // Labels keep their size while the cuboids shrink, so the scale nears the fit in steps.
  for (let step = 0; step < 40; step++) {
    const scales = s.cuboids.map((c, i) => (apart[i] ? Math.max(scale, leastScale(c)) : scale));
    const placed = s.cuboids.map((c, i) => place(s, c, scales[i]!, tongue));
    const span = placed.reduce((sum, p) => sum + p.right - p.left, between * (placed.length - 1));
    const seen = s.cuboids.every((c, i) => apart[i] || seenAt(c, scale + 1e-9));
    if (!seen) return undefined;
    if (span <= wide + 1e-9) {
      const top = Math.min(...placed.map((p) => p.top));
      const under = s.cuboids.some((c) => c.label !== undefined) ? 2 * labelHigh : labelHigh;
      return {
        placed,
        width: span + 2 * margin,
        height: under - top + 2 * margin,
        base: margin - top,
        ordered: inOrder(s, apart, scales),
      };
    }
    scale *= Math.min(0.97, wide / span);
  }
  return undefined;
}

/**
 * layoutOf lays the cuboids out in the first width of the sheet that holds them with the longer
 * looking longer, or else in the widest that holds them.
 */
function layoutOf(s: CuboidsScene, tongue: Tongue): Layout {
  let last: Layout | undefined;
  for (const wide of tongue.narrow ? narrowWidths : wideWidths) {
    last = layoutIn(s, tongue, wide) ?? last;
    if (last?.ordered) return last;
  }
  if (last) return last;
  throw new SceneError([noRoom]);
}

// --- the drawing ------------------------------------------------------------------------------

/**
 * drawHole draws the mouth of a hole on its face and what shows in it: the two walls that face the
 * reader, each the tone of the faces of its way, and the sheet behind where a short hole lets it
 * through. A look goes as far along each edge as into the hole, so a wall shows from its own side of
 * the mouth to the diagonal, and no farther than the hole is long.
 */
function drawHole(c: Cuboid, hole: Hole, on: (p: Xyz) => P, pen: Pen): void {
  const [i, j] = acrossHole(hole.through);
  const long = c.size[edges.indexOf(hole.through)]!;
  const [a, b] = hole.size;
  const deep = Math.min(a, b, long);
  const mouth = mouthOf(c, hole);
  const shade = tones(c.color ?? "white");
  const sides: Face[] = ["right", "front", "top"];
  const part = (corners: [number, number][], fill: string, width: number) =>
    pen.el("path", {
      d: poly(corners.map(([u, v]) => on(mouth(u, v)))),
      fill,
      stroke: ink,
      "stroke-width": width,
      "stroke-linejoin": "round",
    });
  pen.add('<g class="hole">');
  part(
    [
      [0, 0],
      [deep, deep],
      [deep, b],
      [0, b],
    ],
    shade[sides[i]!],
    1.5,
  );
  part(
    [
      [0, 0],
      [a, 0],
      [a, deep],
      [deep, deep],
    ],
    shade[sides[j]!],
    1.5,
  );
  if (deep < Math.min(a, b))
    part(
      [
        [deep, deep],
        [a, deep],
        [a, b],
        [deep, b],
      ],
      ground,
      1.5,
    );
  part(
    [
      [0, 0],
      [a, 0],
      [a, b],
      [0, b],
    ],
    "none",
    outline,
  );
  pen.add("</g>");
}

export function drawCuboids(scene: CuboidsScene, pen: Pen): { width: number; height: number } {
  const lay = layoutOf(scene, pen.tongue);
  let x = margin;
  for (const { c, at, marks, lead, left, right } of lay.placed) {
    const ox = x - left;
    const on = (p: P): P => ({ x: ox + p.x, y: lay.base + p.y });
    const [w, d, h] = c.size;
    const shade = tones(c.color ?? "white");
    const faces: [Face, P[]][] = [
      ["top", [at(0, 0, h), at(w, 0, h), at(w, d, h), at(0, d, h)]],
      ["front", [at(0, d, h), at(w, d, h), at(w, d, 0), at(0, d, 0)]],
      ["right", [at(w, d, h), at(w, 0, h), at(w, 0, 0), at(w, d, 0)]],
    ];
    pen.add('<g class="cuboid">');
    for (const [face, corners] of faces)
      pen.el("path", {
        d: poly(corners.map(on)),
        fill: shade[face],
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
    if (c.hole) drawHole(c, c.hole, (p) => on(at(...p)), pen);
    pen.add("</g>");
    if (lead) {
      const [from, to] = lead.map(on) as [P, P];
      pen.el("path", {
        d: `M${n(from.x)} ${n(from.y)}L${n(to.x)} ${n(to.y)}`,
        fill: "none",
        stroke: ink,
        "stroke-width": 1.5,
        "stroke-linecap": "round",
      });
      pen.el("circle", { cx: from.x, cy: from.y, r: 3, fill: ink });
    }
    for (const m of marks) {
      const p = on(m);
      pen.text(p.x, p.y, m.words, { size: sizeOn(pen.tongue), anchor: m.anchor });
    }
    if (c.label !== undefined)
      pen.text(ox, lay.base + labelHigh + 10, pen.tongue.own(c.label), {
        size: sizeOn(pen.tongue),
      });
    x += right - left + between;
  }
  return { width: lay.width, height: lay.height };
}

// --- the words --------------------------------------------------------------------------------

const lengthWords: Record<Measure, string> = {
  mm: "millimetre",
  cm: "centimetre",
  dm: "decimetre",
  m: "metre",
};
const sidesEn: Record<Edge, string> = { width: "wide", depth: "deep", height: "high" };
const sidesRu: Record<Edge, { with: string; of: string }> = {
  width: { with: "шириной", of: "ширины" },
  depth: { with: "глубиной", of: "глубины" },
  height: { with: "высотой", of: "высоты" },
};

const waysEn: Record<Edge, string> = {
  width: "from side to side",
  depth: "from front to back",
  height: "from top to bottom",
};
const waysRu: Record<Edge, string> = {
  width: "слева направо",
  depth: "спереди назад",
  height: "сверху вниз",
};

/** holeLengths are the edges a hole runs along, each with its length. */
function holeLengths({ through, size }: Hole): [Edge, number][] {
  return acrossHole(through).map((k, i) => [edges[k]!, size[i]!]);
}

function sayCuboid(s: CuboidsScene, c: Cuboid): string {
  const length = (x: number) => {
    if (s.unit === undefined) return `${x}`;
    return `${x} ${lengthWords[s.unit]}${x === 1 ? "" : "s"}`;
  };
  const color = colors[c.color ?? "white"].word;
  const hole = c.hole
    ? `, with a hole right through its middle ${waysEn[c.hole.through]}, ${listOf(holeLengths(c.hole).map(([e, x]) => `${length(x)} ${sidesEn[e]}`))}`
    : "";
  const painted = `${hole}${c.painted ? ", painted on all six faces" : ""}`;
  if (c.bare) return `${article(`${color} cube`)} with no lengths written${painted}`;
  if (isCube(c) && c.ask === undefined)
    return `${article(`${color} cube`)} with edges of ${length(c.size[0])}${painted}`;
  const shown = edges.flatMap((e, k) =>
    e === c.ask ? [] : [`${length(c.size[k]!)} ${sidesEn[e]}`],
  );
  const asked = c.ask ? `, with a question mark for its ${c.ask}` : "";
  return `${article(`${color} block`)} ${listOf(shown)}${asked}${painted}`;
}

function sayCuboidRu(s: CuboidsScene, c: Cuboid): string {
  const length = (x: number) => (s.unit === undefined ? `${x}` : measureRu(x, s.unit));
  const color = colorsRu[c.color ?? "white"].m;
  const hole = c.hole
    ? `, в середине сквозное отверстие ${waysRu[c.hole.through]}, ${listRu(holeLengths(c.hole).map(([e, x]) => `${sidesRu[e].with} ${length(x)}`))}`
    : "";
  const painted = `${hole}${c.painted ? ", покрашены все шесть граней" : ""}`;
  if (c.bare) return `${color} куб, длины не подписаны${painted}`;
  if (isCube(c) && c.ask === undefined)
    return `${color} куб с ребром ${length(c.size[0])}${painted}`;
  const shown = edges.flatMap((e, k) =>
    e === c.ask ? [] : [`${sidesRu[e].with} ${length(c.size[k]!)}`],
  );
  const asked = c.ask ? `, вместо ${sidesRu[c.ask].of} знак вопроса` : "";
  return `${color} брусок ${listRu(shown)}${asked}${painted}`;
}

export function describeCuboids(s: CuboidsScene, tongue: Tongue): string {
  const ru = tongue.lang === "ru";
  const count = s.cuboids.length;
  const apart = drawnApart(s).some(Boolean);
  const said = s.cuboids.map((c) => {
    const words = ru ? sayCuboidRu(s, c) : sayCuboid(s, c);
    return capital(c.label === undefined ? words : `${tongue.own(c.label)}: ${words}`);
  });
  const lead = ru
    ? `${count} бруска в ряд, слева направо, ${apart ? "в разном масштабе" : "в одном масштабе"}. `
    : `${count} blocks in a row, from left to right, ${apart ? "not drawn to one scale" : "drawn to one scale"}. `;
  return `${count === 1 ? "" : lead}${said.join(". ")}.`;
}
