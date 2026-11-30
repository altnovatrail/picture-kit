import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";
import { box } from "./cubes.ts";
import { pips } from "./die.ts";

/**
 * Net: one to four nets of a cube side by side, each six squares that fold
 * into a cube. rows draw the net, "#" a square and "." none, from the top row
 * down; faces fill its squares in reading order, left to right, row by row.
 * A face is blank, or coloured, and may carry pips, a short text, a thing (a
 * sticker), or the "?" the question asks about. The check proves the six
 * squares fold into a cube; with standard, the pips are a standard die's,
 * opposite faces adding up to 7.
 */
export type NetFace = {
  color?: ColorName;
  pips?: number;
  text?: string;
  thing?: Thing;
  ask?: true;
};
export type Net = { rows: string[]; faces: NetFace[]; standard?: boolean; label?: string };
export type NetScene = { kind: "net"; nets: Net[] };

const biggest = 64;
const smallest = 34;
const room = 640 - 2 * margin;
const gap = 32;
const marks = ["pips", "text", "thing", "ask"] as const;

/** cellsOf lists the squares of a net's rows, in reading order, as column and row. */
export function cellsOf(rows: readonly string[]): { col: number; row: number }[] {
  return rows.flatMap((line, row) =>
    [...line].flatMap((c, col) => (c === "#" ? [{ col, row }] : [])),
  );
}

type Side = "U" | "D" | "N" | "S" | "E" | "W";
type Cube = Record<Side, Side>;

/**
 * fold rolls a cube over the squares, from the first, and says which face of
 * the cube lies on each: the squares make a net of a cube exactly when the
 * six faces are all different. It gives undefined when the squares do not
 * hold together edge to edge.
 */
export function fold(cells: readonly { col: number; row: number }[]): Side[] | undefined {
  const at = new Map(cells.map((c, i) => [`${c.col},${c.row}`, i]));
  const got: (Side | undefined)[] = cells.map(() => undefined);
  const start: Cube = { U: "U", D: "D", N: "N", S: "S", E: "E", W: "W" };
  const queue: { i: number; cube: Cube }[] = [{ i: 0, cube: start }];
  got[0] = "D";
  const roll = (c: Cube, dir: "E" | "W" | "N" | "S"): Cube => {
    if (dir === "E") return { ...c, D: c.E, E: c.U, U: c.W, W: c.D };
    if (dir === "W") return { ...c, D: c.W, W: c.U, U: c.E, E: c.D };
    if (dir === "S") return { ...c, D: c.S, S: c.U, U: c.N, N: c.D };
    return { ...c, D: c.N, N: c.U, U: c.S, S: c.D };
  };
  const steps = [
    ["E", 1, 0],
    ["W", -1, 0],
    ["S", 0, 1],
    ["N", 0, -1],
  ] as const;
  while (queue.length > 0) {
    const { i, cube } = queue.shift()!;
    const c = cells[i]!;
    for (const [dir, dc, dr] of steps) {
      const j = at.get(`${c.col + dc},${c.row + dr}`);
      if (j === undefined || got[j] !== undefined) continue;
      const next = roll(cube, dir);
      got[j] = next.D;
      queue.push({ i: j, cube: next });
    }
  }
  return got.every((g) => g !== undefined) ? (got as Side[]) : undefined;
}

const opposite: Record<Side, Side> = { U: "D", D: "U", N: "S", S: "N", E: "W", W: "E" };

function checkFace(f: unknown, path: string, problems: Problems): void {
  if (!isObj(f)) {
    problems.push(`${path}: must be a face: {} for a blank one, or color, pips, text, thing, ask`);
    return;
  }
  only(f, ["color", ...marks], path, problems);
  if (f.color !== undefined && !isColor(f.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  const carried = marks.filter((m) => f[m] !== undefined);
  if (carried.length > 1)
    problems.push(
      `${path}: carries at most one of pips, text, thing, ask, not ${carried.join(" and ")}`,
    );
  if (f.pips !== undefined) int(f.pips, `${path}.pips`, problems, 1, 6);
  if (f.text !== undefined) text(f.text, `${path}.text`, problems, 3);
  if (f.thing !== undefined) checkThing(f.thing, `${path}.thing`, problems);
  if (f.ask !== undefined && f.ask !== true) problems.push(`${path}.ask: must be true`);
}

function checkNet(net: Obj, path: string, problems: Problems): void {
  only(net, ["rows", "faces", "standard", "label"], path, problems);
  if (net.label !== undefined) text(net.label, `${path}.label`, problems, 10);
  if (net.standard !== undefined && typeof net.standard !== "boolean")
    problems.push(`${path}.standard: must be true or false`);
  const before = problems.length;
  const rows = list(net.rows, `${path}.rows`, problems, 1, 6);
  rows.forEach((line, r) => {
    if (typeof line !== "string" || !/^[#.]{1,6}$/.test(line))
      problems.push(`${path}.rows[${r}]: must be 1 to 6 of "#" (a square) and "." (none)`);
  });
  list(net.faces, `${path}.faces`, problems, 6, 6).forEach((f, j) => {
    checkFace(f, `${path}.faces[${j}]`, problems);
  });
  if (problems.length > before) return;
  const cells = cellsOf(rows as string[]);
  if (cells.length !== 6) {
    problems.push(`${path}.rows: must hold exactly 6 squares "#", not ${cells.length}`);
    return;
  }
  const sides = fold(cells);
  if (!sides) {
    problems.push(`${path}.rows: the squares must hold together edge to edge`);
    return;
  }
  if (new Set(sides).size < 6) {
    problems.push(
      `${path}.rows: these 6 squares do not fold into a cube; use one of the 11 nets of a cube`,
    );
    return;
  }
  if (net.standard !== true) return;
  const faces = net.faces as NetFace[];
  faces.forEach((f, j) => {
    if (f.pips === undefined && f.ask === undefined)
      problems.push(`${path}.faces[${j}]: with standard, every face has pips or ask`);
    faces.forEach((g, k) => {
      if (k >= j || f.pips === undefined || g.pips === undefined) return;
      if (f.pips === g.pips)
        problems.push(`${path}.faces[${j}].pips: ${f.pips} is on faces[${k}] too`);
      else if (sides[k] === opposite[sides[j]!] && f.pips + g.pips !== 7)
        problems.push(
          `${path}.faces[${j}].pips: it folds opposite faces[${k}], and ${g.pips} + ${f.pips} is not 7`,
        );
    });
  });
}

function spanOf(net: Net): { cols: number; rows: number } {
  const cells = cellsOf(net.rows);
  return {
    cols: Math.max(...cells.map((c) => c.col)) - Math.min(...cells.map((c) => c.col)) + 1,
    rows: Math.max(...cells.map((c) => c.row)) - Math.min(...cells.map((c) => c.row)) + 1,
  };
}

function sizeOf(nets: readonly Net[]): number {
  const cols = nets.reduce((sum, net) => sum + spanOf(net).cols, 0);
  return Math.min(biggest, (room - gap * (nets.length - 1)) / cols);
}

function drawFace(pen: Pen, f: NetFace, x: number, y: number, s: number): void {
  const color = f.color ?? "white";
  pen.el("rect", {
    x,
    y,
    width: s,
    height: s,
    fill: colors[color].fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  const [cx, cy] = [x + s / 2, y + s / 2];
  if (f.pips !== undefined) {
    const k = s / box;
    for (const [px, py] of pips[f.pips]!)
      pen.el("circle", {
        cx: x + px * k,
        cy: y + py * k,
        r: 6.8 * k,
        fill: textOn(color) === ink ? ink : "#ffffff",
      });
  } else if (f.text !== undefined)
    pen.text(cx, cy, f.text, {
      size: Math.min(s * 0.5, (s * 0.8) / Math.max(1, textWidth(f.text, 1))),
      fill: textOn(color),
    });
  else if (f.thing !== undefined) drawThing(pen, f.thing, cx, cy, s * 0.72);
  else if (f.ask) drawThing(pen, { ask: true }, cx, cy, s * 0.8);
}

function sayFace(f: NetFace): string {
  const color = f.color ? colors[f.color].word : "white";
  if (f.pips !== undefined) return `${color} with ${f.pips} pip${f.pips === 1 ? "" : "s"}`;
  if (f.text !== undefined) return `${color} with "${f.text}"`;
  if (f.thing !== undefined) return `${color} with ${article(wordOf(f.thing))}`;
  if (f.ask) return `${color} with a question mark`;
  return `${color}, blank`;
}

function sayNet(net: Net): string {
  const cells = cellsOf(net.rows);
  const top = Math.min(...cells.map((c) => c.row));
  const left = Math.min(...cells.map((c) => c.col));
  const rows = [...new Set(cells.map((c) => c.row))].map((r) => {
    const cols = cells.filter((c) => c.row === r).map((c) => c.col - left + 1);
    return `row ${r - top + 1}: column${cols.length === 1 ? "" : "s"} ${cols.join(", ")}`;
  });
  const faces = net.faces.map((f, i) => `${i + 1}) ${sayFace(f)}`);
  return `6 squares in ${rows.length} rows (${rows.join("; ")}). The squares in reading order, left to right and row by row: ${faces.join("; ")}.${net.standard ? " The pips are those of a standard die: opposite faces add up to 7." : ""}`;
}

export const net: Kind = {
  kind: "net",
  members: ["kind", "nets"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    list(scene.nets, "nets", problems, 1, 4).forEach((one, i) => {
      if (!isObj(one)) problems.push(`nets[${i}]: must be a net`);
      else checkNet(one, `nets[${i}]`, problems);
    });
    if (problems.length > 0) return;
    if (sizeOf((scene as unknown as NetScene).nets) < smallest)
      problems.push(
        `nets: too wide to draw side by side with squares of at least ${smallest} pixels; use fewer nets, or nets of fewer columns`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const nets = (scene as unknown as NetScene).nets;
    const s = sizeOf(nets);
    const high = Math.max(...nets.map((one) => spanOf(one).rows)) * s;
    const labelled = nets.some((one) => one.label);
    let x = margin;
    for (const one of nets) {
      const span = spanOf(one);
      const cells = cellsOf(one.rows);
      const top = Math.min(...cells.map((c) => c.row));
      const left = Math.min(...cells.map((c) => c.col));
      const w = span.cols * s;
      const bw = Math.max(w, one.label ? textWidth(one.label, 18) : 0);
      const ox = x + (bw - w) / 2;
      const oy = margin + (high - span.rows * s) / 2;
      cells.forEach((c, i) => {
        drawFace(pen, one.faces[i]!, ox + (c.col - left) * s, oy + (c.row - top) * s, s);
      });
      if (one.label) pen.text(x + bw / 2, margin + high + 24, one.label, { size: 18 });
      x += bw + gap;
    }
    return { width: x - gap + margin, height: margin + high + (labelled ? 40 : 0) + margin };
  },
  describe(scene: Obj) {
    const nets = (scene as unknown as NetScene).nets;
    if (nets.length === 1) return `A net of a cube: ${sayNet(nets[0]!)}`;
    return `${nets.length} nets of a cube, side by side. ${nets
      .map((one, i) => `Net ${one.label ?? i + 1}: ${sayNet(one)}`)
      .join(" ")}`;
  },
};
