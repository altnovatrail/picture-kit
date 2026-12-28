import { SceneError } from "../error.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, listRu, measureRu, measuresRu } from "../ru.ts";
import { type ColorName, colors, ink, isColor, outline } from "../style.ts";
import { type P, poly } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import type { Xyz } from "./blocks-parts.ts";
import { type Face, type Projector, projector, tones } from "./cubes.ts";

/**
 * Cuboids measured by their edges: a picture of blocks too large to be ruled into cubes of side 1.
 * One to three stand in a row, each in the isometric picture of the kind cubes with the lengths of
 * its width, depth and height written on its edges, in the scene's unit or in none. `ask` puts a
 * question mark on one edge; `bare`, for a cube, writes no lengths at all. They are drawn to one
 * scale, but one too small to see beside the others is drawn larger, and the words say so.
 */
export const measures = ["mm", "cm", "dm", "m"] as const;
export type Measure = (typeof measures)[number];
export const edges = ["width", "depth", "height"] as const;
export type Edge = (typeof edges)[number];
export type Cuboid = {
  size: Xyz;
  color?: ColorName;
  label?: string;
  /** Painted on all six faces, as the words say. */
  painted?: true;
  ask?: Edge;
  bare?: true;
};
export type CuboidsScene = { kind: "blocks"; cuboids: Cuboid[]; unit?: Measure };

const most = 3;
const longest = 1000;
/** The least an edge is drawn, and the most a cuboid is drawn high and wide, in pixels. */
const least = 18;
const tallest = 280;
const widest = 340;
const between = 30;
const labelSize = 16;
const labelHigh = 22;
/** The widths of the contents that a sheet tries, the narrowest first. */
const wideWidths = [640 - 2 * margin] as const;
const narrowWidths = [narrowWide, 460, 520, 570, ...wideWidths] as const;
const across = Math.cos(Math.PI / 6);
const noRoom =
  "cuboids: they do not fit side by side with their lengths; use fewer, closer in size";

export function isCube({ size }: Cuboid): boolean {
  return size.every((v) => v === size[0]);
}

// --- the check --------------------------------------------------------------------------------

function checkCuboid(c: unknown, path: string, problems: Problems): void {
  if (!isObj(c)) {
    problems.push(`${path}: must be a cuboid, as {"size": [40, 25, 10]}`);
    return;
  }
  only(c, ["size", "color", "label", "painted", "ask", "bare"], path, problems, "a cuboid");
  const size = list(c.size, `${path}.size`, problems, 3, 3);
  size.forEach((v, k) => {
    int(v, `${path}.size[${k}]`, problems, 1, longest);
  });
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
type Placed = { c: Cuboid; at: Projector; marks: Mark[]; left: number; right: number; top: number };
type Layout = { placed: Placed[]; width: number; height: number; base: number };

function markOf(s: CuboidsScene, c: Cuboid, k: number, tongue: Tongue): string {
  if (c.ask === edges[k]) return "?";
  const words = s.unit === undefined ? `${c.size[k]}` : `${c.size[k]} ${s.unit}`;
  return tongue.lang === "ru" ? measuresRu(words) : words;
}

function place(s: CuboidsScene, c: Cuboid, scale: number, tongue: Tongue): Placed {
  const [w, d, h] = c.size;
  const origin = projector(scale, 0, 0)(w, d, 0);
  const at = projector(scale, -origin.x, -origin.y);
  const middle = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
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
  const lefts = marks.map((m) => (m.anchor === "end" ? m.x - textWidth(m.words, labelSize) : 0));
  const rights = marks.map((m) => (m.anchor === "start" ? m.x + textWidth(m.words, labelSize) : 0));
  const half = c.label === undefined ? 0 : textWidth(tongue.own(c.label), labelSize) / 2;
  return {
    c,
    at,
    marks,
    left: Math.min(low.x, -half, ...lefts),
    right: Math.max(at(w, 0, 0).x, half, ...rights),
    top: at(0, 0, h).y,
  };
}

/** drawnApart tells the cuboids drawn larger than the scale of the others, as too small to see at it. */
function drawnApart(s: CuboidsScene): boolean[] {
  const scale = Math.min(...s.cuboids.map((c) => scaleOf(c, Number.POSITIVE_INFINITY)));
  return s.cuboids.map((c) => scale * Math.min(...c.size) < least);
}

/** layoutIn lays the cuboids out in a row in a width, or gives nothing when they do not fit it. */
function layoutIn(s: CuboidsScene, tongue: Tongue, wide: number): Layout | undefined {
  const apart = drawnApart(s);
  let scale = Math.min(...s.cuboids.map((c) => scaleOf(c, wide)));
  // Labels keep their size while the cuboids shrink, so the scale nears the fit in steps.
  for (let step = 0; step < 40; step++) {
    const placed = s.cuboids.map((c, i) =>
      place(s, c, apart[i] ? Math.max(scale, least / Math.min(...c.size)) : scale, tongue),
    );
    const span = placed.reduce((sum, p) => sum + p.right - p.left, between * (placed.length - 1));
    const seen = s.cuboids.every((c, i) => apart[i] || scale * Math.min(...c.size) >= least - 1e-9);
    if (!seen) return undefined;
    if (span <= wide + 1e-9) {
      const top = Math.min(...placed.map((p) => p.top));
      const under = s.cuboids.some((c) => c.label !== undefined) ? 2 * labelHigh : labelHigh;
      return {
        placed,
        width: span + 2 * margin,
        height: under - top + 2 * margin,
        base: margin - top,
      };
    }
    scale *= Math.min(0.97, wide / span);
  }
  return undefined;
}

/** layoutOf lays the cuboids out in the first width of the sheet that holds them. */
function layoutOf(s: CuboidsScene, tongue: Tongue): Layout {
  for (const wide of tongue.narrow ? narrowWidths : wideWidths) {
    const lay = layoutIn(s, tongue, wide);
    if (lay) return lay;
  }
  throw new SceneError([noRoom]);
}

// --- the drawing ------------------------------------------------------------------------------

export function drawCuboids(scene: CuboidsScene, pen: Pen): { width: number; height: number } {
  const lay = layoutOf(scene, pen.tongue);
  let x = margin;
  for (const { c, at, marks, left, right } of lay.placed) {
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
    pen.add("</g>");
    for (const m of marks) {
      const p = on(m);
      pen.text(p.x, p.y, m.words, { size: labelSize, anchor: m.anchor });
    }
    if (c.label !== undefined)
      pen.text(ox, lay.base + labelHigh + 10, pen.tongue.own(c.label), { size: labelSize });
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

function sayCuboid(s: CuboidsScene, c: Cuboid): string {
  const length = (x: number) => {
    if (s.unit === undefined) return `${x}`;
    return `${x} ${lengthWords[s.unit]}${x === 1 ? "" : "s"}`;
  };
  const color = colors[c.color ?? "white"].word;
  const painted = c.painted ? ", painted on all six faces" : "";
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
  const painted = c.painted ? ", покрашены все шесть граней" : "";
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
