import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { pointIn } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, noun, ordinalRu } from "../ru.ts";
import { type ColorName, colors, ink, outline } from "../style.ts";
import { byCodeUnit, n, type P } from "../svg.ts";
import { article } from "../words.ts";

/**
 * Matchsticks: matches laid on a table. Either a text — digits as on a digital
 * clock and the signs + − = — that the kind lays out in matches, or sticks
 * between neighbouring points of a square or a triangular grid, for squares and
 * triangles. A match may be coloured, to show the one that moves or goes; an
 * empty place, drawn dashed, shows where a match was or could go.
 */
export type Mark = "ghost" | ColorName;
export type Stick = [number, number, number, number];
export type MatchsticksScene = {
  kind: "matchsticks";
  text?: string;
  marks?: { char: number; place: string; mark: Mark }[];
  /** Whether every 1 of a text takes a digit's full cell, with room at its left for a match. */
  wide?: boolean;
  grid?: "square" | "triangle";
  sticks?: (Stick | { at: Stick; mark?: Mark })[];
};

const members = ["kind", "text", "marks", "wide", "grid", "sticks"] as const;
const grids = ["square", "triangle"] as const;
/** The colours a match may take: each stands out from a plain match and from an empty place. */
const marked: readonly ColorName[] = ["red", "orange", "green", "blue", "purple", "pink", "black"];
const wood = "#f2cf8d";
/** A match is a step of the grid long, less a little at each end so that matches meeting at a point keep apart. */
const square = { step: 50, inset: 7, across: 12, down: 8 };
const triangle = { step: 56, inset: 9, across: 10, down: 7 };
const body = 7;
const pad = 8;
const widest = 640;
/** The gap between two symbols of a text, in steps. */
const gap = 0.6;

/** Where each place of a symbol lies in its cell, one step wide and two tall. */
const places: Record<string, Stick> = {
  top: [0, 0, 1, 0],
  "upper-left": [0, 0, 0, 1],
  "upper-right": [1, 0, 1, 1],
  middle: [0, 1, 1, 1],
  "lower-left": [0, 1, 0, 2],
  "lower-right": [1, 1, 1, 2],
  bottom: [0, 2, 1, 2],
  upright: [0.5, 0.5, 0.5, 1.5],
  upper: [0, 0.7, 1, 0.7],
  lower: [0, 1.3, 1, 1.3],
};
const digitPlaces = [
  "top",
  "upper-left",
  "upper-right",
  "middle",
  "lower-left",
  "lower-right",
  "bottom",
];
/** shapes are the places of the matches of each symbol a text may hold, "-" for the minus. */
export const shapes: Readonly<Record<string, readonly string[]>> = {
  "0": ["top", "upper-left", "upper-right", "lower-left", "lower-right", "bottom"],
  "1": ["upper-right", "lower-right"],
  "2": ["top", "upper-right", "middle", "lower-left", "bottom"],
  "3": ["top", "upper-right", "middle", "lower-right", "bottom"],
  "4": ["upper-left", "upper-right", "middle", "lower-right"],
  "5": ["top", "upper-left", "middle", "lower-right", "bottom"],
  "6": ["top", "upper-left", "middle", "lower-left", "lower-right", "bottom"],
  "7": ["top", "upper-right", "lower-right"],
  "8": digitPlaces,
  "9": ["top", "upper-left", "upper-right", "middle", "lower-right", "bottom"],
  "+": ["middle", "upright"],
  "-": ["middle"],
  "=": ["upper", "lower"],
};

/** placesOf is every place a symbol may have a mark at: a digit's seven, a sign's own. */
export function placesOf(c: string): readonly string[] {
  if (/[0-9]/.test(c)) return digitPlaces;
  return c === "=" ? ["upper", "lower"] : ["middle", "upright"];
}

const symbolOf = (c: string) => (c === "−" ? "-" : c);
const words = (place: string) => place.replace("-", " ");
const ordinal = (k: number) =>
  `${k}${k % 10 === 1 && k !== 11 ? "st" : k % 10 === 2 && k !== 12 ? "nd" : k % 10 === 3 && k !== 13 ? "rd" : "th"}`;

type Laid = {
  sticks: { a: P; b: P; mark?: Mark | undefined; symbol?: number }[];
  inset: number;
  width: number;
  height: number;
};

/** layText lays out the symbols of a text from the left, in steps; a 1 stands narrow unless a mark needs its cell or wide gives it. */
function layText(s: MatchsticksScene): Laid {
  const chars = [...(s.text ?? "")].map(symbolOf);
  const marks = s.marks ?? [];
  const sticks: Laid["sticks"] = [];
  let x = 0;
  chars.forEach((c, i) => {
    if (c === " ") {
      x += 0.4 + gap;
      return;
    }
    const own = marks.filter((m) => m.char === i);
    const narrow =
      c === "1" &&
      s.wide !== true &&
      own.every((m) => m.place === "upper-right" || m.place === "lower-right");
    const shift = narrow ? -1 : 0;
    const put = (place: string, mark?: Mark) => {
      const [x1, y1, x2, y2] = places[place]!;
      const at = (u: number, v: number): P => ({
        x: (x + u + shift) * square.step,
        y: v * square.step,
      });
      sticks.push({ a: at(x1, y1), b: at(x2, y2), mark, symbol: i });
    };
    for (const m of own) if (m.mark === "ghost") put(m.place, "ghost");
    for (const place of shapes[c]!) put(place, own.find((m) => m.place === place)?.mark);
    x += (narrow ? 0 : 1) + gap;
  });
  // A wide 1 that opens the text keeps the empty left of its cell too.
  return frame(sticks, square.inset, s.wide ? 0 : undefined);
}

function pointOf(grid: "square" | "triangle", x: number, y: number): P {
  return grid === "square"
    ? { x: x * square.step, y: y * square.step }
    : { x: x * triangle.step, y: (y * triangle.step * Math.sqrt(3)) / 2 };
}

function stickOf(v: unknown): { at: Stick; mark?: Mark } {
  return Array.isArray(v) ? { at: v as Stick } : (v as { at: Stick; mark?: Mark });
}

function layGrid(s: MatchsticksScene): Laid {
  const grid = s.grid ?? "square";
  const sticks = (s.sticks ?? []).map((v) => {
    const { at, mark } = stickOf(v);
    return { a: pointOf(grid, at[0], at[1]), b: pointOf(grid, at[2], at[3]), mark };
  });
  return frame(sticks, grid === "square" ? square.inset : triangle.inset);
}

/** frame moves the sticks so that the picture starts at its margin, and measures it. */
function frame(sticks: Laid["sticks"], inset: number, from?: number): Laid {
  const xs = sticks.flatMap((t) => [t.a.x, t.b.x]);
  const ys = sticks.flatMap((t) => [t.a.y, t.b.y]);
  const left = from ?? Math.min(...xs);
  const dx = margin + pad - left;
  const dy = margin + pad - Math.min(...ys);
  return {
    sticks: sticks.map((t) => ({
      ...t,
      a: { x: t.a.x + dx, y: t.a.y + dy },
      b: { x: t.b.x + dx, y: t.b.y + dy },
    })),
    inset,
    width: Math.max(...xs) - left + 2 * (margin + pad),
    height: Math.max(...ys) - Math.min(...ys) + 2 * (margin + pad),
  };
}

function checkMark(v: unknown, path: string, problems: Problems): Mark | undefined {
  if (v === "ghost") return "ghost";
  if (typeof v === "string" && (marked as readonly string[]).includes(v)) return v as Mark;
  problems.push(
    `${path}: must be "ghost", for an empty place drawn dashed, or a colour that stands out from a plain match: ${marked.join(", ")}`,
  );
  return undefined;
}

function checkText(scene: Obj, problems: Problems): void {
  if (scene.grid !== undefined)
    problems.push("grid: only sticks stand on a grid; a text lays out its own matches");
  const t = text(scene.text, "text", problems, 12);
  const chars = [...t].map(symbolOf);
  for (const c of new Set(chars))
    if (!(c in shapes) && c !== " ")
      problems.push(`text: "${c}" cannot be laid in matches here; use digits, + − = and spaces`);
  if (t !== "" && t.trim() !== t) problems.push("text: leave out the spaces at its ends");
  if (scene.wide !== undefined && scene.wide !== true)
    problems.push("wide: must be true, or left out");
  else if (scene.wide && !chars.includes("1"))
    problems.push("wide: gives every 1 its full cell, and the text has none; leave it out");
  if (scene.marks !== undefined) {
    const seen: string[] = [];
    list(scene.marks, "marks", problems, 1, 12).forEach((m, i) => {
      const path = `marks[${i}]`;
      if (!isObj(m)) {
        problems.push(`${path}: must be a mark with char, place and mark`);
        return;
      }
      only(m, ["char", "place", "mark"], path, problems);
      const k = int(m.char, `${path}.char`, problems, 0, Math.max(0, chars.length - 1));
      const c = chars[k];
      const mark = checkMark(m.mark, `${path}.mark`, problems);
      if (c === undefined || !(c in shapes)) {
        if (c === " ")
          problems.push(
            `${path}.char: the ${ordinal(k + 1)} symbol is a space; mark a digit or a sign`,
          );
        return;
      }
      if (typeof m.place !== "string" || !placesOf(c).includes(m.place)) {
        oneOf(m.place, placesOf(c), `${path}.place`, problems);
        return;
      }
      const place = m.place;
      const has = shapes[c]!.includes(place);
      if (mark === "ghost" && has)
        problems.push(
          `${path}.place: the ${c} has a match at its ${words(place)}; an empty place goes where there is none`,
        );
      if (mark !== undefined && mark !== "ghost" && !has)
        problems.push(
          `${path}.place: the ${c} has no match at its ${words(place)}; colour a match that is there`,
        );
      const key = `${k} ${place}`;
      if (seen.includes(key))
        problems.push(`${path}: marks the same place as marks[${seen.indexOf(key)}]`);
      seen.push(key);
    });
  }
  if (problems.length === 0) {
    const { width } = layText(scene as unknown as MatchsticksScene);
    if (width > widest)
      problems.push(
        `text: its ${chars.length} symbols make the picture ${Math.round(width)} px wide, more than ${widest}; use fewer`,
      );
  }
}

function checkSticks(scene: Obj, problems: Problems): void {
  if (scene.marks !== undefined)
    problems.push(
      'marks: only a text has marks; mark a stick of the grid as { "at": [...], "mark": ... }',
    );
  if (scene.wide !== undefined)
    problems.push("wide: only a text has a 1 to give its full cell; leave it out");
  const grid = scene.grid === undefined ? "square" : oneOf(scene.grid, grids, "grid", problems);
  const box = grid === "square" ? square : triangle;
  const seen = new Map<string, number>();
  let parity: number | undefined;
  list(scene.sticks, "sticks", problems, 1, 60).forEach((v, i) => {
    let path = `sticks[${i}]`;
    let at: unknown = v;
    if (isObj(v)) {
      only(v, ["at", "mark"], path, problems);
      if (v.mark !== undefined) checkMark(v.mark, `${path}.mark`, problems);
      at = v.at;
      path = `${path}.at`;
    }
    if (!Array.isArray(at) || at.length !== 4 || at.some((u) => typeof u !== "number")) {
      problems.push(`${path}: must be [across, down, across, down], the two ends of the match`);
      return;
    }
    const [x1, y1, x2, y2] = at as Stick;
    let fine = true;
    for (const [k, u, most, name] of [
      [0, x1, box.across, "across"],
      [1, y1, box.down, "down"],
      [2, x2, box.across, "across"],
      [3, y2, box.down, "down"],
    ] as const) {
      const steps = grid === "triangle" && name === "across" ? 2 : 1;
      if (!Number.isInteger(u * steps) || u < 0 || u > most) {
        problems.push(
          `${path}[${k}]: ${name} must be ${steps === 2 ? "a number in steps of 0.5" : "a whole number"} from 0 to ${most}`,
        );
        fine = false;
      }
    }
    if (!fine) return;
    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    if (grid === "square" ? dx + dy !== 1 : !((dy === 0 && dx === 1) || (dy === 1 && dx === 0.5))) {
      problems.push(
        grid === "square"
          ? `${path}: a match joins two neighbouring points, one step apart across or down`
          : `${path}: a match joins two neighbouring points: one step apart in a row, or half a step across and one row down`,
      );
      return;
    }
    if (grid === "triangle") {
      const p = (2 * x1 + y1) % 2;
      if (parity === undefined) parity = p;
      else if (p !== parity)
        problems.push(
          `${path}: its points are off the grid of the first stick; in a row the points stand a whole step apart, and each row is shifted half a step from the next`,
        );
    }
    const key = [`${x1},${y1}`, `${x2},${y2}`].sort(byCodeUnit).join(" ");
    const first = seen.get(key);
    if (first !== undefined) problems.push(`${path}: lies where sticks[${first}] lies`);
    else seen.set(key, i);
  });
}

/**
 * match draws one match from a to b. Its head is at the left end, or the upper one; a match
 * slanting down to the right has it at the lower end, so that at a point of the triangular
 * grid no two heads meet at 60 degrees, where they would touch.
 */
export function match(pen: Pen, a: P, b: P, inset: number, mark?: Mark): void {
  const [upper, lower] =
    a.y < b.y - 0.01 || (Math.abs(a.y - b.y) <= 0.01 && a.x <= b.x) ? [a, b] : [b, a];
  const slantsRight = lower.x > upper.x + 0.01 && lower.y > upper.y + 0.01;
  const [p, q] = slantsRight ? [lower, upper] : [upper, lower];
  const length = Math.hypot(q.x - p.x, q.y - p.y) - 2 * inset;
  const angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
  const cx = (p.x + q.x) / 2;
  const cy = (p.y + q.y) / 2;
  const transform = Math.abs(angle) < 0.01 ? undefined : `rotate(${n(angle)} ${n(cx)} ${n(cy)})`;
  if (mark === "ghost") {
    pen.el("rect", {
      x: cx - length / 2,
      y: cy - body / 2,
      width: length,
      height: body,
      rx: body / 2,
      fill: "none",
      stroke: colors.gray.dark,
      "stroke-width": 2,
      "stroke-dasharray": "5 3.5",
      transform,
      class: "ghost",
    });
    return;
  }
  pen.el("rect", {
    x: cx - length / 2,
    y: cy - body / 2,
    width: length,
    height: body,
    rx: body / 2,
    fill: mark ? colors[mark].fill : wood,
    stroke: ink,
    "stroke-width": outline,
    transform,
    class: "match",
  });
  pen.el("ellipse", {
    cx: cx - length / 2 + 5,
    cy,
    rx: 6.5,
    ry: 5,
    fill: mark === "red" ? colors.red.dark : colors.red.fill,
    stroke: ink,
    "stroke-width": outline,
    transform,
    class: "head",
  });
}

type Run = { from: [number, number]; to: [number, number]; k: number };

/** runs joins the sticks of one direction that follow on from each other along a line. */
function runs(sticks: Stick[], line: (s: Stick) => number, along: (s: Stick) => number): Run[] {
  const sorted = [...sticks].sort((s, t) => line(s) - line(t) || along(s) - along(t));
  const out: Run[] = [];
  for (const s of sorted) {
    const last = out.at(-1);
    if (last && last.to[0] === s[0] && last.to[1] === s[1]) {
      last.to = [s[2], s[3]];
      last.k += 1;
    } else out.push({ from: [s[0], s[1]], to: [s[2], s[3]], k: 1 });
  }
  return out;
}

function describeGrid(s: MatchsticksScene): string {
  const grid = s.grid ?? "square";
  const say = (p: [number, number]) => pointIn(p, "en");
  // Each stick from its upper end, or its left one, so that runs follow on.
  const ordered = (s.sticks ?? []).map((v) => {
    const { at, mark } = stickOf(v);
    const [x1, y1, x2, y2] = at;
    const forward = y1 < y2 || (y1 === y2 && x1 < x2);
    return { at: (forward ? [x1, y1, x2, y2] : [x2, y2, x1, y1]) as Stick, mark };
  });
  const plain = ordered.filter((t) => t.mark === undefined).map((t) => t.at);
  const out: string[] = [
    grid === "square"
      ? "Matches on a square grid of points, each match one step long between two neighbouring points. Places are (across, down), in steps from the top left point."
      : "Matches on a triangular grid of points: the points stand in rows, each row shifted half a step from the next, and each match joins two neighbouring points, in a row or slanting to the next row. Places are (across, row), across in steps from the left and rows from the top.",
  ];
  const groups: [string, (t: Stick) => boolean, (t: Stick) => number, (t: Stick) => number][] =
    grid === "square"
      ? [
          ["Lying across", (t) => t[1] === t[3], (t) => t[1], (t) => t[0]],
          ["Standing upright", (t) => t[0] === t[2], (t) => t[0], (t) => t[1]],
        ]
      : [
          ["Lying across", (t) => t[1] === t[3], (t) => t[1], (t) => t[0]],
          [
            "Slanting down to the right",
            (t) => t[2] > t[0] && t[3] > t[1],
            (t) => t[0] - t[1] / 2,
            (t) => t[1],
          ],
          [
            "Slanting down to the left",
            (t) => t[2] < t[0] && t[3] > t[1],
            (t) => t[0] + t[1] / 2,
            (t) => t[1],
          ],
        ];
  for (const [name, is, line, along] of groups) {
    const found = runs(plain.filter(is), line, along);
    if (found.length > 0)
      out.push(
        `${name}: ${found.map((r) => `${r.k === 1 ? "one match" : `${r.k} matches end to end`} from ${say(r.from)} to ${say(r.to)}`).join("; ")}.`,
      );
  }
  const coloured = ordered.filter((t) => t.mark !== undefined && t.mark !== "ghost");
  if (coloured.length > 0)
    out.push(
      `Coloured matches: ${coloured.map((t) => `${article(colors[t.mark as ColorName].word)} one from ${say([t.at[0], t.at[1]])} to ${say([t.at[2], t.at[3]])}`).join("; ")}.`,
    );
  const ghosts = ordered.filter((t) => t.mark === "ghost");
  if (ghosts.length > 0)
    out.push(
      `Empty places drawn dashed, with no match in them: ${ghosts.map((t) => `from ${say([t.at[0], t.at[1]])} to ${say([t.at[2], t.at[3]])}`).join("; ")}.`,
    );
  return out.join(" ");
}

function describeText(s: MatchsticksScene): string {
  const chars = [...(s.text ?? "")].map(symbolOf);
  const reading = chars
    .join("")
    .replace(/([+\-=])/g, " $1 ")
    .replace(/-/g, "−")
    .replace(/ +/g, " ")
    .trim();
  const name = (c: string) => (c === "-" ? "−" : c);
  const said = chars
    .filter((c) => c !== " ")
    .map((c) => {
      if (c === "+") return "+: one match across and one upright through it";
      if (c === "-") return "−: one match across";
      if (c === "=") return "=: two matches across, one above the other";
      return `${c}: ${shapes[c]!.map(words).join(", ")}`;
    });
  const out = [
    `Matches laid out as ${reading}, each digit made of matches as on a digital clock. The matches of each symbol, from the left — ${said.join("; ")}.`,
  ];
  const at = (m: { char: number; place: string }) =>
    `the ${words(m.place)} of the ${name(chars[m.char]!)}, the ${ordinal(m.char + 1)} symbol`;
  const marks = s.marks ?? [];
  const coloured = marks.filter((m) => m.mark !== "ghost");
  if (coloured.length > 0)
    out.push(
      `Coloured matches: ${coloured.map((m) => `${colors[m.mark as ColorName].word} at ${at(m)}`).join("; ")}.`,
    );
  const ghosts = marks.filter((m) => m.mark === "ghost");
  if (ghosts.length > 0)
    out.push(`Empty places drawn dashed, with no match in them: ${ghosts.map(at).join("; ")}.`);
  return out.join(" ");
}

// --- words in Russian -------------------------------------------------------

const matchRu = noun("f", "спичка", "спички", "спичек", "спички");

/** The places of a symbol in Russian, as a match there is called: «верхняя», «левая нижняя». */
const placesRu: Readonly<Record<string, string>> = {
  top: "верхняя",
  "upper-left": "левая верхняя",
  "upper-right": "правая верхняя",
  middle: "средняя",
  "lower-left": "левая нижняя",
  "lower-right": "правая нижняя",
  bottom: "нижняя",
  upright: "вертикальная",
  upper: "верхняя",
  lower: "нижняя",
};

/** genitive puts the feminine adjectives of a place in the genitive: «левой верхней». */
const genitive = (words: string) => words.replace(/яя/g, "ей").replace(/ая/g, "ой");

/** ordinalGen is a place in a text of 12 symbols at most in the genitive: «первого», «третьего». */
function ordinalGen(k: number): string {
  const word = ordinalRu(k);
  return word === "третий" ? "третьего" : `${word.slice(0, -2)}ого`;
}

function describeGridRu(s: MatchsticksScene): string {
  const grid = s.grid ?? "square";
  const say = (p: [number, number]) => pointIn(p, "ru");
  const ordered = (s.sticks ?? []).map((v) => {
    const { at, mark } = stickOf(v);
    const [x1, y1, x2, y2] = at;
    const forward = y1 < y2 || (y1 === y2 && x1 < x2);
    return { at: (forward ? [x1, y1, x2, y2] : [x2, y2, x1, y1]) as Stick, mark };
  });
  const plain = ordered.filter((t) => t.mark === undefined).map((t) => t.at);
  const out: string[] = [
    grid === "square"
      ? "Спички на квадратной сетке точек, каждая спичка длиной в один шаг между двумя соседними точками. Места — (вправо, вниз), в шагах от верхней левой точки."
      : "Спички на треугольной сетке точек: точки стоят рядами, каждый ряд сдвинут на полшага от следующего, и каждая спичка соединяет две соседние точки — в ряду или наискосок к следующему ряду. Места — (вправо, ряд): вправо в шагах слева, ряды сверху.",
  ];
  const groups: [string, (t: Stick) => boolean, (t: Stick) => number, (t: Stick) => number][] =
    grid === "square"
      ? [
          ["Лежат горизонтально", (t) => t[1] === t[3], (t) => t[1], (t) => t[0]],
          ["Стоят вертикально", (t) => t[0] === t[2], (t) => t[0], (t) => t[1]],
        ]
      : [
          ["Лежат горизонтально", (t) => t[1] === t[3], (t) => t[1], (t) => t[0]],
          [
            "Наискосок вниз вправо",
            (t) => t[2] > t[0] && t[3] > t[1],
            (t) => t[0] - t[1] / 2,
            (t) => t[1],
          ],
          [
            "Наискосок вниз влево",
            (t) => t[2] < t[0] && t[3] > t[1],
            (t) => t[0] + t[1] / 2,
            (t) => t[1],
          ],
        ];
  for (const [name, is, line, along] of groups) {
    const found = runs(plain.filter(is), line, along);
    if (found.length > 0)
      out.push(
        `${name}: ${found.map((r) => `${r.k === 1 ? "одна спичка" : `${counted(r.k, matchRu)} подряд`} от ${say(r.from)} до ${say(r.to)}`).join("; ")}.`,
      );
  }
  const coloured = ordered.filter((t) => t.mark !== undefined && t.mark !== "ghost");
  if (coloured.length > 0)
    out.push(
      `Цветные спички: ${coloured.map((t) => `${colorsRu[t.mark as ColorName].f} — от ${say([t.at[0], t.at[1]])} до ${say([t.at[2], t.at[3]])}`).join("; ")}.`,
    );
  const ghosts = ordered.filter((t) => t.mark === "ghost");
  if (ghosts.length > 0)
    out.push(
      `Пустые места, нарисованные пунктиром, без спичек: ${ghosts.map((t) => `от ${say([t.at[0], t.at[1]])} до ${say([t.at[2], t.at[3]])}`).join("; ")}.`,
    );
  return out.join(" ");
}

function describeTextRu(s: MatchsticksScene): string {
  const chars = [...(s.text ?? "")].map(symbolOf);
  const reading = chars
    .join("")
    .replace(/([+\-=])/g, " $1 ")
    .replace(/-/g, "−")
    .replace(/ +/g, " ")
    .trim();
  const name = (c: string) => (c === "-" ? "−" : c);
  const said = chars
    .filter((c) => c !== " ")
    .map((c) => {
      if (c === "+") return "+: одна спичка горизонтально и одна вертикально через неё";
      if (c === "-") return "−: одна спичка горизонтально";
      if (c === "=") return "=: две спички горизонтально, одна над другой";
      return `${c}: ${shapes[c]!.map((p) => placesRu[p]).join(", ")}`;
    });
  const out = [
    `Спички выложены в виде ${reading}, каждая цифра из спичек, как на электронных часах. Спички каждого знака слева направо — ${said.join("; ")}.`,
  ];
  const of = (m: { char: number }) => `${ordinalGen(m.char + 1)} знака (${name(chars[m.char]!)})`;
  const marks = s.marks ?? [];
  const coloured = marks.filter((m) => m.mark !== "ghost");
  if (coloured.length > 0)
    out.push(
      `Цветные спички: ${coloured.map((m) => `${colorsRu[m.mark as ColorName].f} — ${placesRu[m.place]} спичка ${of(m)}`).join("; ")}.`,
    );
  const ghosts = marks.filter((m) => m.mark === "ghost");
  if (ghosts.length > 0)
    out.push(
      `Пустые места, нарисованные пунктиром, без спичек: ${ghosts.map((m) => `место ${genitive(placesRu[m.place]!)} спички ${of(m)}`).join("; ")}.`,
    );
  return out.join(" ");
}

export const matchsticks: Kind = {
  kind: "matchsticks",
  members,
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, members, "scene", problems);
    const hasText = scene.text !== undefined;
    const hasSticks = scene.sticks !== undefined;
    if (hasText && hasSticks) problems.push("scene: give text or sticks, not both");
    else if (hasText) checkText(scene, problems);
    else if (hasSticks) checkSticks(scene, problems);
    else problems.push("scene: give text, for digits and signs, or sticks, for a grid");
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as MatchsticksScene;
    const laid = s.text !== undefined ? layText(s) : layGrid(s);
    let symbol: number | undefined;
    for (const t of laid.sticks) {
      if (t.symbol !== symbol) {
        if (symbol !== undefined) pen.add("</g>");
        if (t.symbol !== undefined) pen.add('<g class="symbol">');
        symbol = t.symbol;
      }
      match(pen, t.a, t.b, laid.inset, t.mark);
    }
    if (symbol !== undefined) pen.add("</g>");
    return { width: laid.width, height: laid.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as MatchsticksScene;
    if (tongue.lang === "ru") return s.text !== undefined ? describeTextRu(s) : describeGridRu(s);
    return s.text !== undefined ? describeText(s) : describeGrid(s);
  },
};
