import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, noun } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { byCodeUnit, type P, poly } from "../svg.ts";
import { article } from "../words.ts";

/**
 * Layers: two to eight flat sheets of paper — rectangles, circles, triangles,
 * diamonds, hexagons — put down on a table one after another, each opaque and
 * covering what lies under it. The scene lists the sheets in the order they
 * were put down, the first at the bottom; the picture draws them so, and the
 * order is what a question asks to find out from it. Each sheet has a place
 * and a size on a grid of units of 20 pixels — at is its top-left corner, size
 * its width and height — a colour, and maybe a label, which the program
 * writes where most of the sheet shows. The check proves the picture can be
 * read: each sheet shows enough to be seen and to hold its label, and
 * wherever two sheets overlap, the edge of the upper one is seen lying across
 * the lower one, so which lies on which is never a guess.
 */
export const layerShapes = ["rectangle", "circle", "triangle", "diamond", "hexagon"] as const;
export type LayerShape = (typeof layerShapes)[number];
export const turns = [0, 90, 180, 270] as const;
export type Layer = {
  shape: LayerShape;
  color: ColorName;
  at: [number, number];
  size: [number, number];
  turn?: number;
  label?: string;
};
export type LayersScene = { kind: "layers"; sheets: Layer[] };

const unit = 20;
const most = { sheets: 8, wide: 30, high: 18, side: 18 };
/** Samples per unit: the check looks at the picture every 2 pixels. */
const fine = 10;
const step = unit / fine;
const labelSize = 20;
/** How long, in samples, an upper edge must be seen on a lower sheet, and how thick an overlap must be. */
const seenEdge = 8;
const thick = 4;

type Shape = {
  contains: (x: number, y: number) => boolean;
  points?: P[];
  circle?: { c: P; r: number };
};

/** shapeOf gives a sheet's outline in units, from its box. */
function shapeOf(sheet: Layer): Shape {
  const [x0, y0] = sheet.at;
  const [w, h] = sheet.size;
  const x1 = x0 + w;
  const y1 = y0 + h;
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  if (sheet.shape === "circle") {
    const r = w / 2;
    return {
      contains: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < r * r,
      circle: { c: { x: cx, y: cy }, r },
    };
  }
  let points: P[];
  if (sheet.shape === "rectangle")
    points = [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];
  else if (sheet.shape === "diamond")
    points = [
      { x: cx, y: y0 },
      { x: x1, y: cy },
      { x: cx, y: y1 },
      { x: x0, y: cy },
    ];
  else if (sheet.shape === "hexagon")
    points = [
      { x: x0, y: cy },
      { x: x0 + w / 4, y: y0 },
      { x: x1 - w / 4, y: y0 },
      { x: x1, y: cy },
      { x: x1 - w / 4, y: y1 },
      { x: x0 + w / 4, y: y1 },
    ];
  else {
    const turn = sheet.turn ?? 0;
    points =
      turn === 0
        ? [
            { x: cx, y: y0 },
            { x: x1, y: y1 },
            { x: x0, y: y1 },
          ]
        : turn === 90
          ? [
              { x: x1, y: cy },
              { x: x0, y: y1 },
              { x: x0, y: y0 },
            ]
          : turn === 180
            ? [
                { x: cx, y: y1 },
                { x: x0, y: y0 },
                { x: x1, y: y0 },
              ]
            : [
                { x: x0, y: cy },
                { x: x1, y: y0 },
                { x: x1, y: y1 },
              ];
  }
  return { contains: (x, y) => inside(points, x, y), points };
}

/** inside tells whether a point lies inside a convex polygon whose corners go clockwise. */
function inside(points: readonly P[], x: number, y: number): boolean {
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    if ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) <= 0) return false;
  }
  return true;
}

type Box = { x0: number; y0: number; x1: number; y1: number };

function boxOf(sheets: readonly Layer[]): Box {
  return {
    x0: Math.min(...sheets.map((s) => s.at[0])),
    y0: Math.min(...sheets.map((s) => s.at[1])),
    x1: Math.max(...sheets.map((s) => s.at[0] + s.size[0])),
    y1: Math.max(...sheets.map((s) => s.at[1] + s.size[1])),
  };
}

/**
 * A look at the picture every 2 pixels: which sheet is seen at each sample,
 * which sheets lie there, and from that, where each label goes and which
 * sheet is seen lying on which.
 */
type Look = {
  cols: number;
  rows: number;
  top: Int8Array;
  under: Int32Array;
  /** For each sheet, the point in units where its label goes, and how much room it has there, in pixels. */
  spots: { at: P; room: number }[];
  /** seen[i][j]: how long the edge of sheet i is seen lying on sheet j, in samples. */
  seen: number[][];
  /** thickness[i][j]: how thick the overlap of sheets i and j is, in samples; 0 when they do not overlap. */
  thickness: number[][];
};

/** sample looks at the picture every 2 pixels: which sheet is seen there, and which lie there. */
function sample(sheets: readonly Layer[]): Pick<Look, "cols" | "rows" | "top" | "under"> {
  const box = boxOf(sheets);
  const cols = (box.x1 - box.x0) * fine;
  const rows = (box.y1 - box.y0) * fine;
  const shapes = sheets.map(shapeOf);
  const top = new Int8Array(cols * rows).fill(-1);
  const under = new Int32Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = box.x0 + (c + 0.5) / fine;
      const y = box.y0 + (r + 0.5) / fine;
      shapes.forEach((shape, i) => {
        if (!shape.contains(x, y)) return;
        top[r * cols + c] = i;
        under[r * cols + c] = under[r * cols + c]! | (1 << i);
      });
    }
  return { cols, rows, top, under };
}

/**
 * overlaps tells, for every two sheets of a checked scene, whether they overlap: whether some
 * sample of the picture, as the kind looks at it, lies in both. The check makes the picture show
 * which of two that overlap lies on the other.
 */
export function overlaps(sheets: readonly Layer[]): boolean[][] {
  const { under } = sample(sheets);
  const out = sheets.map(() => sheets.map(() => false));
  for (const here of new Set(under))
    for (let i = 0; i < sheets.length; i++)
      for (let j = 0; j < sheets.length; j++)
        if (i !== j && (here & (1 << i)) !== 0 && (here & (1 << j)) !== 0) out[i]![j] = true;
  return out;
}

function look(sheets: readonly Layer[]): Look {
  const box = boxOf(sheets);
  const { cols, rows, top, under } = sample(sheets);
  const k = sheets.length;
  const spots = sheets.map((_, i) => {
    const dist = distances(cols, rows, (j) => top[j] === i);
    let best = -1;
    let bestD = 0;
    let sx = 0;
    let sy = 0;
    let count = 0;
    for (let j = 0; j < cols * rows; j++)
      if (top[j] === i) {
        sx += j % cols;
        sy += Math.floor(j / cols);
        count++;
      }
    const mx = count > 0 ? sx / count : 0;
    const my = count > 0 ? sy / count : 0;
    let bestNear = Infinity;
    for (let j = 0; j < cols * rows; j++) {
      const d = dist[j]!;
      if (d === 0 || d < bestD) continue;
      const near = ((j % cols) - mx) ** 2 + (Math.floor(j / cols) - my) ** 2;
      if (d > bestD || near < bestNear) {
        best = j;
        bestD = d;
        bestNear = near;
      }
    }
    return {
      at: {
        x: box.x0 + ((best % cols) + 0.5) / fine,
        y: box.y0 + (Math.floor(best / cols) + 0.5) / fine,
      },
      // A chamfer distance counts 3 per sample; the outline eats into the room.
      room: best < 0 ? 0 : (bestD / 3) * step - outline / 2,
    };
  });
  const seen = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const p = r * cols + c;
      for (const q of [c + 1 < cols ? p + 1 : -1, r + 1 < rows ? p + cols : -1]) {
        if (q < 0) continue;
        const a = top[p]!;
        const b = top[q]!;
        if (a < 0 || b < 0 || a === b) continue;
        // The upper sheet's edge is seen on the lower one when the lower one
        // goes on under the upper one across that edge.
        if (a > b && (under[p]! & (1 << b)) !== 0) seen[a]![b]!++;
        if (b > a && (under[q]! & (1 << a)) !== 0) seen[b]![a]!++;
      }
    }
  const thickness = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < k; i++)
    for (let j = 0; j < i; j++) {
      const both = (1 << i) | (1 << j);
      const dist = distances(cols, rows, (p) => (under[p]! & both) === both);
      let t = 0;
      for (const d of dist) t = Math.max(t, Math.ceil(d / 3));
      thickness[i]![j] = t;
      thickness[j]![i] = t;
    }
  return { cols, rows, top, under, spots, seen, thickness };
}

/** distances is the chamfer distance, 3 per sample across and 4 aslant, from each sample in a region to the nearest outside it. */
function distances(cols: number, rows: number, inRegion: (p: number) => boolean): Int32Array {
  const big = 1 << 20;
  const d = new Int32Array(cols * rows);
  for (let p = 0; p < cols * rows; p++) d[p] = inRegion(p) ? big : 0;
  const at = (r: number, c: number) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? 0 : d[r * cols + c]!;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const p = r * cols + c;
      if (d[p] === 0) continue;
      d[p] = Math.min(
        d[p]!,
        at(r, c - 1) + 3,
        at(r - 1, c) + 3,
        at(r - 1, c - 1) + 4,
        at(r - 1, c + 1) + 4,
      );
    }
  for (let r = rows - 1; r >= 0; r--)
    for (let c = cols - 1; c >= 0; c--) {
      const p = r * cols + c;
      if (d[p] === 0) continue;
      d[p] = Math.min(
        d[p]!,
        at(r, c + 1) + 3,
        at(r + 1, c) + 3,
        at(r + 1, c + 1) + 4,
        at(r + 1, c - 1) + 4,
      );
    }
  return d;
}

/** labelRoom is how far from its middle a label needs clear paper, in pixels. */
function labelRoom(label: string | undefined): number {
  if (label === undefined) return 9;
  return Math.max(textWidth(label, labelSize) / 2, labelSize / 2) + 3;
}

// Words.

function shapeWord(sheet: Layer): string {
  if (sheet.shape === "rectangle") return sheet.size[0] === sheet.size[1] ? "square" : "rectangle";
  if (sheet.shape === "triangle") {
    const way = ["up", "right", "down", "left"][(sheet.turn ?? 0) / 90];
    return `triangle pointing ${way}`;
  }
  return sheet.shape;
}

function nameOf(sheet: Layer): string {
  return sheet.label === undefined
    ? `the ${colors[sheet.color].word} ${shapeWord(sheet).replace(/ pointing \w+/, "")}`
    : `shape ${sheet.label}`;
}

/** order lists the sheets as the words name them: by label, else from left to right. */
function order(sheets: readonly Layer[]): number[] {
  const idx = sheets.map((_, i) => i);
  if (sheets.every((s) => s.label !== undefined))
    return idx.sort((a, b) =>
      sheets[a]!.label!.localeCompare(sheets[b]!.label!, "en", { numeric: true }),
    );
  const mid = (s: Layer) => ({ x: s.at[0] + s.size[0] / 2, y: s.at[1] + s.size[1] / 2 });
  return idx.sort(
    (a, b) => mid(sheets[a]!).x - mid(sheets[b]!).x || mid(sheets[a]!).y - mid(sheets[b]!).y,
  );
}

function placeWords(sheet: Layer, box: Box): string {
  const x = (sheet.at[0] + sheet.size[0] / 2 - box.x0) / (box.x1 - box.x0);
  const y = (sheet.at[1] + sheet.size[1] / 2 - box.y0) / (box.y1 - box.y0);
  const across = x < 0.36 ? "left" : x > 0.64 ? "right" : "";
  const down = y < 0.36 ? "top" : y > 0.64 ? "bottom" : "";
  if (!across && !down) return "in the middle";
  if (!across) return `at the ${down}`;
  if (!down) return `on the ${across}`;
  return `at the ${down} ${across}`;
}

function joinNames(names: string[]): string {
  if (names.length === 1) return names[0]!;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * fromBehind is the pile as its back shows it: every sheet mirrored from left to right within the
 * box of the pile, a triangle that points right pointing left, and the last sheet put down at the
 * bottom.
 */
export function fromBehind(sheets: readonly Layer[]): Layer[] {
  const box = boxOf(sheets);
  return sheets
    .map((sheet): Layer => {
      const turn = sheet.turn ?? 0;
      return {
        ...sheet,
        at: [box.x0 + box.x1 - sheet.at[0] - sheet.size[0], sheet.at[1]],
        ...(turn % 180 === 0 ? {} : { turn: 360 - turn }),
      };
    })
    .reverse();
}

/**
 * wordKey names what the words tell of a pile with no labels, one name for piles whose words are
 * the same: each sheet's shape, colour, way and place, and which of two that overlap lies on the
 * other. The words tell no size and no measure, so two piles that differ in these alone have one
 * name.
 */
export function wordKey(sheets: readonly Layer[]): string {
  const box = boxOf(sheets);
  const touch = overlaps(sheets);
  const said = sheets.map((s) => `${s.color} ${shapeWord(s)} ${placeWords(s, box)}`);
  const lying = sheets.flatMap((_, i) =>
    said.slice(0, i).flatMap((under, j) => (touch[i]![j] ? [`${said[i]} on ${under}`] : [])),
  );
  return [...said, ...lying].sort(byCodeUnit).join("; ");
}

export const layers: Kind = {
  kind: "layers",
  members: ["kind", "sheets"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const sheets = list(scene.sheets, "sheets", problems, 2, most.sheets);
    sheets.forEach((sheet, i) => {
      const path = `sheets[${i}]`;
      if (!isObj(sheet)) {
        problems.push(`${path}: must be a sheet: shape, color, at and size`);
        return;
      }
      only(sheet, ["shape", "color", "at", "size", "turn", "label"], path, problems);
      const shape = oneOf(sheet.shape, layerShapes, `${path}.shape`, problems);
      if (!isColor(sheet.color))
        problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
      const before = problems.length;
      if (!Array.isArray(sheet.size) || sheet.size.length !== 2)
        problems.push(`${path}.size: must be [width, height] in units of 20 pixels`);
      else {
        int(sheet.size[0], `${path}.size[0]`, problems, 2, most.side);
        int(sheet.size[1], `${path}.size[1]`, problems, 2, most.side);
      }
      if (!Array.isArray(sheet.at) || sheet.at.length !== 2)
        problems.push(
          `${path}.at: must be [x, y] of the top-left corner, in units of 20 pixels from the top left`,
        );
      else {
        int(sheet.at[0], `${path}.at[0]`, problems, 0, most.wide - 2);
        int(sheet.at[1], `${path}.at[1]`, problems, 0, most.high - 2);
      }
      if (problems.length === before) {
        const at = sheet.at as number[];
        const size = sheet.size as number[];
        if (at[0]! + size[0]! > most.wide || at[1]! + size[1]! > most.high)
          problems.push(
            `${path}: reaches past the table, ${most.wide} units wide and ${most.high} high`,
          );
        if (shape === "circle" && size[0] !== size[1])
          problems.push(`${path}.size: a circle is as wide as it is high`);
      }
      if (sheet.turn !== undefined) {
        if (shape !== "triangle") problems.push(`${path}.turn: only a triangle turns`);
        else if (!(turns as readonly unknown[]).includes(sheet.turn))
          problems.push(`${path}.turn: must be one of ${turns.join(", ")}, clockwise`);
      }
      if (sheet.label !== undefined) text(sheet.label, `${path}.label`, problems, 2);
    });
    if (problems.length > 0) return;
    const typed = scene as unknown as LayersScene;
    const labelled = typed.sheets.filter((s) => s.label !== undefined).length;
    if (labelled !== 0 && labelled !== typed.sheets.length)
      problems.push("sheets: label every sheet, or none");
    const names = new Map<string, number>();
    typed.sheets.forEach((sheet, i) => {
      const name =
        labelled > 0 ? `label "${sheet.label}"` : `${colors[sheet.color].word} ${shapeWord(sheet)}`;
      const other = names.get(name);
      if (other !== undefined)
        problems.push(
          `sheets[${i}]: sheets[${other}] is ${labelled > 0 ? `labelled "${sheet.label}"` : article(name)} too; ${labelled > 0 ? "give each sheet a label of its own" : "give each sheet a colour or a shape of its own, or label them"}`,
        );
      names.set(name, i);
    });
    if (problems.length > 0) return;
    const seenBy = look(typed.sheets);
    typed.sheets.forEach((sheet, i) => {
      if (seenBy.spots[i]!.room < labelRoom(sheet.label))
        problems.push(
          `sheets[${i}]: too little of it shows${sheet.label !== undefined ? " to hold its label" : ""}; move it, or the sheets put down after it`,
        );
    });
    for (let i = 0; i < typed.sheets.length; i++)
      for (let j = 0; j < i; j++) {
        if (seenBy.thickness[i]![j] === 0) continue;
        if (seenBy.thickness[i]![j]! < thick || seenBy.seen[i]![j]! < seenEdge)
          problems.push(
            `sheets[${i}]: it overlaps sheets[${j}], but the picture cannot show which lies on top; let them overlap more, where no other sheet covers the edge between them, or keep them apart`,
          );
      }
  },
  draw(scene: Obj, pen: Pen) {
    const typed = scene as unknown as LayersScene;
    const box = boxOf(typed.sheets);
    const ox = margin + outline;
    const oy = margin + outline;
    const at = (p: P): P => ({ x: ox + (p.x - box.x0) * unit, y: oy + (p.y - box.y0) * unit });
    typed.sheets.forEach((sheet) => {
      const shape = shapeOf(sheet);
      const style = {
        class: "sheet",
        fill: colors[sheet.color].fill,
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      };
      if (shape.circle) {
        const c = at(shape.circle.c);
        pen.el("circle", { cx: c.x, cy: c.y, r: shape.circle.r * unit, ...style });
      } else pen.el("path", { d: poly(shape.points!.map(at)), ...style });
    });
    const spots = look(typed.sheets).spots;
    typed.sheets.forEach((sheet, i) => {
      if (sheet.label === undefined) return;
      const p = at(spots[i]!.at);
      pen.text(p.x, p.y, sheet.label, { size: labelSize, fill: textOn(sheet.color) });
    });
    return {
      width: (box.x1 - box.x0) * unit + 2 * ox,
      height: (box.y1 - box.y0) * unit + 2 * oy,
    };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const typed = scene as unknown as LayersScene;
    const box = boxOf(typed.sheets);
    const k = typed.sheets.length;
    const seenBy = look(typed.sheets);
    if (tongue.lang === "ru") return describeRu(typed, box, seenBy);
    const out = [`${k} flat shapes, laid down one after another; each covers what lies under it.`];
    const listed = order(typed.sheets);
    for (const i of listed) {
      const sheet = typed.sheets[i]!;
      const what = `${article(`${colors[sheet.color].word} ${shapeWord(sheet)}`)} ${placeWords(sheet, box)}`;
      out.push(sheet.label === undefined ? `${cap(what)}.` : `Shape ${sheet.label}: ${what}.`);
    }
    for (const i of listed) {
      const on = listed
        .filter((j) => j < i && seenBy.thickness[i]![j]! > 0)
        .map((j) => nameOf(typed.sheets[j]!));
      const under = listed
        .filter((j) => j > i && seenBy.thickness[i]![j]! > 0)
        .map((j) => nameOf(typed.sheets[j]!));
      const parts = [
        on.length > 0 ? `lies on ${joinNames(on)}` : "",
        under.length > 0 ? `${on.length > 0 ? "and " : ""}lies under ${joinNames(under)}` : "",
      ].filter((p) => p !== "");
      out.push(
        parts.length === 0
          ? `${cap(nameOf(typed.sheets[i]!))} touches no other shape.`
          : `${cap(nameOf(typed.sheets[i]!))} ${parts.join(" ")}.`,
      );
    }
    return out.join(" ");
  },
};

// Russian words.

const shapeOfPile = noun(
  "f",
  "плоская фигура",
  "плоские фигуры",
  "плоских фигур",
  "плоские фигуры",
);

/** A sheet's words in the three cases the Russian words take: "красный квадрат", "на красном квадрате", "под красным квадратом". */
type Cases = { nom: string; prep: string; ins: string };

/**
 * casesOf puts a colour and a shape of layers into a case. Every shape of the kind is a masculine
 * noun of a hard stem, "квадрат", "круг", "шестиугольник", and every colour an adjective, so the
 * endings are the same for all: "-ом" and "-ым", or "-ем" and "-им" after the soft "синий".
 */
function casesOf(adjective: string, shape: string): Cases {
  const stem = adjective.slice(0, -2);
  const soft = adjective.endsWith("ий") && !/[гкхжшщч]$/.test(stem);
  return {
    nom: `${adjective} ${shape}`,
    prep: `${stem}${soft ? "ем" : "ом"} ${shape}е`,
    ins: `${stem}${soft || /[гкхжшщч]$/.test(stem) ? "им" : "ым"} ${shape}ом`,
  };
}

const shapesRu: Readonly<Record<LayerShape, string>> = {
  rectangle: "прямоугольник",
  circle: "круг",
  triangle: "треугольник",
  diamond: "ромб",
  hexagon: "шестиугольник",
};

function shapeRu(sheet: Layer): string {
  return sheet.shape === "rectangle" && sheet.size[0] === sheet.size[1]
    ? "квадрат"
    : shapesRu[sheet.shape];
}

/** whatRu says a sheet as its line says it: "жёлтый треугольник вершиной вверх". */
function whatRu(sheet: Layer): string {
  const what = casesOf(colorsRu[sheet.color].m, shapeRu(sheet)).nom;
  if (sheet.shape !== "triangle") return what;
  return `${what} вершиной ${["вверх", "вправо", "вниз", "влево"][(sheet.turn ?? 0) / 90]}`;
}

function nameRu(sheet: Layer): Cases {
  if (sheet.label === undefined) return casesOf(colorsRu[sheet.color].m, shapeRu(sheet));
  return {
    nom: `фигура ${sheet.label}`,
    prep: `фигуре ${sheet.label}`,
    ins: `фигурой ${sheet.label}`,
  };
}

/** placeRu says where a sheet lies on the table: "вверху слева", "в середине"; never "сверху", which a pile reads as "on top". */
function placeRu(sheet: Layer, box: Box): string {
  const x = (sheet.at[0] + sheet.size[0] / 2 - box.x0) / (box.x1 - box.x0);
  const y = (sheet.at[1] + sheet.size[1] / 2 - box.y0) / (box.y1 - box.y0);
  const across = x < 0.36 ? "слева" : x > 0.64 ? "справа" : "";
  const down = y < 0.36 ? "вверху" : y > 0.64 ? "внизу" : "";
  if (!across && !down) return "в середине";
  return [down, across].filter((w) => w !== "").join(" ");
}

function describeRu(typed: LayersScene, box: Box, seenBy: Look): string {
  const out = [
    `${counted(typed.sheets.length, shapeOfPile)}: их клали одну за другой, и каждая закрывает то, что лежит под ней.`,
  ];
  const listed = order(typed.sheets);
  for (const i of listed) {
    const sheet = typed.sheets[i]!;
    out.push(
      sheet.label === undefined
        ? `${cap(whatRu(sheet))} — ${placeRu(sheet, box)}.`
        : `Фигура ${sheet.label}: ${whatRu(sheet)}, ${placeRu(sheet, box)}.`,
    );
  }
  for (const i of listed) {
    const touching = (above: boolean) =>
      listed
        .filter((j) => (above ? j < i : j > i) && seenBy.thickness[i]![j]! > 0)
        .map((j) => nameRu(typed.sheets[j]!));
    const on = touching(true);
    const under = touching(false);
    const parts = [
      on.length > 0 ? `на ${listRu(on.map((c) => c.prep))}` : "",
      under.length > 0 ? `под ${listRu(under.map((c) => c.ins))}` : "",
    ].filter((p) => p !== "");
    const who = cap(nameRu(typed.sheets[i]!).nom);
    out.push(
      parts.length === 0
        ? `${who} не касается других фигур.`
        : `${who} лежит ${parts.join(", а ")}.`,
    );
  }
  return out.join(" ");
}

function cap(words: string): string {
  return `${words[0]!.toUpperCase()}${words.slice(1)}`;
}
