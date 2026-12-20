import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, type Noun, noun, ordinalRu, plural } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  faint,
  ink,
  isColor,
  outline,
  soft,
  textOn,
} from "../style.ts";
import { type P, poly } from "../svg.ts";
import { article, listOf } from "../words.ts";
import {
  area,
  boxAt,
  boxToSegment,
  capital,
  centroid,
  crossing,
  decimal,
  distance,
  edgesOf,
  inside,
  meet,
  ordinal,
  overlap,
  pointOf,
  say,
  toBox,
  toLine,
  toSegment,
} from "./plane-parts.ts";

/**
 * Dotgrid: dot paper, squared paper or a geoboard — points in a square or a
 * triangular lattice — with shapes whose corners are points of it: shaded
 * shapes with an ink outline, or rubber bands, outlines in a colour. A point
 * is [x, y]: the x-th point of row y, both counted from 0 at the top left;
 * in a triangular lattice each odd row is shifted half a step to the right,
 * so that every point has six nearest points. A shape's label stands inside
 * it. The picture never says an area: the scene may carry the areas as facts,
 * in unit squares or in small triangles, and the check works them out itself.
 */
export const lattices = ["square", "triangle"] as const;
export type Lattice = (typeof lattices)[number];
export const looks = ["dots", "lines", "board"] as const;
export type Look = (typeof looks)[number];
export const styles = ["fill", "band"] as const;
export type Style = (typeof styles)[number];
export type DotShape = {
  corners: [number, number][];
  color: ColorName;
  style?: Style;
  label?: string;
};
export type DotgridScene = {
  kind: "dotgrid";
  lattice: Lattice;
  columns: number;
  rows: number;
  look?: Look;
  shapes?: DotShape[];
  facts?: { areas: number[] };
};

const tall = Math.sqrt(3) / 2;
const most: Record<Lattice, { columns: number; rows: number }> = {
  square: { columns: 13, rows: 11 },
  triangle: { columns: 12, rows: 10 },
};
const bandW = 5;

/** stepOf is the distance between two neighbouring points, in pixels. */
function stepOf(d: DotgridScene): number {
  const across = d.lattice === "square" ? d.columns - 1 : d.columns - 0.5;
  const down = (d.rows - 1) * (d.lattice === "square" ? 1 : tall);
  return Math.min(52, 560 / across, 380 / down);
}

/** spot is where the point [x, y] of the lattice lies, in steps. */
function spot(d: DotgridScene, x: number, y: number): P {
  if (d.lattice === "square") return { x, y };
  return { x: x + (y % 2 === 1 ? 0.5 : 0), y: y * tall };
}

/** cornersOf are the places of the corners of a shape, in steps between neighbouring points. */
export const cornersOf = (d: DotgridScene, s: DotShape): P[] =>
  s.corners.map(([x, y]) => spot(d, x, y));

/** areaOf is the area of a shape: unit squares on a square lattice, small triangles on a triangular one. */
export function areaOf(d: DotgridScene, s: DotShape): number {
  const a = area(cornersOf(d, s));
  const units = d.lattice === "square" ? a : a / (Math.sqrt(3) / 4);
  return Math.round(units * 1e6) / 1e6;
}

/** lattice lines: the lines of squared or triangular paper, each from end to end, in steps. */
function paperLines(d: DotgridScene): [P, P][] {
  const out: [P, P][] = [];
  const { columns: c, rows: r } = d;
  if (d.lattice === "square") {
    for (let y = 0; y < r; y++) out.push([spot(d, 0, y), spot(d, c - 1, y)]);
    for (let x = 0; x < c; x++) out.push([spot(d, x, 0), spot(d, x, r - 1)]);
    return out;
  }
  for (let y = 0; y < r; y++) out.push([spot(d, 0, y), spot(d, c - 1, y)]);
  // The neighbours below a point: to the left and to the right.
  const below = (x: number, y: number, right: boolean): [number, number] =>
    y % 2 === 0 ? [right ? x : x - 1, y + 1] : [right ? x + 1 : x, y + 1];
  const has = ([x, y]: [number, number]) => x >= 0 && x < c && y >= 0 && y < r;
  for (const right of [false, true]) {
    for (let y = 0; y < r; y++)
      for (let x = 0; x < c; x++) {
        // Start only where no point lies above, along the same line.
        const above: [number, number] =
          y % 2 === 0 ? [right ? x - 1 : x, y - 1] : [right ? x : x + 1, y - 1];
        if (has(above)) continue;
        let end: [number, number] = [x, y];
        for (let next = below(x, y, right); has(next); next = below(next[0], next[1], right))
          end = next;
        if (end[1] !== y) out.push([spot(d, x, y), spot(d, end[0], end[1])]);
      }
  }
  return out;
}

/** labelSpots are the places a label may stand: the middle of each cell or each small triangle. */
function labelSpots(d: DotgridScene): P[] {
  const out: P[] = [];
  const { columns: c, rows: r } = d;
  if (d.lattice === "square") {
    for (let y = 0; y + 1 < r; y++)
      for (let x = 0; x + 1 < c; x++) out.push({ x: x + 0.5, y: y + 0.5 });
    return out;
  }
  for (let y = 0; y + 1 < r; y++) {
    const shift = y % 2 === 1 ? 0.5 : 0;
    const next = shift === 0 ? 0.5 : 0;
    for (let x = 0; x + 1 < c; x++) {
      // A triangle pointing down: two points of row y, one of row y + 1.
      const mid = x + 0.5 + shift;
      const low = mid - next;
      if (low >= 0 && low <= c - 1) out.push({ x: mid, y: (y + 1 / 3) * tall });
    }
    for (let x = 0; x + 1 < c; x++) {
      // A triangle pointing up: one point of row y, two of row y + 1.
      const mid = x + 0.5 + next;
      const high = mid - shift;
      if (high >= 0 && high <= c - 1) out.push({ x: mid, y: (y + 2 / 3) * tall });
    }
  }
  return out;
}

function sizes(step: number): { dot: number; peg: number; font: number } {
  return {
    dot: step >= 40 ? 3 : 2.6,
    peg: Math.min(6, Math.max(4, step * 0.12)),
    font: step >= 40 ? 18 : step >= 32 ? 16 : 14,
  };
}

/**
 * labelPlaces finds where each shape's label stands, in steps: the middle
 * of a cell or a small triangle inside the shape and inside no other, as
 * far from every line, dot and outline as can be; undefined where none has
 * room.
 */
function labelPlaces(d: DotgridScene): (P | undefined)[] {
  const shapes = d.shapes ?? [];
  const step = stepOf(d);
  const { dot: dotR, peg, font } = sizes(step);
  const look = d.look ?? "dots";
  const px = (p: P): P => ({ x: p.x * step, y: p.y * step });
  const polys = shapes.map((s) => cornersOf(d, s).map(px));
  const lines = look === "lines" ? paperLines(d).map(([a, b]) => [px(a), px(b)] as [P, P]) : [];
  const dots: P[] = [];
  if (look !== "lines")
    for (let y = 0; y < d.rows; y++)
      for (let x = 0; x < d.columns; x++) dots.push(px(spot(d, x, y)));
  const r = look === "board" ? peg + 1 : dotR + 1;
  const candidates = labelSpots(d).map(px);
  return shapes.map((s, i) => {
    if (!s.label) return undefined;
    const w = textWidth(s.label, font) + 2;
    const h = font * 0.78;
    const middle = centroid(polys[i]!);
    let best: { at: P; clear: number; far: number } | undefined;
    for (const c of candidates) {
      if (!inside(c, polys[i]!) || polys.some((q, j) => j !== i && inside(c, q))) continue;
      const box = boxAt(c, w, h);
      const clear = Math.min(
        ...polys.flatMap((q, j) => {
          const half = (shapes[j]!.style ?? "fill") === "band" ? bandW / 2 + 1.5 : outline / 2;
          return edgesOf(q).map(([a, b]) => boxToSegment(box, a, b) - half);
        }),
        ...lines.map(([a, b]) => boxToSegment(box, a, b) - 1),
        ...dots.map((q) => toBox(q, box) - r),
      );
      const far = Math.round(distance(c, middle) * 100) / 100;
      const rounded = Math.round(clear * 100) / 100;
      if (!best || rounded > best.clear || (rounded === best.clear && far < best.far))
        best = { at: c, clear: rounded, far };
    }
    return best && best.clear >= 1.5 ? { x: best.at.x / step, y: best.at.y / step } : undefined;
  });
}

const sayPoint = ([x, y]: [number, number]) => `(${x}, ${y})`;

// --- words in Russian ---------------------------------------------------------------

/** The points of a lattice in Russian: a noun, with its prepositional singular and plural. */
const pointsRu: Record<Look, { word: Noun; prep: string; preps: string }> = {
  dots: { word: noun("f", "точка", "точки", "точек", "точки"), prep: "точке", preps: "точках" },
  board: {
    word: noun("m", "колышек", "колышка", "колышков", "колышки"),
    prep: "колышке",
    preps: "колышках",
  },
  lines: {
    word: noun("n", "пересечение", "пересечения", "пересечений", "пересечения"),
    prep: "пересечении",
    preps: "пересечениях",
  },
};

/** inRu says "in so many" in Russian, the noun in the prepositional: "в 1 точке", "в 4 точках". */
const inRu = (k: number, one: string, many: string) => `в ${k} ${plural(k, one, many, many)}`;

/** byColourRu is a colour in the instrumental, as "закрашена красным". */
function byColourRu(color: ColorName): string {
  const m = colorsRu[color].m;
  return `${m.slice(0, -2)}${m.endsWith("ий") ? "им" : "ым"}`;
}

function describeRu(d: DotgridScene): string {
  const look = d.look ?? "dots";
  const shapes = d.shapes ?? [];
  const out: string[] = [];
  const point = pointsRu[look];
  const where = "x считается от 0 слева, y — от 0 сверху";
  if (d.lattice === "square") {
    if (look === "lines")
      out.push(
        `Бумага в клетку: ${d.columns - 1} на ${counted(d.rows - 1, noun("f", "клетка", "клетки", "клеток", "клетки"))}, сторона каждой клетки 1; пересечение линий — это (x, y), ${where}.`,
      );
    else
      out.push(
        `${look === "board" ? "Геоборд: колышки" : "Бумага в точку: точки"} квадратной сеткой, ${d.columns} в ширину и ${d.rows} в высоту, расстояние между соседними — 1; ${point.word.one} — это (x, y), ${where}.`,
      );
  } else {
    const what =
      look === "lines"
        ? "Треугольная бумага: линии трёх направлений делят её на маленькие равносторонние треугольники со стороной 1, их вершины —"
        : look === "board"
          ? "Геоборд: колышки"
          : "Треугольная бумага в точку: точки";
    out.push(
      `${what} ${inRu(d.rows, "ряду", "рядах")} по ${d.columns}; соседние ${point.word.pl} в одном ряду и в рядах выше и ниже — на расстоянии 1, и каждый нечётный ряд (верхний ряд — ряд 0) сдвинут на пол-единицы вправо. ${capital(point.word.one)} — это (x, y): номер x в ряду y, оба считаются от 0, x слева, y сверху.`,
    );
  }
  if (shapes.length === 0) out.push(`На ${point.preps} ничего не нарисовано.`);
  shapes.forEach((s, i) => {
    const name = s.label
      ? `Фигура ${s.label} (буква стоит внутри неё)`
      : shapes.length === 1
        ? "Фигура"
        : `${capital(ordinalRu(i + 1, "f"))} фигура`;
    const k = s.corners.length;
    const band = (s.style ?? "fill") === "band";
    const how = band
      ? look === "board"
        ? `${colorsRu[s.color].f} резинка натянута на ${counted(k, point.word)}`
        : `${colorsRu[s.color].m} контур без заливки, вершины ${inRu(k, point.prep, point.preps)}`
      : `закрашена ${byColourRu(s.color)}, вершины ${inRu(k, point.prep, point.preps)}`;
    out.push(`${name}: ${how}, по порядку обхода: ${listRu(s.corners.map(sayPoint))}.`);
  });
  return out.join(" ");
}

export const dotgrid: Kind = {
  kind: "dotgrid",
  members: ["kind", "lattice", "columns", "rows", "look", "shapes", "facts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const lattice = oneOf(scene.lattice, lattices, "lattice", problems);
    const columns = int(scene.columns, "columns", problems, 2, most[lattice].columns);
    const rows = int(scene.rows, "rows", problems, 2, most[lattice].rows);
    if (scene.look !== undefined) oneOf(scene.look, looks, "look", problems);
    const shapes = scene.shapes === undefined ? [] : list(scene.shapes, "shapes", problems, 0, 8);
    shapes.forEach((s, i) => {
      const path = `shapes[${i}]`;
      if (!isObj(s)) {
        problems.push(
          `${path}: must be a shape, as {"corners": [[0, 0], [2, 0], [0, 2]], "color": "red"}`,
        );
        return;
      }
      only(s, ["corners", "color", "style", "label"], path, problems);
      list(s.corners, `${path}.corners`, problems, 3, 12).forEach((c, j) => {
        pointOf(c, `${path}.corners[${j}]`, problems, [columns - 1, rows - 1], 0);
      });
      if (!isColor(s.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
      if (s.style !== undefined) oneOf(s.style, styles, `${path}.style`, problems);
      if (s.label !== undefined) text(s.label, `${path}.label`, problems, 2);
    });
    const facts = scene.facts;
    if (facts !== undefined) {
      if (!isObj(facts)) problems.push('facts: must hold the areas, as {"areas": [6, 4.5]}');
      else {
        only(facts, ["areas"], "facts", problems);
        const areas = list(facts.areas, "facts.areas", problems, shapes.length, shapes.length);
        if (Array.isArray(facts.areas) && areas.length !== shapes.length)
          problems.push(`facts.areas: must hold one area for each shape, ${shapes.length}`);
        areas.forEach((a, i) => {
          decimal(a, `facts.areas[${i}]`, problems, 0, 1000, 1);
        });
      }
    }
    if (problems.length > before) return;

    const d = scene as unknown as DotgridScene;
    const list_ = d.shapes ?? [];
    const polys = list_.map((s) => cornersOf(d, s));
    list_.forEach((s, i) => {
      const path = `shapes[${i}].corners`;
      const seen = new Map<string, number>();
      s.corners.forEach((c, j) => {
        const key = c.join(",");
        if (seen.has(key))
          problems.push(
            `${path}[${j}]: the point ${sayPoint(c)} is corners[${seen.get(key)}] already`,
          );
        else seen.set(key, j);
      });
      if (seen.size !== s.corners.length) return;
      const corners = polys[i]!;
      const k = corners.length;
      corners.forEach((c, j) => {
        const prev = corners[(j + k - 1) % k]!;
        const next = corners[(j + 1) % k]!;
        if (toLine(c, prev, next) < 1e-9)
          problems.push(
            `${path}[${j}]: lies on the straight side from ${sayPoint(s.corners[(j + k - 1) % k]!)} to ${sayPoint(s.corners[(j + 1) % k]!)}; leave it out`,
          );
      });
      const cross = crossing(corners, 1e-9);
      if (cross)
        problems.push(
          `${path}: the side from ${sayPoint(s.corners[cross[0]]!)} and the side from ${sayPoint(s.corners[cross[1]]!)} cross or touch; list the corners in order round the shape`,
        );
    });
    if (problems.length > before) return;
    list_.forEach((s, i) => {
      for (let j = 0; j < i; j++) {
        const other = list_[j]!;
        const fills = (s.style ?? "fill") === "fill" && (other.style ?? "fill") === "fill";
        if (fills && overlap(polys[i]!, polys[j]!)) {
          problems.push(
            `shapes[${i}]: overlaps shapes[${j}]; a shaded shape would hide part of another`,
          );
          continue;
        }
        if (fills) continue;
        for (const [a, b] of edgesOf(polys[i]!))
          for (const [c, e] of edgesOf(polys[j]!)) {
            const m = meet(a, b, c, e, 1e-9);
            if (m.how === "along") {
              problems.push(
                `shapes[${i}]: runs along an outline of shapes[${j}]; one would hide the other where they meet`,
              );
              return;
            }
          }
      }
    });
    if (problems.length > before) return;
    labelPlaces(d).forEach((at, i) => {
      const s = list_[i]!;
      if (s.label && !at)
        problems.push(
          `shapes[${i}].label: no room for "${s.label}" inside the shape, clear of its lines and dots; leave the label out or make the shape larger`,
        );
    });
    if (problems.length > before || !d.facts) return;
    d.facts.areas.forEach((given, i) => {
      const real = areaOf(d, list_[i]!);
      if (Math.abs(real - given) > 1e-6)
        problems.push(
          `facts.areas[${i}]: the shape covers ${say(real)} ${d.lattice === "square" ? "unit squares" : "small triangles"}, not ${say(given)}`,
        );
    });
  },
  draw(scene: Obj, pen: Pen) {
    const d = scene as unknown as DotgridScene;
    const step = stepOf(d);
    const look = d.look ?? "dots";
    const { dot: dotR, peg, font } = sizes(step);
    const shapes = d.shapes ?? [];
    const right = Math.max(
      ...Array.from({ length: d.rows }, (_, y) => spot(d, d.columns - 1, y).x),
    );
    const bottom = spot(d, 0, d.rows - 1).y;
    const pad = look === "board" ? Math.max(18, step * 0.45) : bandW;
    const x0 = margin + pad;
    const y0 = margin + pad;
    const px = (p: P): P => ({ x: x0 + p.x * step, y: y0 + p.y * step });
    if (look === "board")
      pen.el("rect", {
        x: margin,
        y: margin,
        width: right * step + 2 * pad,
        height: bottom * step + 2 * pad,
        rx: 14,
        fill: soft,
        stroke: ink,
        "stroke-width": outline,
      });
    const polys = shapes.map((s) => cornersOf(d, s).map(px));
    const fill = (s: DotShape) => (s.style ?? "fill") === "fill";
    shapes.forEach((s, i) => {
      if (fill(s))
        pen.el("path", { class: "shape", d: poly(polys[i]!), fill: colors[s.color].fill });
    });
    if (look === "lines")
      for (const [a, b] of paperLines(d))
        pen.el("path", {
          class: "line",
          d: poly([px(a), px(b)], false),
          fill: "none",
          stroke: faint,
          "stroke-width": 1.5,
        });
    shapes.forEach((s, i) => {
      if (fill(s))
        pen.el("path", {
          d: poly(polys[i]!),
          fill: "none",
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
    });
    shapes.forEach((s, i) => {
      if (fill(s)) return;
      const path = poly(polys[i]!);
      pen.el("path", {
        class: "band",
        d: path,
        fill: "none",
        stroke: ink,
        "stroke-width": bandW + 3,
        "stroke-linejoin": "round",
      });
      pen.el("path", {
        d: path,
        fill: "none",
        stroke: colors[s.color].fill,
        "stroke-width": bandW,
        "stroke-linejoin": "round",
      });
    });
    if (look !== "lines")
      for (let y = 0; y < d.rows; y++)
        for (let x = 0; x < d.columns; x++) {
          const p = px(spot(d, x, y));
          if (look === "board") {
            pen.el("circle", {
              class: "peg",
              cx: p.x,
              cy: p.y,
              r: peg,
              fill: "#ffffff",
              stroke: ink,
              "stroke-width": 2,
            });
            continue;
          }
          // A dot inside a shaded shape takes the colour that shows on it.
          const under = shapes.findIndex(
            (s, i) => fill(s) && inside(p, polys[i]!) && !onEdge(p, polys[i]!),
          );
          const color = under >= 0 ? textOn(shapes[under]!.color) : ink;
          pen.el("circle", { class: "dot", cx: p.x, cy: p.y, r: dotR, fill: color });
        }
    labelPlaces(d).forEach((at, i) => {
      if (!at) return;
      const s = shapes[i]!;
      const p = px(at);
      pen.text(p.x, p.y, s.label!, { size: font, fill: fill(s) ? textOn(s.color) : ink });
    });
    return {
      width: right * step + 2 * pad + 2 * margin,
      height: bottom * step + 2 * pad + 2 * margin,
    };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const d = scene as unknown as DotgridScene;
    if (tongue.lang === "ru") return describeRu(d);
    const look = d.look ?? "dots";
    const shapes = d.shapes ?? [];
    const out: string[] = [];
    const point = look === "board" ? "peg" : look === "lines" ? "crossing" : "dot";
    if (d.lattice === "square") {
      if (look === "lines")
        out.push(
          `Squared paper of ${d.columns - 1} by ${d.rows - 1} squares, each 1 unit a side; a crossing of its lines is (x, y), x counted from 0 at the left and y from 0 at the top.`,
        );
      else
        out.push(
          `${look === "board" ? "A geoboard: pegs" : "Dot paper: dots"} in a square lattice, ${d.columns} across and ${d.rows} down, each 1 unit from the next; a ${point} is (x, y), x counted from 0 at the left and y from 0 at the top.`,
        );
    } else {
      const what =
        look === "lines"
          ? "Triangular paper: lines in three directions cut it into small equilateral triangles of side 1, whose corners lie"
          : look === "board"
            ? "A geoboard: pegs"
            : "Triangular dot paper: dots";
      out.push(
        `${what} in ${d.rows} rows of ${d.columns}; each ${point} is 1 unit from the ${point}s next to it in its row and in the rows above and below, and every odd row (counting the top row as row 0) is shifted half a unit to the right. A ${point} is (x, y): the x-th of row y, both counted from 0, x from the left and y from the top.`,
      );
    }
    if (shapes.length === 0) out.push(`Nothing is drawn on the ${point}s.`);
    shapes.forEach((s, i) => {
      const name = s.label
        ? `Shape ${s.label}`
        : shapes.length === 1
          ? "A shape"
          : `The ${ordinal(i + 1)} shape`;
      const band = (s.style ?? "fill") === "band";
      const how = band
        ? look === "board"
          ? `${article(colors[s.color].word)} rubber band stretched round`
          : `${article(colors[s.color].word)} outline, not shaded, with corners at`
        : `shaded ${colors[s.color].word}, with corners at`;
      out.push(
        `${name}${s.label ? " (the letter stands inside it)" : ""}: ${how} ${s.corners.length} ${point}s, in order round it: ${listOf(s.corners.map(sayPoint))}.`,
      );
    });
    return out.map(capital).join(" ");
  },
};

/** onEdge tells whether p lies on a side of a polygon. */
function onEdge(p: P, polygon: readonly P[]): boolean {
  return edgesOf(polygon).some(([a, b]) => toSegment(p, a, b) < 0.01);
}
