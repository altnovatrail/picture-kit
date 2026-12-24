import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { isObject, objects } from "../objects.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { counted, noun, plural } from "../ru.ts";
import { colors, ground, ink, outline, soft } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, nounOf, sameThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";
import { smallText } from "./commands-parts.ts";

/**
 * Commands: a program, a strip of command tiles read from the left — arrows
 * that move one cell up, down, left or right whatever way the walker faces,
 * or blocks that step forward, jump, turn left or turn right from the way it
 * faces, a jump two cells forward, over the cell ahead and whatever stands on
 * it —, with a repeat drawn as a frame round the commands it repeats and an
 * if-block as a frame with a thing to check, a row for yes (✓) and a row for
 * no (✗). Beside or under the strip may stand a board: the walker (the robot
 * or an animal) on its start, a pointer on the side it faces, a target,
 * obstacles, other things, cells marked with letters, walls between cells and
 * a drawn path. A place is [row, column], counted from 1 at the top left.
 * {"ask": true} stands for a command, or a repeat's count, that the question
 * asks.
 */
export type At = [number, number];
export const facings = ["up", "right", "down", "left"] as const;
export type Facing = (typeof facings)[number];
/** arrows move one cell the way they point, whatever way the walker faces. */
export const arrows = ["up", "down", "left", "right"] as const;
/** blocks act from the way the walker faces. */
export const blocks = ["step", "jump", "turn-left", "turn-right"] as const;
export type Move = (typeof arrows)[number] | (typeof blocks)[number];
export type Ask = { ask: true };
export type Repeat = { repeat: number | Ask; do: Command[] };
export type Branch = { if: Thing; yes: Command[]; no?: Command[] };
export type Command = Move | Ask | Repeat | Branch;
export type Spot = { at: At; thing: Thing };
export type Board = {
  rows: number;
  cols: number;
  target?: Spot;
  obstacles?: { at: At; thing?: Thing }[];
  things?: Spot[];
  marks?: { at: At; label: string }[];
  walls?: [At, At][];
  path?: At[];
};
export type CommandsScene = {
  kind: "commands";
  walker?: string;
  start?: { at?: At; facing?: Facing };
  board?: Board;
  commands?: Command[];
};

const tile = 44;
const gap = 6;
const pad = 7;
const badge = 38;
const diamond = 50;
/** ifThing is the size of the thing an if checks for, in its diamond. */
const ifThing = 27;
const mark = 22;
const lineGap = 12;
/** countSize is the size of a repeat's count in its badge, a number or the "?" of an asked one. */
export const countSize = 17;
/** lead is the room the walker takes before a program that has no board. */
const lead = tile + 14;
/** wide is the widest the contents go: about 640 px less the margins. */
const wide = 616;
/** How wide a board and its strip go on a narrow sheet, and the tallest the board is drawn there. */
const narrowRoom = 376;
/** The widest a strip goes that is one of several small options: shrunk to its place, its tiles read. */
const smallRoom = 500;
const narrowTall = 264;
const mostCommands = 24;
const mostInRepeat = 6;
const mostInBranch = 4;
const rock = "nature.rock";

const unit: Record<Facing, P> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

function isAsk(value: unknown): value is Ask {
  return isObj(value) && value.ask === true;
}

function isArrow(c: Command): boolean {
  return typeof c === "string" && (arrows as readonly string[]).includes(c);
}

function isBlock(c: Command): boolean {
  return typeof c === "string" && (blocks as readonly string[]).includes(c);
}

/** each visits every command of a program, those inside repeats and ifs too. */
function each(cmds: readonly Command[], visit: (c: Command) => void): void {
  for (const c of cmds) {
    visit(c);
    if (typeof c === "string" || isAsk(c)) continue;
    if ("repeat" in c) each(c.do, visit);
    else {
      each(c.yes, visit);
      if (c.no) each(c.no, visit);
    }
  }
}

/** repeats tells whether a program holds a repeat, whose count is the smallest text of its strip. */
export function repeats(cmds: readonly Command[]): boolean {
  let found = false;
  each(cmds, (c) => {
    if (typeof c !== "string" && "repeat" in c) found = true;
  });
  return found;
}

type Box = { w: number; h: number };

/** measure is the size a command's tile, or a block's frame, takes in the strip. */
function measure(c: Command): Box {
  if (typeof c === "string" || isAsk(c)) return { w: tile, h: tile };
  if ("repeat" in c) {
    const row = measureRow(c.do);
    return { w: pad + badge + gap + row.w + pad, h: Math.max(row.h, badge) + 2 * pad };
  }
  const yes = measureRow(c.yes);
  const no = c.no ? measureRow(c.no) : undefined;
  const rows = no ? yes.h + gap + no.h : yes.h;
  return {
    w: pad + diamond + gap + mark + gap + Math.max(yes.w, no?.w ?? 0) + pad,
    h: Math.max(rows, diamond) + 2 * pad,
  };
}

function measureRow(cmds: readonly Command[]): Box {
  const boxes = cmds.map(measure);
  return {
    w: boxes.reduce((sum, b) => sum + b.w, 0) + gap * (boxes.length - 1),
    h: Math.max(...boxes.map((b) => b.h)),
  };
}

type Line = { items: { c: Command; box: Box }[]; w: number; h: number };

/** lay breaks a program into lines no wider than width, never inside a block. */
function lay(cmds: readonly Command[], width: number, first = 0): Line[] {
  const lines: Line[] = [];
  let line: Line = { items: [], w: first, h: tile };
  for (const c of cmds) {
    const box = measure(c);
    const w = line.items.length === 0 ? line.w + box.w : line.w + gap + box.w;
    if (line.items.length > 0 && w > width) {
      lines.push(line);
      line = { items: [{ c, box }], w: box.w, h: box.h };
      continue;
    }
    line.items.push({ c, box });
    line.w = w;
    line.h = Math.max(line.h, box.h);
  }
  lines.push(line);
  return lines;
}

/** layEven breaks a program into as few lines as width allows, made as even as they can be. */
function layEven(cmds: readonly Command[], width: number, first = 0): Line[] {
  const lines = lay(cmds, width, first);
  if (lines.length === 1) return lines;
  let low = Math.max(first + (cmds[0] ? measure(cmds[0]).w : 0), ...cmds.map((c) => measure(c).w));
  let high = width;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (lay(cmds, mid, first).length > lines.length) low = mid;
    else high = mid;
  }
  return lay(cmds, high, first);
}

function widthOf(lines: readonly Line[]): number {
  return Math.max(...lines.map((l) => l.w));
}

function heightOf(lines: readonly Line[]): number {
  return lines.reduce((sum, l) => sum + l.h, 0) + lineGap * (lines.length - 1);
}

function frame(pen: Pen, x: number, y: number, w: number, h: number, fill: string, r: number) {
  pen.el("rect", { x, y, width: w, height: h, rx: r, fill, stroke: ink, "stroke-width": outline });
}

function turned(points: readonly P[], dir: Facing, c: P): P[] {
  const quarter = { up: 0, right: 1, down: 2, left: 3 }[dir];
  return points.map((p) => {
    let { x, y } = p;
    for (let i = 0; i < quarter; i++) [x, y] = [-y, x];
    return { x: c.x + x, y: c.y + y };
  });
}

/** arrowGlyph is a fat arrow pointing one way, centred at c. */
function arrowGlyph(pen: Pen, dir: Facing, c: P, fill: string): void {
  const up: P[] = [
    { x: 0, y: -15 },
    { x: 12.5, y: -1.5 },
    { x: 4.8, y: -1.5 },
    { x: 4.8, y: 15 },
    { x: -4.8, y: 15 },
    { x: -4.8, y: -1.5 },
    { x: -12.5, y: -1.5 },
  ];
  pen.el("path", {
    d: poly(turned(up, dir, c)),
    fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
}

/** thick draws a line of a colour with an ink edge, as a felt pen would. */
function thick(pen: Pen, d: string, fill: string, width = 5.5): void {
  for (const [stroke, w] of [
    [ink, width + 4],
    [fill, width],
  ] as const)
    pen.el("path", {
      d,
      fill: "none",
      stroke,
      "stroke-width": w,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
}

function head(pen: Pen, tip: P, dir: P, fill: string, size = 9.5): void {
  const len = Math.hypot(dir.x, dir.y) || 1;
  const u = { x: dir.x / len, y: dir.y / len };
  const back = { x: tip.x - u.x * size * 1.15, y: tip.y - u.y * size * 1.15 };
  pen.el("path", {
    d: poly([
      tip,
      { x: back.x - u.y * size, y: back.y + u.x * size },
      { x: back.x + u.y * size, y: back.y - u.x * size },
    ]),
    fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
  });
}

/** turnGlyph is an arrow that goes up and bends to one side. */
function turnGlyph(pen: Pen, side: 1 | -1, c: P): void {
  const x = (v: number) => n(c.x + side * v);
  const fill = colors.orange.fill;
  thick(
    pen,
    `M${x(-7)} ${n(c.y + 14)}L${x(-7)} ${n(c.y + 1)}Q${x(-7)} ${n(c.y - 9)} ${x(3)} ${n(c.y - 9)}L${x(5)} ${n(c.y - 9)}`,
    fill,
  );
  head(pen, { x: c.x + side * 16, y: c.y - 9 }, { x: side, y: 0 }, fill);
}

/**
 * jumpGlyph is an arrow that hops from a cell over the next, and a bar on it, to the cell after:
 * three cells of a floor under it.
 */
function jumpGlyph(pen: Pen, c: P): void {
  const fill = colors.purple.fill;
  pen.el("path", {
    d: `M${n(c.x - 19)} ${n(c.y + 17)}H${n(c.x + 19)}M${n(c.x - 6.5)} ${n(c.y + 13)}V${n(c.y + 17)}M${n(c.x + 6.5)} ${n(c.y + 13)}V${n(c.y + 17)}`,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linecap": "round",
  });
  pen.el("rect", {
    x: c.x - 3.5,
    y: c.y + 5,
    width: 7,
    height: 12,
    rx: 2,
    fill: colors.gray.fill,
    stroke: ink,
    "stroke-width": 2,
  });
  thick(
    pen,
    `M${n(c.x - 13)} ${n(c.y + 12)}C${n(c.x - 13)} ${n(c.y - 17)} ${n(c.x + 13)} ${n(c.y - 17)} ${n(c.x + 13)} ${n(c.y + 1)}`,
    fill,
    5,
  );
  head(pen, { x: c.x + 13, y: c.y + 14 }, { x: 0, y: 1 }, fill, 7.5);
}

function drawTile(pen: Pen, c: Move | Ask, x: number, cy: number): void {
  const centre = { x: x + tile / 2, y: cy };
  const ask = isAsk(c);
  pen.el("rect", {
    x,
    y: cy - tile / 2,
    width: tile,
    height: tile,
    rx: 9,
    fill: ground,
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": ask ? "5 4" : undefined,
    class: "command",
  });
  if (ask) pen.text(centre.x, cy, "?", { size: 26 });
  else if (c === "step") arrowGlyph(pen, "up", centre, colors.green.fill);
  else if (c === "turn-left") turnGlyph(pen, -1, centre);
  else if (c === "turn-right") turnGlyph(pen, 1, centre);
  else if (c === "jump") jumpGlyph(pen, centre);
  else arrowGlyph(pen, c, centre, colors.blue.fill);
}

/** loopBadge is a round arrow with the count of a repeat inside it. */
function loopBadge(pen: Pen, c: P, times: number | Ask): void {
  const r = 15;
  const at = (deg: number): P => ({
    x: c.x + r * Math.cos((deg * Math.PI) / 180),
    y: c.y + r * Math.sin((deg * Math.PI) / 180),
  });
  const a = at(292);
  const b = at(218);
  thick(pen, `M${n(a.x)} ${n(a.y)}A${r} ${r} 0 1 1 ${n(b.x)} ${n(b.y)}`, colors.orange.fill, 3.5);
  const t = (218 * Math.PI) / 180;
  head(pen, at(234), { x: -Math.sin(t), y: Math.cos(t) }, colors.orange.fill, 6.5);
  if (isAsk(times)) {
    pen.el("circle", {
      cx: c.x,
      cy: c.y,
      r: 9.5,
      fill: ground,
      stroke: ink,
      "stroke-width": 1.8,
      "stroke-dasharray": "3 2.5",
    });
    pen.text(c.x, c.y + 1, "?", { size: countSize });
  } else pen.text(c.x, c.y + 1, String(times), { size: countSize });
}

function yesNo(pen: Pen, c: P, yes: boolean): void {
  if (yes)
    thick(
      pen,
      `M${n(c.x - 7)} ${n(c.y + 1)}L${n(c.x - 2)} ${n(c.y + 6)}L${n(c.x + 7)} ${n(c.y - 6)}`,
      colors.green.fill,
      3.5,
    );
  else
    thick(
      pen,
      `M${n(c.x - 6)} ${n(c.y - 6)}L${n(c.x + 6)} ${n(c.y + 6)}M${n(c.x + 6)} ${n(c.y - 6)}L${n(c.x - 6)} ${n(c.y + 6)}`,
      colors.red.fill,
      3.5,
    );
}

function drawRow(pen: Pen, cmds: readonly Command[], x: number, cy: number): void {
  for (const c of cmds) {
    const box = measure(c);
    drawCommand(pen, c, x, cy, box);
    x += box.w + gap;
  }
}

function drawCommand(pen: Pen, c: Command, x: number, cy: number, box: Box): void {
  if (typeof c === "string" || isAsk(c)) {
    drawTile(pen, c, x, cy);
    return;
  }
  const top = cy - box.h / 2;
  if ("repeat" in c) {
    pen.add('<g class="repeat">');
    frame(pen, x, top, box.w, box.h, colors.yellow.fill, 12);
    pen.add("</g>");
    loopBadge(pen, { x: x + pad + badge / 2, y: cy }, c.repeat);
    drawRow(pen, c.do, x + pad + badge + gap, cy);
    return;
  }
  pen.add('<g class="if">');
  frame(pen, x, top, box.w, box.h, soft, 12);
  pen.add("</g>");
  const dc = { x: x + pad + diamond / 2, y: cy };
  pen.el("path", {
    d: poly([
      { x: dc.x, y: dc.y - diamond / 2 },
      { x: dc.x + diamond / 2, y: dc.y },
      { x: dc.x, y: dc.y + diamond / 2 },
      { x: dc.x - diamond / 2, y: dc.y },
    ]),
    fill: ground,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  drawThing(pen, c.if, dc.x, dc.y, ifThing);
  const yes = measureRow(c.yes);
  const no = c.no ? measureRow(c.no) : undefined;
  const rows = no ? yes.h + gap + no.h : yes.h;
  const yesY = cy - rows / 2 + yes.h / 2;
  const markX = x + pad + diamond + gap + mark / 2;
  const rowX = x + pad + diamond + gap + mark + gap;
  yesNo(pen, { x: markX, y: yesY }, true);
  drawRow(pen, c.yes, rowX, yesY);
  if (c.no && no) {
    const noY = cy + rows / 2 - no.h / 2;
    yesNo(pen, { x: markX, y: noY }, false);
    drawRow(pen, c.no, rowX, noY);
  }
}

/** pointer is a small arrowhead on the side the walker faces. */
function pointer(pen: Pen, c: P, facing: Facing, reach: number, size: number): void {
  const u = unit[facing];
  const tip = { x: c.x + u.x * reach, y: c.y + u.y * reach };
  const back = { x: tip.x - u.x * size, y: tip.y - u.y * size };
  pen.el("path", {
    d: poly([
      tip,
      { x: back.x - u.y * size * 0.85, y: back.y + u.x * size * 0.85 },
      { x: back.x + u.y * size * 0.85, y: back.y - u.x * size * 0.85 },
    ]),
    fill: colors.orange.fill,
    stroke: ink,
    "stroke-width": 2,
    "stroke-linejoin": "round",
    class: "facing",
  });
}

/**
 * cellSize is the side of a board's cell. A tall board on a narrow sheet is drawn lower, so that a
 * picture of programs under it stays on the screen, but not where a card on it would be too small.
 */
function cellSize(board: Board, narrow: boolean): number {
  const cell = Math.min(56, Math.floor(400 / Math.max(board.rows, board.cols)));
  const low = Math.min(cell, Math.floor(narrowTall / board.rows));
  if (!narrow || low === cell) return cell;
  const things = [board.target, ...(board.things ?? []), ...(board.obstacles ?? [])];
  const small = things.some((t) => t?.thing && smallText(t.thing, low * thingShare, ""));
  return small ? cell : low;
}

/** thingShare is how much of a cell a thing on it takes. */
const thingShare = 0.7;

/** thingSize is the size a thing on a board is drawn at. */
function thingSize(board: Board, narrow: boolean): number {
  return cellSize(board, narrow) * thingShare;
}

function name(at: At): string {
  return `row ${at[0]}, column ${at[1]}`;
}

function key(at: At): string {
  return `${at[0]},${at[1]}`;
}

/** wallKey names the wall between two cells, whichever is named first. */
function wallKey(a: At, b: At): string {
  return [key(a), key(b)].sort((a, b) => a.localeCompare(b)).join(" ");
}

function walkerOf(s: CommandsScene): string {
  return s.walker ?? "toy.robot";
}

/** drawBoard draws the board with its top left at x, y. */
function drawBoard(pen: Pen, s: CommandsScene, board: Board, x: number, y: number): void {
  const { narrow } = pen.tongue;
  const c = cellSize(board, narrow);
  const w = board.cols * c;
  const h = board.rows * c;
  pen.el("rect", { x, y, width: w, height: h, fill: ground });
  for (let r = 1; r < board.rows; r++)
    pen.el("path", { d: `M${n(x)} ${n(y + r * c)}H${n(x + w)}`, stroke: ink, "stroke-width": 1.6 });
  for (let k = 1; k < board.cols; k++)
    pen.el("path", { d: `M${n(x + k * c)} ${n(y)}V${n(y + h)}`, stroke: ink, "stroke-width": 1.6 });
  pen.el("rect", {
    x,
    y,
    width: w,
    height: h,
    fill: "none",
    stroke: ink,
    "stroke-width": outline + 0.5,
  });
  for (const [a, b] of board.walls ?? []) {
    // A wall stands on the whole edge two cells share.
    const row = Math.max(a[0], b[0]);
    const col = Math.max(a[1], b[1]);
    const d =
      a[0] === b[0]
        ? `M${n(x + (col - 1) * c)} ${n(y + (row - 1) * c)}V${n(y + row * c)}`
        : `M${n(x + (col - 1) * c)} ${n(y + (row - 1) * c)}H${n(x + col * c)}`;
    pen.el("path", { d, stroke: ink, "stroke-width": 7, class: "wall" });
  }
  const centre = (at: At): P => ({ x: x + (at[1] - 0.5) * c, y: y + (at[0] - 0.5) * c });
  const start = s.start?.at;
  if (board.path && start) {
    const points = [start, ...board.path].map(centre);
    const end = points[points.length - 1]!;
    const prev = points[points.length - 2]!;
    const dir = { x: end.x - prev.x, y: end.y - prev.y };
    const len = Math.hypot(dir.x, dir.y);
    const last = key(board.path[board.path.length - 1]!);
    const filled = [board.target, ...(board.things ?? []), ...(board.marks ?? [])].some(
      (spot) => spot !== undefined && key(spot.at) === last,
    );
    const back = filled ? 0.32 * c : 0.12 * c;
    const tip = { x: end.x - (dir.x / len) * back, y: end.y - (dir.y / len) * back };
    const shaft = { x: tip.x - (dir.x / len) * 9, y: tip.y - (dir.y / len) * 9 };
    pen.add('<g class="path">');
    thick(pen, poly([...points.slice(0, -1), shaft], false), colors.red.fill, 4.5);
    head(pen, tip, dir, colors.red.fill, 8);
    pen.add("</g>");
  }
  const size = thingSize(board, narrow);
  const place = (at: At, thing: Thing, what: string) => {
    const p = centre(at);
    pen.add(`<g class="${what}">`);
    drawThing(pen, thing, p.x, p.y, size);
    pen.add("</g>");
  };
  for (const o of board.obstacles ?? []) place(o.at, o.thing ?? rock, "obstacle");
  for (const t of board.things ?? []) place(t.at, t.thing, "thing");
  if (board.target) place(board.target.at, board.target.thing, "target");
  for (const m of board.marks ?? []) {
    const p = centre(m.at);
    pen.add('<g class="mark">');
    pen.text(p.x, p.y, m.label, { size: Math.round(c * 0.44) });
    pen.add("</g>");
  }
  if (start) {
    const p = centre(start);
    const facing = s.start?.facing;
    const u = facing ? unit[facing] : { x: 0, y: 0 };
    const code = objects[walkerOf(s)]?.code ?? "";
    pen.emoji(code, p.x - u.x * c * 0.07, p.y - u.y * c * 0.07, c * (facing ? 0.62 : 0.7));
    if (facing) pointer(pen, p, facing, c * 0.47, c * 0.17);
  }
}

/** startTile shows the walker before a program that has no board. */
function startTile(pen: Pen, s: CommandsScene, x: number, cy: number): void {
  const code = objects[walkerOf(s)]?.code ?? "";
  const facing = s.start?.facing;
  const c = { x: x + tile / 2, y: cy };
  const u = facing ? unit[facing] : { x: 0, y: 0 };
  pen.emoji(code, c.x - u.x * 3, c.y - u.y * 3, 36);
  if (facing) pointer(pen, c, facing, 25, 8);
}

function leads(s: CommandsScene): boolean {
  return !s.board && (s.walker !== undefined || s.start?.facing !== undefined);
}

type Layout = {
  board?: { x: number; y: number };
  strip?: { x: number; y: number; lines: Line[]; lead: boolean };
  width: number;
  height: number;
};

/** layout places the board and the strip: side by side when that fits, else the strip below. */
function layout(s: CommandsScene, narrow: boolean, small = false): Layout {
  const cmds = s.commands ?? [];
  if (!s.board) {
    const lead_ = leads(s);
    const most = narrow ? (small ? smallRoom : narrowRoom) : wide;
    const lines = layEven(cmds, most, lead_ ? lead : 0);
    return {
      strip: { x: margin, y: margin, lines, lead: lead_ },
      width: widthOf(lines) + 2 * margin,
      height: heightOf(lines) + 2 * margin,
    };
  }
  const c = cellSize(s.board, narrow);
  const bw = s.board.cols * c;
  const bh = s.board.rows * c;
  if (cmds.length === 0)
    return { board: { x: margin, y: margin }, width: bw + 2 * margin, height: bh + 2 * margin };
  const most = narrow ? Math.max(narrowRoom, bw) : wide;
  const room = most - bw - 28;
  const beside = layEven(cmds, room);
  if (widthOf(beside) <= room && heightOf(beside) <= bh) {
    return {
      board: { x: margin, y: margin },
      strip: {
        x: margin + bw + 28,
        y: margin + (bh - heightOf(beside)) / 2,
        lines: beside,
        lead: false,
      },
      width: bw + 28 + widthOf(beside) + 2 * margin,
      height: bh + 2 * margin,
    };
  }
  const lines = layEven(cmds, most);
  const sw = widthOf(lines);
  const width = Math.max(bw, sw);
  return {
    board: { x: margin + (width - bw) / 2, y: margin },
    strip: { x: margin + (width - sw) / 2, y: margin + bh + 22, lines, lead: false },
    width: width + 2 * margin,
    height: bh + 22 + heightOf(lines) + 2 * margin,
  };
}

type Size = { rows: number; cols: number };

function checkAt(value: unknown, path: string, problems: Problems, board: Size): At | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [row, column], counted from 1 at the top left`);
    return undefined;
  }
  const before = problems.length;
  const r = int(value[0], `${path}[0]`, problems, 1, board.rows);
  const c = int(value[1], `${path}[1]`, problems, 1, board.cols);
  return problems.length > before ? undefined : [r, c];
}

function checkCommands(
  value: unknown,
  path: string,
  problems: Problems,
  depth: number,
  most: number,
): void {
  list(value, path, problems, 1, most).forEach((c, i) => {
    checkCommand(c, `${path}[${i}]`, problems, depth);
  });
}

function checkCommand(c: unknown, path: string, problems: Problems, depth: number): void {
  const moves = [...arrows, ...blocks] as readonly string[];
  if (typeof c === "string") {
    if (!moves.includes(c))
      problems.push(
        `${path}: "${c}" is not a command: ${moves.join(", ")}, {"ask": true}, a repeat or an if`,
      );
    return;
  }
  if (!isObj(c)) {
    problems.push(`${path}: must be a command, {"ask": true}, a repeat or an if`);
    return;
  }
  if ("repeat" in c || "if" in c) {
    if (depth >= 2) problems.push(`${path}: a block inside a block holds no block of its own`);
  }
  if ("repeat" in c) {
    only(c, ["repeat", "do"], path, problems);
    if (!isAsk(c.repeat)) int(c.repeat, `${path}.repeat`, problems, 2, 9);
    checkCommands(c.do, `${path}.do`, problems, depth + 1, mostInRepeat);
    return;
  }
  if ("if" in c) {
    only(c, ["if", "yes", "no"], path, problems);
    const before = problems.length;
    if (isObj(c.if) && c.if.empty === true)
      problems.push(`${path}.if: must be a thing to check, or {"ask": true}`);
    else checkThing(c.if, `${path}.if`, problems);
    const small =
      problems.length > before ? undefined : smallText(c.if as Thing, ifThing, `${path}.if`);
    if (small) problems.push(`${small}; check for a thing with no text on it`);
    checkCommands(c.yes, `${path}.yes`, problems, depth + 1, mostInBranch);
    if (c.no !== undefined) checkCommands(c.no, `${path}.no`, problems, depth + 1, mostInBranch);
    return;
  }
  if ("ask" in c) {
    only(c, ["ask"], path, problems);
    if (c.ask !== true) problems.push(`${path}.ask: must be true`);
    return;
  }
  problems.push(`${path}: must be a command, {"ask": true}, a repeat or an if`);
}

function checkBoard(b: Obj, start: unknown, problems: Problems): void {
  only(
    b,
    ["rows", "cols", "target", "obstacles", "things", "marks", "walls", "path"],
    "board",
    problems,
  );
  const before = problems.length;
  const board = {
    rows: int(b.rows, "board.rows", problems, 1, 8),
    cols: int(b.cols, "board.cols", problems, 1, 8),
  };
  if (problems.length > before) return;
  if (board.rows * board.cols < 2) problems.push("board: must hold at least 2 cells");
  const size = thingSize(board, false);
  const readable = (thing: unknown, path: string) => {
    const known = problems.length;
    checkThing(thing, path, problems);
    const small = problems.length > known ? undefined : smallText(thing as Thing, size, path);
    if (small) problems.push(`${small}; write it on a card of one or two characters instead`);
  };
  const at = isObj(start) ? start.at : undefined;
  const walker = at === undefined ? undefined : checkAt(at, "start.at", problems, board);
  if (at === undefined) problems.push("start.at: a board needs the walker's place, [row, column]");
  const taken = new Map<string, string>();
  if (walker) taken.set(key(walker), "the walker");
  const put = (place: At | undefined, path: string, what: string) => {
    if (!place) return;
    const there = taken.get(key(place));
    if (there)
      problems.push(`${path}: ${name(place)} holds ${there} already; a cell holds one thing`);
    else taken.set(key(place), what);
  };
  if (b.target !== undefined) {
    if (!isObj(b.target)) problems.push("board.target: must be an object with at and thing");
    else {
      only(b.target, ["at", "thing"], "board.target", problems);
      readable(b.target.thing, "board.target.thing");
      put(
        checkAt(b.target.at, "board.target.at", problems, board),
        "board.target.at",
        "the target",
      );
    }
  }
  for (const member of ["obstacles", "things", "marks"] as const) {
    if (b[member] === undefined) continue;
    list(b[member], `board.${member}`, problems, 1, member === "marks" ? 8 : 20).forEach((o, i) => {
      const path = `board.${member}[${i}]`;
      if (!isObj(o)) {
        problems.push(`${path}: must be an object with at`);
        return;
      }
      if (member === "marks") {
        only(o, ["at", "label"], path, problems);
        if (text(o.label, `${path}.label`, problems, 2) === "?")
          problems.push(`${path}.label: a mark is a letter or a number, not "?"`);
      } else {
        only(o, ["at", "thing"], path, problems);
        if (member === "things" || o.thing !== undefined) readable(o.thing, `${path}.thing`);
      }
      put(checkAt(o.at, `${path}.at`, problems, board), `${path}.at`, path);
    });
  }
  const walls = new Set<string>();
  if (b.walls !== undefined)
    list(b.walls, "board.walls", problems, 1, 24).forEach((w, i) => {
      const path = `board.walls[${i}]`;
      if (!Array.isArray(w) || w.length !== 2) {
        problems.push(
          `${path}: must be two cells beside each other, [[row, column], [row, column]]`,
        );
        return;
      }
      const a = checkAt(w[0], `${path}[0]`, problems, board);
      const c = checkAt(w[1], `${path}[1]`, problems, board);
      if (!a || !c) return;
      if (Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) !== 1)
        problems.push(
          `${path}: ${name(a)} and ${name(c)} are not beside each other; a wall stands between two cells that share a side`,
        );
      else if (walls.has(wallKey(a, c)))
        problems.push(`${path}: another wall stands between ${name(a)} and ${name(c)}`);
      walls.add(wallKey(a, c));
    });
  if (b.path === undefined) return;
  const obstacles = new Set(
    (Array.isArray(b.obstacles) ? b.obstacles : [])
      .filter((o): o is Obj => isObj(o) && Array.isArray(o.at))
      .map((o) => key(o.at as At)),
  );
  const seen = new Set(walker ? [key(walker)] : []);
  let prev = walker;
  list(b.path, "board.path", problems, 1, 30).forEach((place, i) => {
    const path = `board.path[${i}]`;
    const here = checkAt(place, path, problems, board);
    if (!here) {
      prev = undefined;
      return;
    }
    if (prev && Math.abs(prev[0] - here[0]) + Math.abs(prev[1] - here[1]) !== 1)
      problems.push(
        `${path}: ${name(here)} is not beside ${name(prev)}; a path goes from a cell to one beside it`,
      );
    if (obstacles.has(key(here)))
      problems.push(`${path}: ${name(here)} holds an obstacle; a path goes round obstacles`);
    if (prev && walls.has(wallKey(prev, here)))
      problems.push(
        `${path}: a wall stands between ${name(prev)} and ${name(here)}; a path goes round walls`,
      );
    if (seen.has(key(here)))
      problems.push(`${path}: the path came to ${name(here)} before; it visits a cell once`);
    seen.add(key(here));
    prev = here;
  });
}

function capital(words: string): string {
  return `${words[0]?.toUpperCase() ?? ""}${words.slice(1)}`;
}

function sayOne(c: Command): string {
  if (isAsk(c)) return "a question mark";
  if (typeof c === "string") {
    if (c === "step") return "step forward";
    if (c === "jump") return "jump two cells forward, over the cell ahead";
    if (c === "turn-left") return "turn left";
    if (c === "turn-right") return "turn right";
    return `arrow ${c}`;
  }
  if ("repeat" in c)
    return isAsk(c.repeat)
      ? `a repeat whose count is a question mark (${sayAll(c.do)})`
      : `repeat ${c.repeat} times (${sayAll(c.do)})`;
  const thing = isAsk(c.if) ? "a question mark" : article(wordOf(c.if));
  return `check for ${thing}: if yes (${sayAll(c.yes)}), if no (${c.no ? sayAll(c.no) : "nothing"})`;
}

function sayAll(cmds: readonly Command[]): string {
  return cmds.map(sayOne).join(", ");
}

/** groupsOf gathers the places of the same thing, in the order the scene lists them. */
function groupsOf(spots: readonly Spot[]): { thing: Thing; at: At[] }[] {
  const out: { thing: Thing; at: At[] }[] = [];
  for (const spot of spots) {
    const same = out.find((g) => sameThing(g.thing, spot.thing));
    if (same) same.at.push(spot.at);
    else out.push({ thing: spot.thing, at: [spot.at] });
  }
  return out;
}

function sayGroups(spots: readonly Spot[]): string {
  return groupsOf(spots)
    .map((g) => {
      const word = wordOf(g.thing, g.at.length);
      return g.at.length === 1
        ? `${article(word)} at ${name(g.at[0]!)}`
        : `${word} at ${g.at.map(name).join("; ")}`;
    })
    .join("; ");
}

// The words in Russian. A cell is named in the prepositional, "в ряду 2, столбце 3", so that a
// thing, the walker or a mark stands in it as Russian says it.

const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");
const colRu = noun("m", "столбец", "столбца", "столбцов", "столбцы");
const facingRu: Record<Facing, string> = {
  up: "вверх",
  right: "вправо",
  down: "вниз",
  left: "влево",
};

function inRu(at: At): string {
  return `в ряду ${at[0]}, столбце ${at[1]}`;
}

function nameRu(at: At): string {
  return `ряд ${at[0]}, столбец ${at[1]}`;
}

function sayOneRu(c: Command): string {
  if (isAsk(c)) return "знак вопроса";
  if (typeof c === "string") {
    if (c === "step") return "шаг вперёд";
    if (c === "jump") return "прыжок на две клетки вперёд через клетку впереди";
    if (c === "turn-left") return "поворот налево";
    if (c === "turn-right") return "поворот направо";
    return `стрелка ${facingRu[c]}`;
  }
  if ("repeat" in c)
    return isAsk(c.repeat)
      ? `повтор со знаком вопроса вместо числа раз (${sayAllRu(c.do)})`
      : `повторить ${c.repeat} ${plural(c.repeat, "раз", "раза", "раз")} (${sayAllRu(c.do)})`;
  const thing = isAsk(c.if) ? "знак вопроса" : nounOf(c.if).one;
  return `проверка, есть ли ${thing}: если да (${sayAllRu(c.yes)}), если нет (${c.no ? sayAllRu(c.no) : "ничего"})`;
}

function sayAllRu(cmds: readonly Command[]): string {
  return cmds.map(sayOneRu).join(", ");
}

/** sayGroupsRu says each thing where it stands: "камень в ряду 1, столбце 2; камни в ряду …; в ряду …". */
function sayGroupsRu(spots: readonly Spot[]): string {
  return groupsOf(spots)
    .map((g) =>
      g.at.length === 1
        ? `${nounOf(g.thing).one} ${inRu(g.at[0]!)}`
        : `${nounOf(g.thing).pl} ${g.at.map(inRu).join("; ")}`,
    )
    .join("; ");
}

function describeRu(s: CommandsScene): string {
  const out: string[] = [];
  const walker = nounOf(walkerOf(s));
  const facing = s.start?.facing;
  const b = s.board;
  if (b) {
    out.push(`Клетчатое поле: ${counted(b.rows, rowRu)} и ${counted(b.cols, colRu)}.`);
    if (s.start?.at)
      out.push(
        `${capital(walker.one)} стоит ${inRu(s.start.at)}${facing ? ` и смотрит ${facingRu[facing]}` : ""}.`,
      );
    if (b.target) out.push(`Цель — ${nounOf(b.target.thing).one} ${inRu(b.target.at)}.`);
    if (b.obstacles)
      out.push(
        `Препятствия: ${sayGroupsRu(b.obstacles.map((o) => ({ at: o.at, thing: o.thing ?? rock })))}.`,
      );
    if (b.things) out.push(`${capital(sayGroupsRu(b.things))}.`);
    if (b.marks)
      out.push(`Клетки с буквами: ${b.marks.map((m) => `${m.label} ${inRu(m.at)}`).join("; ")}.`);
    if (b.walls)
      out.push(
        `${b.walls.length === 1 ? "Стена стоит" : "Стены стоят"} между клетками ${b.walls
          .map(([a, c]) => `${nameRu(a)} и ${nameRu(c)}`)
          .join("; между клетками ")}.`,
      );
    if (b.path && s.start?.at) {
      const steps = b.path;
      out.push(
        `Красная линия со стрелкой идёт из клетки, где стоит ${walker.one},${
          steps.length > 1
            ? ` через клетки ${steps.slice(0, -1).map(nameRu).join("; затем ")} —`
            : ""
        } и кончается ${inRu(steps[steps.length - 1]!)}.`,
      );
    }
  } else if (leads(s))
    out.push(
      `${capital(walker.one)}${facing ? ` смотрит ${facingRu[facing]} и` : ""} выполняет программу.`,
    );
  if (s.commands) out.push(`Программа, слева направо: ${sayAllRu(s.commands)}.`);
  return out.join(" ");
}

export const commands: Kind = {
  kind: "commands",
  members: ["kind", "walker", "start", "board", "commands"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.walker !== undefined && !isObject(scene.walker))
      problems.push(
        'walker: must be an object of the list, such as "toy.robot", "animal.rabbit" or "animal.turtle"',
      );
    if (scene.board === undefined && scene.commands === undefined)
      problems.push("scene: needs commands, a board, or both");
    if (scene.start !== undefined) {
      if (!isObj(scene.start)) problems.push("start: must be an object with at, facing or both");
      else {
        only(scene.start, ["at", "facing"], "start", problems);
        if (scene.start.facing !== undefined)
          oneOf(scene.start.facing, facings, "start.facing", problems);
        if (scene.start.at !== undefined && scene.board === undefined)
          problems.push("start.at: only a board has places; add a board or leave at out");
      }
    }
    if (scene.board !== undefined) {
      if (!isObj(scene.board)) problems.push("board: must be an object with rows and cols");
      else checkBoard(scene.board, scene.start, problems);
    }
    if (scene.commands !== undefined)
      checkCommands(scene.commands, "commands", problems, 0, mostCommands);
    if (problems.length > 0) return;
    const s = scene as unknown as CommandsScene;
    const cmds = s.commands ?? [];
    let tiles = 0;
    let usesArrows = false;
    let usesBlocks = false;
    each(cmds, (c) => {
      if (typeof c === "string" || isAsk(c)) tiles++;
      if (isArrow(c)) usesArrows = true;
      if (isBlock(c)) usesBlocks = true;
    });
    if (tiles > mostCommands)
      problems.push(
        `commands: at most ${mostCommands} commands in all, those inside blocks counted; there are ${tiles}`,
      );
    if (usesArrows && usesBlocks)
      problems.push(
        "commands: use arrows (up, down, left, right) or blocks (step, jump, turn-left, turn-right), not both",
      );
    if (usesArrows && s.start?.facing !== undefined)
      problems.push(
        "start.facing: arrows move the same way whatever way the walker faces; leave facing out",
      );
    if (usesBlocks && s.board !== undefined && s.start?.facing === undefined)
      problems.push(
        "start.facing: steps and turns need the way the walker faces: up, right, down or left",
      );
    const first = leads(s) ? lead : 0;
    cmds.forEach((c, i) => {
      const w = measure(c).w + (i === 0 ? first : 0);
      if (w > wide)
        problems.push(
          `commands[${i}]: ${Math.round(w)} px wide, more than ${wide}; put fewer commands in this block`,
        );
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as CommandsScene;
    const l = layout(s, pen.tongue.narrow, pen.small);
    if (s.board && l.board) drawBoard(pen, s, s.board, l.board.x, l.board.y);
    const strip = l.strip;
    if (strip) {
      let y = strip.y;
      strip.lines.forEach((line, i) => {
        const cy = y + line.h / 2;
        let x = strip.x;
        if (i === 0 && strip.lead) {
          startTile(pen, s, x, cy);
          x += lead;
        }
        drawRow(
          pen,
          line.items.map((it) => it.c),
          x,
          cy,
        );
        y += line.h + lineGap;
      });
    }
    return { width: l.width, height: l.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as CommandsScene;
    if (tongue.lang === "ru") return describeRu(s);
    const out: string[] = [];
    const walker = wordOf(walkerOf(s));
    const facing = s.start?.facing;
    const b = s.board;
    if (b) {
      out.push(
        `A board of ${b.rows} row${b.rows === 1 ? "" : "s"} and ${b.cols} column${b.cols === 1 ? "" : "s"}.`,
      );
      if (s.start?.at)
        out.push(
          `The ${walker} stands at ${name(s.start.at)}${facing ? `, facing ${facing}` : ""}.`,
        );
      if (b.target) {
        const word = wordOf(b.target.thing);
        out.push(`The target, ${article(word)}, is at ${name(b.target.at)}.`);
      }
      if (b.obstacles)
        out.push(
          `Obstacles: ${sayGroups(b.obstacles.map((o) => ({ at: o.at, thing: o.thing ?? rock })))}.`,
        );
      if (b.things) out.push(`${capital(sayGroups(b.things))}.`);
      if (b.marks)
        out.push(
          `Cells marked with letters: ${b.marks.map((m) => `${m.label} at ${name(m.at)}`).join("; ")}.`,
        );
      if (b.walls)
        out.push(
          `Walls stand between ${b.walls.map(([a, c]) => `${name(a)} and ${name(c)}`).join("; between ")}.`,
        );
      if (b.path && s.start?.at) {
        const steps = b.path;
        out.push(
          `A red line with an arrow goes from the ${walker}${
            steps.length > 1 ? ` through ${steps.slice(0, -1).map(name).join(", then ")}` : ""
          } to ${name(steps[steps.length - 1]!)}.`,
        );
      }
    } else if (leads(s))
      out.push(`The ${walker}${facing ? `, facing ${facing},` : ""} runs the program.`);
    if (s.commands) out.push(`The program, read from the left: ${sayAll(s.commands)}.`);
    return out.join(" ");
  },
};
