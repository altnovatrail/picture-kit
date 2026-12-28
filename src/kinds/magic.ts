import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { adjective, counted, described, listRu, type Noun, noun } from "../ru.ts";
import { colors, ink, outline } from "../style.ts";
import { n, type P } from "../svg.ts";
import {
  cardHeight,
  cardWidth,
  cardWidthLong,
  checkEntry,
  contentOf,
  drawCard,
  drawContent,
  drawTag,
  type Entry,
  numberOf,
  ordinal,
  plural,
  sayEntry,
  sayEntryRu,
  sayList,
  sayText,
  sayTextRu,
  tagHeight,
  tagWidth,
} from "./magic-parts.ts";

/**
 * Magic: a figure of numbers. Its places are slots — circles or boxes along
 * the lines of a triangle, a square, a star or a wheel — or the cells of a
 * cross or a grid; each holds an entry: a number, a short text, nothing, or
 * the "?" of the question. The lines whose sums matter are the figure's own,
 * and the picture draws them:
 *
 * - triangle: perSide (3–5) slots on each side, corners included, slots
 *   clockwise from the top corner; with centre (perSide odd) one more slot in
 *   the middle, on the three lines from each corner to the middle of the side
 *   across. Lines: the right, bottom and left sides, then the three lines
 *   from the top, bottom-right and bottom-left corners.
 * - square: perSide (3–5) slots on each side, clockwise from the top-left
 *   corner. Lines: the top, right, bottom and left sides.
 * - star: points 5 or 6, a slot at each point and at each crossing of its
 *   lines, clockwise round its outline from the top point, a point and a
 *   crossing in turn. Lines: each straight line, from each point clockwise.
 * - wheel: a middle slot and lines (2–4) straight lines through it, perArm
 *   (1–2) slots on each side of the middle; the middle first, then each arm
 *   clockwise from the top, from the middle outwards. Lines: from each end
 *   clockwise from the top, through the middle.
 * - cross: a row and a column of cells sharing the middle one, arm (1–3)
 *   cells on each side of it; cells row by row from the top. Lines: the row,
 *   the column.
 * - grid: rows by columns (2–5) cells, row by row from the top. Lines: the
 *   rows, the columns, and with diagonals (a square grid) both diagonals,
 *   from the top-left corner and from the top-right one.
 *
 * sums, one for each line in that order, puts a number (or "?") in a tag at
 * the line's end; null shows none. pool shows number cards below the figure,
 * in one row, or in two when there are more than 9, on a narrow sheet, or more than 6 of numbers of
 * four digits or more, on any.
 * facts may give every slot's value: the check then proves that the shown
 * numbers agree, that the lines add up to their tags — or, with no sums, all
 * to one sum — and that the open slots take cards of the pool.
 *
 * rule "neighbours" makes a ring of a triangle or a square of perSide 3 with
 * no centre, its slots in the same order, a corner and the middle of a side
 * in turn: the number in the middle of a side is the sum of the two corners
 * beside it, the last slot standing between the one before it and the first.
 * The corners are drawn as circles and the middles as boxes, whatever slot
 * says. It takes no sums and no pool, and
 * facts then prove the boxes, not lines of one sum. Without rule the lines
 * add up as above.
 *
 * rule "product", for any figure, multiplies along each line instead: a tag of
 * sums is the line's product, and facts prove the products. Places and cards
 * then hold whole numbers from 1 to 10 000, tags 1 to 1 000 000 — 99 999 on a
 * grid, whose columns stand close —, the numbers shown on a line multiply to no
 * more than 1 000 000, and by facts no line does. Neither the picture nor its
 * words tell of the rule, so the statement does.
 */
export const magicShapes = ["triangle", "square", "star", "wheel", "cross", "grid"] as const;
export type MagicShape = (typeof magicShapes)[number];
export const slotLooks = ["circle", "box"] as const;
export type SlotLook = (typeof slotLooks)[number];
export const magicRules = ["neighbours", "product"] as const;
export type MagicRule = (typeof magicRules)[number];
export type Sum = number | null | { ask: true };
export type MagicScene = {
  kind: "magic";
  shape: MagicShape;
  rule?: MagicRule;
  perSide?: number;
  centre?: boolean;
  points?: number;
  lines?: number;
  perArm?: number;
  arm?: number;
  rows?: number;
  columns?: number;
  diagonals?: boolean;
  slot?: SlotLook;
  slots: Entry[];
  sums?: Sum[];
  pool?: (number | string)[];
  facts?: { values: number[] };
};

const limits = { biggest: largestNumber, chars: 5 };
/** The most a tag says, and the most a box of a ring holds by the facts. */
const sumMost = 99999;
/** The most a line multiplies to in a figure of the rule product. */
export const productMost = 1_000_000;
/** A circle slot's radius; a box slot is as wide as a circle. */
const radius = 24;
/** A cell's side, in a cross or a grid. */
const cell = 58;

// The members only some shapes have, and the shapes that have them.
const owners: Record<string, readonly MagicShape[]> = {
  rule: ["triangle", "square"],
  perSide: ["triangle", "square"],
  centre: ["triangle"],
  points: ["star"],
  lines: ["wheel"],
  perArm: ["wheel"],
  arm: ["cross"],
  rows: ["grid"],
  columns: ["grid"],
  diagonals: ["grid"],
  slot: ["triangle", "square", "star", "wheel"],
  sums: ["triangle", "square", "wheel", "cross", "grid"],
};

const order: Record<MagicShape, string> = {
  triangle: "clockwise from the top corner, the middle last",
  square: "clockwise from the top-left corner",
  star: "clockwise round the outline from the top point, a point and a crossing in turn",
  wheel: "the middle first, then each arm clockwise from the top, from the middle outwards",
  cross: "row by row from the top, each row from the left",
  grid: "row by row from the top, each row from the left",
};

/**
 * A line of a figure: its slots in the order the words read them, its name,
 * and where the tag of its sum goes — beside the anchor, out along out, clear
 * pixels away; a square tag steps along x and y apart, as beside a cell; a
 * diagonal's tag stands off the grid's corner, an arrow pointing to it.
 */
type Line = {
  at: number[];
  name: string;
  from: string;
  /** The line's name and the way it is read, in Russian. */
  ru: { name: string; from: string };
  anchor: P;
  out: P;
  clear: number;
  square?: boolean;
  diagonal?: boolean;
};
type Figure = { slots: P[]; lines: Line[]; edges: [P, P][]; cells: boolean };

const lerp = (a: P, b: P, t: number): P => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

const polar = (r: number, degrees: number): P => {
  const a = (degrees * Math.PI) / 180;
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
};

const unit = (p: P): P => {
  const len = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / len, y: p.y / len };
};

/** sayOr joins words with commas and a final "or". */
function sayOr(words: readonly string[]): string {
  return words.length <= 1
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
}

/** direction names the way an angle on the screen points, one of eight. */
function direction(degrees: number): string {
  const words = [
    "right",
    "lower right",
    "bottom",
    "lower left",
    "left",
    "upper left",
    "top",
    "upper right",
  ];
  return words[Math.round((((degrees % 360) + 360) % 360) / 45) % 8]!;
}

/**
 * Case is the case a word of a direction takes in Russian: masculine genitive ("верхнего") or
 * dative ("верхнему"), or feminine genitive, which is also its dative ("верхней").
 */
type Case = "mg" | "md" | "fg";

/** directionRu names the way an angle on the screen points, one of eight, in Russian, in a case. */
function directionRu(degrees: number, c: Case): string {
  const words = [
    ["правый"],
    ["правый", "нижний"],
    ["нижний"],
    ["левый", "нижний"],
    ["левый"],
    ["левый", "верхний"],
    ["верхний"],
    ["правый", "верхний"],
  ];
  const ends = { mg: ["его", "ого"], md: ["ему", "ому"], fg: ["ей", "ой"] }[c];
  return words[Math.round((((degrees % 360) + 360) % 360) / 45) % 8]!.map(
    (w) => `${w.slice(0, -2)}${w.endsWith("ий") ? ends[0] : ends[1]}`,
  ).join(" ");
}

/** frame lays slots along the sides of a polygon centred at 0, 0, corners clockwise. */
function frame(
  corners: P[],
  perSide: number,
  sides: [string, string][],
  sidesRu: [string, string][],
): Figure {
  const k = corners.length;
  const slots: P[] = [];
  corners.forEach((c, s) => {
    for (let j = 0; j < perSide - 1; j++)
      slots.push(lerp(c, corners[(s + 1) % k]!, j / (perSide - 1)));
  });
  const ring = slots.length;
  const lines = corners.map((c, s): Line => {
    const mid = lerp(c, corners[(s + 1) % k]!, 0.5);
    return {
      at: Array.from({ length: perSide }, (_, j) => (s * (perSide - 1) + j) % ring),
      name: sides[s]![0],
      from: sides[s]![1],
      ru: { name: sidesRu[s]![0], from: sidesRu[s]![1] },
      anchor: mid,
      out: unit(mid),
      clear: radius + 10,
    };
  });
  const edges = corners.map((c, s): [P, P] => [c, corners[(s + 1) % k]!]);
  return { slots, lines, edges, cells: false };
}

function triangle(perSide: number, centre: boolean): Figure {
  const side = Math.max(
    (perSide - 1) * (perSide === 3 ? 100 : perSide === 4 ? 80 : 74),
    centre ? 236 : 0,
  );
  const h = (side * Math.sqrt(3)) / 2;
  const corners = [
    { x: 0, y: (-2 * h) / 3 },
    { x: side / 2, y: h / 3 },
    { x: -side / 2, y: h / 3 },
  ];
  const f = frame(
    corners,
    perSide,
    [
      ["the right side", "from the top corner"],
      ["the bottom side", "from the bottom-right corner"],
      ["the left side", "from the bottom-left corner"],
    ],
    [
      ["правая сторона", "от верхнего угла"],
      ["нижняя сторона", "от правого нижнего угла"],
      ["левая сторона", "от левого нижнего угла"],
    ],
  );
  if (!centre) return f;
  const middle = f.slots.length;
  f.slots.push({ x: 0, y: 0 });
  const names = ["the top corner", "the bottom-right corner", "the bottom-left corner"];
  const across = ["the bottom side", "the left side", "the right side"];
  const namesRu = ["верхнего угла", "правого нижнего угла", "левого нижнего угла"];
  const acrossRu = ["нижней стороны", "левой стороны", "правой стороны"];
  corners.forEach((c, s) => {
    const mid = ((s + 1) % 3) * (perSide - 1) + (perSide - 1) / 2;
    f.lines.push({
      at: [s * (perSide - 1), middle, mid],
      name: `the line from ${names[s]}`,
      from: `through the middle to the middle of ${across[s]}`,
      ru: { name: `линия от ${namesRu[s]}`, from: `через середину к середине ${acrossRu[s]}` },
      anchor: c,
      out: unit(c),
      clear: radius + 10,
    });
    f.edges.push([c, f.slots[mid]!]);
  });
  return f;
}

function square(perSide: number): Figure {
  const a = ((perSide - 1) * (perSide === 3 ? 96 : perSide === 4 ? 80 : 74)) / 2;
  return frame(
    [
      { x: -a, y: -a },
      { x: a, y: -a },
      { x: a, y: a },
      { x: -a, y: a },
    ],
    perSide,
    [
      ["the top side", "from the top-left corner"],
      ["the right side", "from the top-right corner"],
      ["the bottom side", "from the bottom-right corner"],
      ["the left side", "from the bottom-left corner"],
    ],
    [
      ["верхняя сторона", "от левого верхнего угла"],
      ["правая сторона", "от правого верхнего угла"],
      ["нижняя сторона", "от правого нижнего угла"],
      ["левая сторона", "от левого нижнего угла"],
    ],
  );
}

function star(points: number): Figure {
  const outer = points === 5 ? 150 : 140;
  const inner = points === 5 ? outer * 0.381966 : outer / Math.sqrt(3);
  const turn = (i: number) => -90 + (i * 360) / points;
  const slots: P[] = [];
  for (let i = 0; i < points; i++) {
    slots.push(polar(outer, turn(i)));
    slots.push(polar(inner, turn(i + 0.5)));
  }
  const lines = Array.from(
    { length: points },
    (_, i): Line => ({
      at: [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 4].map((j) => j % (2 * points)),
      name: `the line from the ${direction(turn(i))} point`,
      from: `to the ${direction(turn(i + 2))} point`,
      ru: {
        name: `линия от ${directionRu(turn(i), "fg")} вершины`,
        from: `к ${directionRu(turn(i + 2), "fg")} вершине`,
      },
      anchor: slots[2 * i]!,
      out: unit(slots[2 * i]!),
      clear: radius + 10,
    }),
  );
  const edges = lines.map((l): [P, P] => [slots[l.at[0]!]!, slots[l.at[3]!]!]);
  return { slots, lines, edges, cells: false };
}

function wheel(count: number, perArm: number): Figure {
  // Four lines put eight arms 45° apart: boxes on them need a longer step to stay clear.
  const step = perArm === 1 ? (count === 4 ? 100 : 84) : count === 4 ? 92 : 80;
  const turn = (a: number) => -90 + (a * 180) / count;
  const slots: P[] = [{ x: 0, y: 0 }];
  for (let a = 0; a < 2 * count; a++)
    for (let j = 1; j <= perArm; j++) slots.push(polar(j * step, turn(a)));
  const arm = (a: number) => Array.from({ length: perArm }, (_, j) => 1 + a * perArm + j);
  const lines = Array.from({ length: count }, (_, i): Line => {
    const end = slots[1 + i * perArm + perArm - 1]!;
    return {
      at: [...arm(i).reverse(), 0, ...arm(i + count)],
      name: `the line from the ${direction(turn(i))} end`,
      from: `through the middle to the ${direction(turn(i + count))} end`,
      ru: {
        name: `линия от ${directionRu(turn(i), "mg")} конца`,
        from: `через середину к ${directionRu(turn(i + count), "md")} концу`,
      },
      anchor: end,
      out: unit(end),
      clear: radius + 10,
    };
  });
  const edges = lines.map((l): [P, P] => [slots[l.at[0]!]!, slots[l.at[l.at.length - 1]!]!]);
  return { slots, lines, edges, cells: false };
}

function cross(arm: number): Figure {
  const slots: P[] = [];
  for (let j = 0; j < arm; j++) slots.push({ x: 0, y: (j - arm) * cell });
  for (let i = -arm; i <= arm; i++) slots.push({ x: i * cell, y: 0 });
  for (let j = 1; j <= arm; j++) slots.push({ x: 0, y: j * cell });
  const side = { clear: cell / 2 + 10, square: true };
  return {
    slots,
    lines: [
      {
        at: Array.from({ length: 2 * arm + 1 }, (_, i) => arm + i),
        name: "the row",
        from: "from left to right",
        ru: { name: "ряд", from: "слева направо" },
        anchor: { x: arm * cell, y: 0 },
        out: { x: 1, y: 0 },
        ...side,
      },
      {
        at: [
          ...Array.from({ length: arm }, (_, j) => j),
          2 * arm,
          ...Array.from({ length: arm }, (_, j) => 3 * arm + 1 + j),
        ],
        name: "the column",
        from: "from top to bottom",
        ru: { name: "столбец", from: "сверху вниз" },
        anchor: { x: 0, y: arm * cell },
        out: { x: 0, y: 1 },
        ...side,
      },
    ],
    edges: [],
    cells: true,
  };
}

function grid(rows: number, columns: number, diagonals: boolean): Figure {
  const slots: P[] = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < columns; j++)
      slots.push({ x: (j - (columns - 1) / 2) * cell, y: (i - (rows - 1) / 2) * cell });
  const at = (i: number, j: number) => i * columns + j;
  const side = { clear: cell / 2 + 10, square: true };
  const lines: Line[] = [];
  for (let i = 0; i < rows; i++)
    lines.push({
      at: Array.from({ length: columns }, (_, j) => at(i, j)),
      name: `row ${i + 1}`,
      from: "from left to right",
      ru: { name: `ряд ${i + 1}`, from: "слева направо" },
      anchor: slots[at(i, columns - 1)]!,
      out: { x: 1, y: 0 },
      ...side,
    });
  for (let j = 0; j < columns; j++)
    lines.push({
      at: Array.from({ length: rows }, (_, i) => at(i, j)),
      name: `column ${j + 1}`,
      from: "from top to bottom",
      ru: { name: `столбец ${j + 1}`, from: "сверху вниз" },
      anchor: slots[at(rows - 1, j)]!,
      out: { x: 0, y: 1 },
      ...side,
    });
  if (diagonals) {
    lines.push({
      at: Array.from({ length: rows }, (_, i) => at(i, i)),
      name: "the diagonal from the top-left corner",
      from: "down to the bottom-right corner",
      ru: { name: "диагональ от левого верхнего угла", from: "вниз к правому нижнему углу" },
      anchor: slots[at(rows - 1, columns - 1)]!,
      out: { x: 1, y: 1 },
      ...side,
      diagonal: true,
    });
    lines.push({
      at: Array.from({ length: rows }, (_, i) => at(i, columns - 1 - i)),
      name: "the diagonal from the top-right corner",
      from: "down to the bottom-left corner",
      ru: { name: "диагональ от правого верхнего угла", from: "вниз к левому нижнему углу" },
      anchor: slots[at(rows - 1, 0)]!,
      out: { x: -1, y: 1 },
      ...side,
      diagonal: true,
    });
  }
  return { slots, lines, edges: [], cells: true };
}

function figureOf(s: MagicScene): Figure {
  switch (s.shape) {
    case "triangle":
      return triangle(s.perSide ?? 3, s.centre === true);
    case "square":
      return square(s.perSide ?? 3);
    case "star":
      return star(s.points ?? 5);
    case "wheel":
      return wheel(s.lines ?? 3, s.perArm ?? 1);
    case "cross":
      return cross(s.arm ?? 1);
    case "grid":
      return grid(s.rows ?? 3, s.columns ?? 3, s.diagonals === true);
  }
}

/** arrowFrom draws a short arrow from a to b, its head at b. */
function arrowFrom(pen: Pen, a: P, b: P): void {
  const u = unit({ x: b.x - a.x, y: b.y - a.y });
  const back = { x: b.x - u.x * 8, y: b.y - u.y * 8 };
  pen.el("path", {
    d: `M${n(a.x)} ${n(a.y)}L${n(back.x)} ${n(back.y)}`,
    stroke: ink,
    "stroke-width": 2.5,
    "stroke-linecap": "round",
  });
  pen.el("path", {
    d: `M${n(b.x)} ${n(b.y)}L${n(back.x - u.y * 5)} ${n(back.y + u.x * 5)}L${n(back.x + u.y * 5)} ${n(back.y - u.x * 5)}Z`,
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

/** magicLines lists the lines of a checked scene, each as the indices of its slots. */
export function magicLines(scene: MagicScene): number[][] {
  return figureOf(scene).lines.map((l) => l.at);
}

/** tagAt is the centre of the tag of a line, w pixels wide; a diagonal's arrow is drawn on the way. */
function tagAt(line: Line, w: number, pen?: Pen): P {
  const h = tagHeight;
  if (line.diagonal) {
    const sx = line.out.x;
    const corner = { x: line.anchor.x + (sx * cell) / 2, y: line.anchor.y + cell / 2 };
    const tip = { x: corner.x + sx * 26, y: corner.y + 26 };
    if (pen) arrowFrom(pen, { x: corner.x + sx * 6, y: corner.y + 6 }, tip);
    return { x: tip.x + sx * (w / 2 - 6), y: tip.y + h / 2 + 1 };
  }
  if (line.square)
    return {
      x: line.anchor.x + line.out.x * (line.clear + w / 2),
      y: line.anchor.y + line.out.y * (line.clear + h / 2),
    };
  const reach = line.clear + Math.abs(line.out.x) * (w / 2) + Math.abs(line.out.y) * (h / 2);
  return { x: line.anchor.x + line.out.x * reach, y: line.anchor.y + line.out.y * reach };
}

const sumText = (sum: Sum): string | undefined =>
  sum === null ? undefined : typeof sum === "number" ? String(sum) : "?";

const plainText = (value: number | string): string => String(value);

/** productOf multiplies the numbers of a line. */
export const productOf = (values: readonly number[]): number => values.reduce((a, b) => a * b, 1);

/** checkProducts reads the numbers a figure of the rule product shows: no 0, and no line above the most. */
function checkProducts(s: MagicScene, lines: readonly Line[], problems: Problems): void {
  const zero = "a figure of the rule product holds numbers from 1";
  s.slots.forEach((e, i) => {
    if (numberOf(e) === 0) problems.push(`slots[${i}]: ${zero}`);
  });
  s.sums?.forEach((sum, i) => {
    if (sum === 0) problems.push(`sums[${i}]: ${zero}`);
    else if (s.shape === "grid" && typeof sum === "number" && sum > sumMost)
      problems.push(`sums[${i}]: at most ${sumMost} on a grid, whose columns stand close`);
  });
  s.pool?.forEach((card, i) => {
    if (card === 0) problems.push(`pool[${i}]: ${zero}`);
  });
  for (const line of lines) {
    const shown = productOf(line.at.map((j) => numberOf(s.slots[j]!) ?? 1));
    if (shown > productMost)
      problems.push(`slots: the numbers on ${line.name} multiply to more than ${productMost}`);
  }
}

function isFlag(value: unknown): boolean {
  return value === undefined || typeof value === "boolean";
}

/** lookAt is how a slot of a figure with no cells is drawn: in a ring of neighbours, a corner a circle, a middle a box. */
function lookAt(s: MagicScene, i: number): SlotLook {
  if (s.rule !== "neighbours") return s.slot ?? "circle";
  return i % 2 === 0 ? "circle" : "box";
}

function lookOf(s: MagicScene): "circle" | "box" | "cell" {
  return s.shape === "cross" || s.shape === "grid" ? "cell" : (s.slot ?? "circle");
}

/** drawSlot draws one place of the figure with what it holds, centred at p. */
function drawSlot(pen: Pen, entry: Entry, p: P, look: "circle" | "box"): void {
  const c = contentOf(entry);
  const dashed = c.ask === true;
  const paint = {
    fill: colors[c.fill ?? "white"].fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": dashed ? "6 5" : undefined,
  };
  if (look === "circle") pen.el("circle", { class: "slot", cx: p.x, cy: p.y, r: radius, ...paint });
  else
    pen.el("rect", {
      class: "slot",
      x: p.x - radius,
      y: p.y - radius,
      width: 2 * radius,
      height: 2 * radius,
      rx: 8,
      ...paint,
    });
  drawContent(pen, entry, p.x, p.y, 2 * radius, { dashed });
}

/** The Russian words of the places of a figure: each a noun, with its dative after "по 1". */
const slotsRu: Record<"circle" | "box" | "cell", { word: Noun; dat: string }> = {
  circle: { word: noun("m", "кружок", "кружка", "кружков", "кружки"), dat: "кружку" },
  box: { word: noun("n", "окошко", "окошка", "окошек", "окошки"), dat: "окошку" },
  cell: { word: noun("f", "клетка", "клетки", "клеток", "клетки"), dat: "клетке" },
};
const lineRu = noun("f", "линия", "линии", "линий", "линии");
const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");

const capitalRu = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}`;

function describeRu(s: MagicScene, f: Figure): string {
  const { word, dat } = slotsRu[lookOf(s)];
  const g = word.g;
  const count = f.slots.length;
  const say = (i: number) => sayEntryRu(s.slots[i]!);
  const read = (l: Line) => `${capitalRu(l.ru.name)}, ${l.ru.from}: ${l.at.map(say).join(", ")}.`;
  const out: string[] = [];
  switch (s.shape) {
    case "triangle":
    case "square": {
      const p = s.perSide ?? 3;
      const what = s.shape === "triangle" ? "Треугольник" : "Квадрат";
      const corner = `${adjective("каждый")[g]} ${adjective("угловой")[g]} ${word.one}`;
      const half = count / 2;
      out.push(
        s.rule === "neighbours"
          ? `${what}: ${counted(half, slotsRu.circle.word)} в углах и ${counted(half, slotsRu.box.word)} в серединах сторон; число в каждом окошке — сумма чисел в двух кружках рядом с ним.`
          : s.centre
            ? `${what}: ${counted(count, word)}, по ${p} на каждой стороне, ${corner} стоит на двух сторонах, и ещё 1 в середине, на трёх линиях, которые соединяют каждый угол с серединой противоположной стороны.`
            : `${what}: ${counted(count, word)}, по ${p} на каждой стороне; ${corner} стоит на двух сторонах.`,
      );
      out.push(...f.lines.map(read));
      break;
    }
    case "star": {
      const k = s.points ?? 5;
      // A star's places are circles or boxes: "1-й" кружок, "1-е" окошко.
      const end = g === "n" ? "е" : "й";
      out.push(
        `${k === 5 ? "Пятиконечная" : "Шестиконечная"} звезда: ${counted(count, word)}, ${k} на её вершинах и ${k} там, где пересекаются её линии. По часовой стрелке от верхней вершины, вершина и пересечение по очереди, в них: ${s.slots.map((_, i) => say(i)).join(", ")}.`,
      );
      out.push(
        `Каждая из её ${k} прямых линий проходит через 4 из них: ${f.lines
          .map((l) => listRu(l.at.map((j) => `${j + 1}-${end}`)))
          .join("; ")}.`,
      );
      break;
    }
    case "wheel": {
      const k = s.lines ?? 3;
      const per = s.perArm ?? 1;
      out.push(
        `Колесо: ${counted(count, word)}, 1 в середине и ${described(adjective("прямой"), lineRu, k)} через него, на каждой линии по ${per === 1 ? `1 ${dat}` : counted(per, word)} с каждой стороны от середины. ${capitalRu(adjective("средний")[g])} ${word.one} стоит на всех линиях, в нём: ${say(0)}.`,
      );
      out.push(...f.lines.map(read));
      break;
    }
    case "cross": {
      const a = 2 * (s.arm ?? 1) + 1;
      out.push(
        `Крест: ${counted(count, word)}, ряд из ${a} и столбец из ${a} с общей средней клеткой.`,
      );
      out.push(...f.lines.map(read));
      break;
    }
    case "grid": {
      const rows = s.rows ?? 3;
      out.push(`Сетка: ${counted(rows, rowRu)} по ${counted(s.columns ?? 3, word)}.`);
      out.push(...f.lines.slice(0, rows).map(read));
      break;
    }
  }
  if (s.sums?.some((sum) => sum !== null))
    out.push(
      `Числа на ярлычках у концов линий: ${listRu(
        s.sums.flatMap((sum, i) => {
          const text = sumText(sum);
          return text === undefined ? [] : [`${f.lines[i]!.ru.name} — ${text}`];
        }),
      )}.`,
    );
  if (s.pool)
    out.push(`Внизу карточки с числами: ${listRu(s.pool.map((c) => sayTextRu(String(c))))}.`);
  return out.join(" ");
}

export const magic: Kind = {
  kind: "magic",
  members: [
    "kind",
    "shape",
    "rule",
    "perSide",
    "centre",
    "points",
    "lines",
    "perArm",
    "arm",
    "rows",
    "columns",
    "diagonals",
    "slot",
    "slots",
    "sums",
    "pool",
    "facts",
  ],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    const start = problems.length;
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const shape = oneOf(scene.shape, magicShapes, "shape", problems);
    if (problems.length > before) return;
    for (const [member, shapes] of Object.entries(owners))
      if (
        scene[member] !== undefined &&
        !shapes.includes(shape) &&
        !(member === "rule" && scene.rule === "product")
      )
        problems.push(`${member}: is for ${sayOr(shapes.map((s) => `a ${s}`))}, not a ${shape}`);
    const sized = problems.length;
    for (const flag of ["centre", "diagonals"])
      if (!isFlag(scene[flag])) problems.push(`${flag}: must be true or false`);
    if (scene.rule !== undefined && scene.rule !== "product") {
      oneOf(scene.rule, magicRules, "rule", problems);
      const ring = "a figure of the rule neighbours";
      if (scene.perSide !== undefined && scene.perSide !== 3)
        problems.push(`perSide: ${ring} has 3 on each side`);
      if (scene.centre === true) problems.push(`centre: ${ring} has no middle place`);
      if (scene.sums !== undefined)
        problems.push(`sums: ${ring} has no line sums; each box is the sum of its two circles`);
      if (scene.pool !== undefined) problems.push(`pool: ${ring} takes no cards`);
    } else if (scene.perSide !== undefined) int(scene.perSide, "perSide", problems, 3, 5);
    if (scene.points !== undefined) int(scene.points, "points", problems, 5, 6);
    if (scene.lines !== undefined) int(scene.lines, "lines", problems, 2, 4);
    if (scene.perArm !== undefined) int(scene.perArm, "perArm", problems, 1, 2);
    if (scene.arm !== undefined) int(scene.arm, "arm", problems, 1, 3);
    if (scene.rows !== undefined) int(scene.rows, "rows", problems, 2, 5);
    if (scene.columns !== undefined) int(scene.columns, "columns", problems, 2, 5);
    if (scene.slot !== undefined) oneOf(scene.slot, slotLooks, "slot", problems);
    if (scene.centre === true && shape === "triangle" && ((scene.perSide as number) ?? 3) % 2 === 0)
      problems.push(
        "centre: needs an odd perSide, 3 or 5, so that each line from a corner ends in the middle slot of the side across",
      );
    if (scene.diagonals === true && shape === "grid" && (scene.rows ?? 3) !== (scene.columns ?? 3))
      problems.push("diagonals: only a square grid, as many rows as columns, has diagonals");
    if (problems.length > sized) return;
    const typed = scene as unknown as MagicScene;
    const f = figureOf(typed);
    const count = f.slots.length;
    const slots = Array.isArray(scene.slots) ? scene.slots : [];
    if (!Array.isArray(scene.slots) || slots.length !== count)
      problems.push(`slots: must hold ${count} entries, one for each place, ${order[shape]}`);
    slots.forEach((e, i) => {
      checkEntry(e, `slots[${i}]`, problems, limits);
    });
    if (scene.sums !== undefined) {
      const k = f.lines.length;
      const sums = Array.isArray(scene.sums) ? scene.sums : [];
      if (!Array.isArray(scene.sums) || sums.length !== k)
        problems.push(
          `sums: must hold ${k}, one for each line: ${f.lines.map((l) => l.name).join(", ")}; null where no tag is shown`,
        );
      sums.forEach((sum, i) => {
        const path = `sums[${i}]`;
        if (sum === null) return;
        if (isObj(sum)) {
          if (sum.ask !== true || Object.keys(sum).length !== 1)
            problems.push(`${path}: must be a whole number, null or {"ask": true}`);
          return;
        }
        int(sum, path, problems, 0, scene.rule === "product" ? productMost : sumMost);
      });
    }
    if (scene.pool !== undefined) {
      list(scene.pool, "pool", problems, 1, 12).forEach((card, i) => {
        const path = `pool[${i}]`;
        if (typeof card === "number") int(card, path, problems, 0, limits.biggest);
        else if (typeof card !== "string" || card.trim() === "" || card.trim() === "?")
          problems.push(`${path}: must be a whole number or a short text`);
        else if ([...card].length > limits.chars)
          problems.push(`${path}: at most ${limits.chars} characters`);
      });
    }
    const product = scene.rule === "product";
    if (product && problems.length === start) checkProducts(typed, f.lines, problems);
    if (scene.facts === undefined || problems.length > start) return;
    if (!isObj(scene.facts)) {
      problems.push("facts: must hold values, a number for each slot");
      return;
    }
    only(scene.facts, ["values"], "facts", problems);
    const values = list(scene.facts.values, "facts.values", problems, count, count);
    values.forEach((v, i) => {
      if (product) int(v, `facts.values[${i}]`, problems, 1, limits.biggest);
      else int(v, `facts.values[${i}]`, problems, 0, sumMost);
    });
    if (problems.length > start) return;
    const known = values as number[];
    typed.slots.forEach((e, i) => {
      const shown = numberOf(e);
      if (shown !== undefined && shown !== known[i])
        problems.push(`facts.values[${i}]: slots[${i}] shows ${shown}, not ${known[i]}`);
    });
    if (typed.rule === "neighbours") {
      for (const [a, box, b] of magicLines(typed) as [number, number, number][])
        if (known[box] !== known[a]! + known[b]!)
          problems.push(
            `facts.values[${box}]: the box holds ${known[box]}, and the two circles beside it make ${known[a]! + known[b]!}`,
          );
      return;
    }
    const totals = f.lines.map((l) =>
      product ? productOf(l.at.map((j) => known[j]!)) : l.at.reduce((sum, j) => sum + known[j]!, 0),
    );
    const makes = product ? "multiplies to" : "adds up to";
    if (product)
      totals.forEach((t, i) => {
        if (t > productMost)
          problems.push(`facts.values: ${f.lines[i]!.name} multiplies to more than ${productMost}`);
      });
    if (typed.sums)
      typed.sums.forEach((sum, i) => {
        if (typeof sum === "number" && totals[i] !== sum)
          problems.push(
            `sums[${i}]: ${f.lines[i]!.name} ${makes} ${totals[i]} by facts.values, not ${sum}`,
          );
      });
    else
      totals.forEach((t, i) => {
        if (t !== totals[0])
          problems.push(
            `facts.values: ${f.lines[i]!.name} ${makes} ${t}, ${f.lines[0]!.name} to ${totals[0]}; with no sums, every line has one ${product ? "product" : "sum"}`,
          );
      });
    if (typed.pool) {
      const left = typed.pool.filter((c) => typeof c === "number") as number[];
      typed.slots.forEach((e, i) => {
        if (numberOf(e) !== undefined) return;
        const k = left.indexOf(known[i]!);
        if (k < 0)
          problems.push(
            `facts.values[${i}]: ${known[i]} goes in an open slot, but no card of the pool is left with it`,
          );
        else left.splice(k, 1);
      });
    }
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as MagicScene;
    const f = figureOf(s);
    const look = lookOf(s);
    const half = look === "cell" ? cell / 2 : radius;
    const box = {
      x0: Number.POSITIVE_INFINITY,
      y0: Number.POSITIVE_INFINITY,
      x1: Number.NEGATIVE_INFINITY,
      y1: Number.NEGATIVE_INFINITY,
    };
    const grow = (x: number, y: number, rx: number, ry: number) => {
      box.x0 = Math.min(box.x0, x - rx);
      box.y0 = Math.min(box.y0, y - ry);
      box.x1 = Math.max(box.x1, x + rx);
      box.y1 = Math.max(box.y1, y + ry);
    };
    for (const p of f.slots) grow(p.x, p.y, half, half);
    const sub = pen.sub();
    for (const [a, b] of f.edges)
      sub.el("path", {
        d: `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`,
        stroke: ink,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
    if (look === "cell") {
      // every fill first, then every outline, so that shared sides are one line
      s.slots.forEach((e, i) => {
        const p = f.slots[i]!;
        sub.el("rect", {
          class: "slot",
          x: p.x - cell / 2,
          y: p.y - cell / 2,
          width: cell,
          height: cell,
          fill: colors[contentOf(e).fill ?? "white"].fill,
        });
      });
      for (const p of f.slots)
        sub.el("rect", {
          x: p.x - cell / 2,
          y: p.y - cell / 2,
          width: cell,
          height: cell,
          fill: "none",
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
      s.slots.forEach((e, i) => {
        drawContent(sub, e, f.slots[i]!.x, f.slots[i]!.y, cell);
      });
    } else
      s.slots.forEach((e, i) => {
        drawSlot(sub, e, f.slots[i]!, lookAt(s, i));
      });
    // The columns of a grid stand closer than the tags of numbers of four digits are wide.
    const tight =
      s.shape === "grid" && (s.sums ?? []).some((sum) => typeof sum === "number" && sum > 999);
    s.sums?.forEach((sum, i) => {
      const text = sumText(sum);
      if (text === undefined) return;
      const w = tagWidth(text, tight);
      const at = tagAt(f.lines[i]!, w, sub);
      drawTag(sub, at.x, at.y, text, tight);
      grow(at.x, at.y, w / 2, tagHeight / 2);
    });
    if (s.pool) {
      // Numbers of four digits or more take wider cards, and many of them two rows; on a narrow
      // sheet so do more short cards than a figure is wide, or its numbers would shrink with them.
      const long = s.pool.some((card) => plainText(card).length > 3);
      const w = long ? cardWidthLong : cardWidth;
      const inRow = long ? 6 : pen.tongue.narrow ? 9 : s.pool.length;
      const perRow = s.pool.length > inRow ? Math.ceil(s.pool.length / 2) : s.pool.length;
      const step = w + 10;
      const mid = (box.x0 + box.x1) / 2;
      const top = box.y1 + 24 + cardHeight / 2;
      s.pool.forEach((card, i) => {
        const row = Math.floor(i / perRow);
        const k = Math.min(perRow, s.pool!.length - row * perRow);
        const x = mid + ((i % perRow) - (k - 1) / 2) * step;
        const y = top + row * (cardHeight + 10);
        drawCard(sub, x, y, plainText(card), w);
        grow(x, y, w / 2, cardHeight / 2);
      });
    }
    pen.place(sub, margin - box.x0, margin - box.y0);
    return { width: box.x1 - box.x0 + 2 * margin, height: box.y1 - box.y0 + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as MagicScene;
    const f = figureOf(s);
    if (tongue.lang === "ru") return describeRu(s, f);
    const look = lookOf(s);
    const noun = look === "cell" ? "cell" : look === "box" ? "box" : "circle";
    const nouns = noun === "box" ? "boxes" : `${noun}s`;
    const count = f.slots.length;
    const say = (i: number) => sayEntry(s.slots[i]!);
    const read = (l: Line) =>
      `${l.name[0]!.toUpperCase()}${l.name.slice(1)}, ${l.from}: ${l.at.map(say).join(", ")}.`;
    const out: string[] = [];
    switch (s.shape) {
      case "triangle":
      case "square": {
        const p = s.perSide ?? 3;
        const what = s.shape === "triangle" ? "A triangle" : "A square";
        out.push(
          s.rule === "neighbours"
            ? `${what} of ${count / 2} circles at its corners and ${count / 2} boxes in the middles of its sides; each box is the sum of the two circles beside it.`
            : s.centre
              ? `${what} of ${plural(count, noun, nouns)}: ${p} on each side, each corner ${noun} on two sides, and 1 more in the middle, on the three lines that join each corner to the middle of the side across.`
              : `${what} of ${plural(count, noun, nouns)}, ${p} on each side; each corner ${noun} is on two sides.`,
        );
        out.push(...f.lines.map(read));
        break;
      }
      case "star": {
        const k = s.points ?? 5;
        out.push(
          `A ${k === 5 ? "five" : "six"}-pointed star of ${count} ${nouns}: ${k} at its points and ${k} where its lines cross. Clockwise round the star from the top point, a point and then a crossing in turn, they hold: ${s.slots.map((_, i) => say(i)).join(", ")}.`,
        );
        out.push(
          `Each of its ${k} straight lines runs through 4 of them: ${f.lines
            .map((l) => sayList(l.at.map((j) => ordinal(j + 1))))
            .join("; ")}.`,
        );
        break;
      }
      case "wheel": {
        const k = s.lines ?? 3;
        const per = s.perArm ?? 1;
        out.push(
          `A wheel of ${plural(count, noun, nouns)}: 1 in the middle and ${k} straight lines through it, with ${per} ${per === 1 ? noun : nouns} on each side of the middle on every line. The middle ${noun}, on every line, holds ${say(0)}.`,
        );
        out.push(...f.lines.map(read));
        break;
      }
      case "cross": {
        const a = s.arm ?? 1;
        out.push(
          `A cross of ${count} cells: a row of ${2 * a + 1} and a column of ${2 * a + 1} that share the middle cell.`,
        );
        out.push(...f.lines.map(read));
        break;
      }
      case "grid": {
        const rows = s.rows ?? 3;
        const columns = s.columns ?? 3;
        out.push(`A grid of cells, ${plural(rows, "row")} of ${columns}.`);
        out.push(...f.lines.slice(0, rows).map(read));
        break;
      }
    }
    if (s.sums?.some((sum) => sum !== null))
      out.push(
        `Tags at the ends of the lines show numbers: ${sayList(
          s.sums.flatMap((sum, i) => {
            const text = sumText(sum);
            return text === undefined ? [] : [`${text} at ${f.lines[i]!.name}`];
          }),
        )}.`,
      );
    if (s.pool)
      out.push(`Below are number cards: ${sayList(s.pool.map((c) => sayText(String(c))))}.`);
    return out.join(" ");
  },
};
