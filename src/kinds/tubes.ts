import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import type { Pen } from "../pen.ts";
import { textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, faint, ink, isColor, outline, textOn } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, drawThing, sameThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";

/**
 * Tubes: stacks seen from the side, each filled from the bottom and taken
 * from the top. Glass tubes of balls or things, each with room for so many,
 * its capacity, drawn as so many places; the pegs of a tower, each with
 * discs of graded sizes, a larger disc never on a smaller one; or piles of
 * books or boxes on a shelf. Under them may stand a strip of numbered cards,
 * each an operation done in turn: put a thing on a stack, take the top thing
 * off a stack — and who takes it —, move the top thing of one stack onto
 * another, or undo the last card that is not undone yet. Beside them may
 * stand the goal: the same stacks as they should end. Every thing of a stack
 * is drawn in a place of its own, whole, from the bottom up; the cards are
 * drawn, not done, so the picture shows the stacks before the first card.
 */
export const styles = ["tubes", "pegs", "piles"] as const;
export type Style = (typeof styles)[number];
/** A disc of a peg: its size, 1 the smallest, and its colour. */
export type Disc = { disc: number; color?: ColorName };
export type Item = Thing | Disc;
export type Stack = { label?: string; items: Item[]; capacity?: number };
export type Op =
  | { do: "put"; item: Thing; on?: string }
  | { do: "take"; from?: string; who?: string }
  | { do: "move"; from: string; to: string }
  | { do: "undo" };
export type TubesScene = {
  kind: "tubes";
  style?: Style;
  slab?: "book" | "box";
  stacks: Stack[];
  ops?: Op[];
  goal?: { label?: string; items: Item[] }[];
};

const doings = ["put", "take", "move", "undo"] as const;
const slabs = ["book", "box"] as const;
/** The most things a stack holds, the most discs, and the most cards in the strip. */
const mostItems = 8;
const mostDisc = 8;
const mostOps = 14;
const perRow = 7;

// The sizes of the parts, at the picture's own scale.
const slot = 44;
const tubeW = 52;
const thingSize = 38;
const discH = 22;
const discW = (size: number) => 30 + size * 16;
const card = 72;
const cardGap = 8;
const widest = 616;

const discColors: readonly ColorName[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "brown",
];

export function isDisc(item: Item): item is Disc {
  return typeof item === "object" && "disc" in item;
}

/** styleOf is a scene's style; tubes when it names none. */
export function styleOf(scene: TubesScene): Style {
  return scene.style ?? "tubes";
}

function discColor(d: Disc): ColorName {
  return d.color ?? discColors[(d.disc - 1) % discColors.length]!;
}

/** sameItem tells whether two items are alike: the same thing, or a disc of the same size. */
export function sameItem(a: Item, b: Item): boolean {
  if (isDisc(a) || isDisc(b)) return isDisc(a) && isDisc(b) && a.disc === b.disc;
  return sameThing(a, b);
}

// --- the cards, done in turn ------------------------------------------------------------------

/** A position: the items of each stack, from the bottom up, in the order of the stacks. */
export type Position = Item[][];
/** A take: who took which item off which stack, by the number of its card. */
export type Take = { card: number; who?: string; item: Item; from: number };
/** What the cards leave: the stacks and the takes that still stand after every undo. */
export type Outcome = { stacks: Position; takes: Take[] };

/** indexOf is the place in the list of the stack a card names; the only stack when it names none. */
export function indexOf(scene: TubesScene, label: string | undefined): number {
  if (label === undefined) return 0;
  return scene.stacks.findIndex((s) => s.label === label);
}

/**
 * canMove tells whether the top item of one stack may go onto another: the
 * other has room, and on pegs the item is smaller than the top disc there.
 * With same, the item goes only onto an item like it or into an empty stack.
 */
export function canMove(
  scene: TubesScene,
  stacks: Position,
  from: number,
  to: number,
  same = false,
): boolean {
  const pile = stacks[from]!;
  const there = stacks[to]!;
  if (from === to || pile.length === 0) return false;
  const item = pile[pile.length - 1]!;
  const top = there[there.length - 1];
  const room = scene.stacks[to]!.capacity;
  if (room !== undefined && there.length >= room) return false;
  if (top !== undefined && isDisc(item) && isDisc(top) && item.disc > top.disc) return false;
  if (same && top !== undefined && !sameItem(item, top)) return false;
  return true;
}

/**
 * play does the cards in turn from the stacks as drawn, and gives what they
 * leave, or the first card that cannot be done and why: a put onto a full
 * tube, a take or a move from an empty stack, a disc onto a smaller one, an
 * undo with nothing left to undo. An undo takes back the last card that is
 * not undone yet, its take too, so that undo after undo goes further back.
 */
export function play(scene: TubesScene): Outcome | { card: number; why: string } {
  let now: Outcome = { stacks: scene.stacks.map((s) => [...s.items]), takes: [] };
  const before: Outcome[] = [];
  for (const [i, op] of (scene.ops ?? []).entries()) {
    const k = i + 1;
    if (op.do === "undo") {
      const back = before.pop();
      if (!back) return { card: k, why: "there is no card left to undo" };
      now = back;
      continue;
    }
    const next: Outcome = { stacks: now.stacks.map((s) => [...s]), takes: [...now.takes] };
    if (op.do === "put") {
      const at = indexOf(scene, op.on);
      const room = scene.stacks[at]!.capacity;
      if (room !== undefined && next.stacks[at]!.length >= room)
        return { card: k, why: `${nameOf(scene, at)} is full` };
      next.stacks[at]!.push(op.item);
    } else if (op.do === "take") {
      const at = indexOf(scene, op.from);
      const item = next.stacks[at]!.pop();
      if (item === undefined) return { card: k, why: `${nameOf(scene, at)} is empty` };
      next.takes.push({
        card: k,
        item,
        from: at,
        ...(op.who === undefined ? {} : { who: op.who }),
      });
    } else {
      const from = indexOf(scene, op.from);
      const to = indexOf(scene, op.to);
      if (next.stacks[from]!.length === 0)
        return { card: k, why: `${nameOf(scene, from)} is empty` };
      if (!canMove(scene, next.stacks, from, to))
        return {
          card: k,
          why:
            styleOf(scene) === "pegs"
              ? `the top disc of ${nameOf(scene, from)} is larger than the top disc of ${nameOf(scene, to)}`
              : `${nameOf(scene, to)} is full`,
        };
      next.stacks[to]!.push(next.stacks[from]!.pop()!);
    }
    before.push(now);
    now = next;
  }
  return now;
}

// --- the words --------------------------------------------------------------------------------

const stackWord: Record<Style, string> = { tubes: "tube", pegs: "peg", piles: "pile" };

/** nameOf names a stack: "tube A", or "the tube" when it is the only one and has no label. */
export function nameOf(scene: TubesScene, at: number): string {
  const word = stackWord[styleOf(scene)];
  const label = scene.stacks[at]?.label;
  return label === undefined ? `the ${word}` : `${word} ${label}`;
}

/** itemWord names an item: "a red ball", "a red book M", "the disc of size 3". */
export function itemWord(scene: TubesScene, item: Item): string {
  if (isDisc(item)) return `the disc of size ${item.disc}`;
  if (styleOf(scene) === "piles" && typeof item === "object" && "card" in item)
    return article(
      `${colors[item.color ?? "white"].word} ${scene.slab ?? "book"} with "${item.card}" on it`,
    );
  if (typeof item === "object" && "ask" in item) return "a question mark";
  return article(wordOf(item));
}

function sayItems(scene: TubesScene, items: readonly Item[]): string {
  if (items.length === 0) return "nothing";
  if (items.every((i) => isDisc(i))) {
    const sizes = items.map((d) => {
      const own = d.color === undefined ? "" : ` (${colors[d.color].word})`;
      return `${d.disc}${own}`;
    });
    return `${items.length === 1 ? "the disc" : `${items.length} discs`} of size${items.length === 1 ? "" : "s"} ${listOf(sizes)}`;
  }
  return listOf(items.map((item) => itemWord(scene, item)));
}

function sayStack(
  scene: TubesScene,
  items: readonly Item[],
  at: number,
  room: boolean,
  start = true,
): string {
  const name = start ? capital(nameOf(scene, at)) : nameOf(scene, at);
  const cap = scene.stacks[at]!.capacity;
  const roomWords = room && cap !== undefined ? `, with room for ${cap},` : "";
  if (items.length === 0) return `${name}${roomWords} is empty.`;
  const order = items.length === 1 ? "" : ", from the bottom up,";
  return `${name}${roomWords} holds${order} ${sayItems(scene, items)}.`;
}

const plural: Record<string, string> = { book: "books", box: "boxes" };

/** everything lists every item of a scene: of its stacks, its cards and its goal. */
function everything(scene: TubesScene): Item[] {
  return [
    ...scene.stacks.flatMap((s) => s.items),
    ...(scene.ops ?? []).flatMap((op) => (op.do === "put" ? [op.item] : [])),
    ...(scene.goal ?? []).flatMap((g) => g.items),
  ];
}

const isSlab = (item: Item) => typeof item === "object" && "card" in item;

/** topWord names what a card takes or moves: a disc, a ball, a book or box, or a thing. */
function topWord(scene: TubesScene): string {
  const style = styleOf(scene);
  if (style === "pegs") return "disc";
  const all = everything(scene);
  if (all.every((i) => typeof i === "object" && "ball" in i)) return "ball";
  if (style === "piles" && all.every((i) => isSlab(i))) return scene.slab ?? "book";
  return "thing";
}

function sayOp(scene: TubesScene, op: Op, k: number): string {
  const on = (label: string | undefined) => nameOf(scene, indexOf(scene, label));
  const tube = styleOf(scene) === "tubes";
  if (op.do === "put")
    return `card ${k}: put ${itemWord(scene, op.item)} ${tube ? "into" : "on"} ${on(op.on)}`;
  if (op.do === "take") {
    const who = op.who === undefined ? "take" : `${op.who} takes`;
    return `card ${k}: ${who} the top ${topWord(scene)} ${tube ? "out of" : "off"} ${on(op.from)}`;
  }
  if (op.do === "move")
    return `card ${k}: move the top ${topWord(scene)} of ${on(op.from)} ${tube ? "into" : "onto"} ${on(op.to)}`;
  return `card ${k}: undo the last card not undone yet`;
}

// --- the check --------------------------------------------------------------------------------

function checkItem(
  value: unknown,
  style: Style,
  path: string,
  problems: Problems,
  sizes: Map<number, string>,
): void {
  if (style === "pegs") {
    if (!isObj(value) || !("disc" in value)) {
      problems.push(`${path}: a peg holds discs, as {"disc": 3}`);
      return;
    }
    only(value, ["disc", "color"], path, problems, "a disc");
    const before = problems.length;
    const size = int(value.disc, `${path}.disc`, problems, 1, mostDisc);
    if (value.color !== undefined && !isColor(value.color))
      problems.push(`${path}.color: must be a colour: ${Object.keys(colors).join(", ")}`);
    if (problems.length > before) return;
    const other = sizes.get(size);
    if (other !== undefined)
      problems.push(
        `${path}.disc: ${other} is of size ${size} too; every disc has a size of its own`,
      );
    else sizes.set(size, path);
    return;
  }
  if (isObj(value) && "disc" in value) {
    problems.push(`${path}: a disc stands only on a peg, in style pegs`);
    return;
  }
  checkThing(value, path, problems);
  if (isObj(value) && value.empty === true)
    problems.push(`${path}: a stack has no empty places between its things; leave it out`);
}

/** graded records a peg whose discs are not each smaller than the one under it. */
function graded(items: readonly unknown[], path: string, problems: Problems): void {
  for (let j = 1; j < items.length; j++) {
    const below = (items[j - 1] as Disc).disc;
    const above = (items[j] as Disc).disc;
    if (above > below)
      problems.push(`${path}[${j}]: a disc of size ${above} cannot lie on a smaller one, ${below}`);
  }
}

function checkStacks(scene: Obj, style: Style, problems: Problems): void {
  const least = style === "pegs" ? 2 : 1;
  const most = style === "pegs" ? 4 : 6;
  const stacks = list(scene.stacks, "stacks", problems, least, most);
  const labels = new Set<string>();
  const sizes = new Map<number, string>();
  stacks.forEach((s, i) => {
    const path = `stacks[${i}]`;
    if (!isObj(s)) {
      problems.push(`${path}: must be a stack with items`);
      return;
    }
    only(s, ["label", "items", "capacity"], path, problems, "a stack");
    if (s.label !== undefined) {
      const label = text(s.label, `${path}.label`, problems, 3);
      if (labels.has(label)) problems.push(`${path}.label: "${label}" names another stack too`);
      labels.add(label);
    } else if (stacks.length > 1)
      problems.push(`${path}.label: each of two stacks or more has a label, as "A"`);
    const before = problems.length;
    const items = list(s.items, `${path}.items`, problems, 0, mostItems);
    items.forEach((item, j) => {
      checkItem(item, style, `${path}.items[${j}]`, problems, sizes);
    });
    if (style === "tubes") {
      const room = int(s.capacity, `${path}.capacity`, problems, 1, mostItems);
      if (problems.length === before && items.length > room)
        problems.push(
          `${path}.items: ${items.length} things do not fit in a tube with room for ${room}`,
        );
    } else if (s.capacity !== undefined)
      problems.push(
        `${path}.capacity: only a tube has room for so many; a ${stackWord[style]} has none`,
      );
    if (style === "pegs" && problems.length === before) graded(items, `${path}.items`, problems);
  });
  if (style === "pegs" && problems.length === 0 && sizes.size === 0)
    problems.push("stacks: the pegs hold no disc");
}

function checkOps(scene: Obj, style: Style, problems: Problems): void {
  if (scene.ops === undefined) return;
  const stacks = scene.stacks as Obj[];
  const labels = stacks.map((s) => s.label as string | undefined);
  const ref = (value: unknown, path: string, need: boolean) => {
    if (value === undefined) {
      if (need || stacks.length > 1)
        problems.push(`${path}: must name a stack by its label: ${labels.join(", ")}`);
      return;
    }
    if (typeof value !== "string" || !labels.includes(value))
      problems.push(`${path}: must name a stack by its label: ${labels.join(", ")}`);
  };
  list(scene.ops, "ops", problems, 1, mostOps).forEach((op, i) => {
    const path = `ops[${i}]`;
    if (!isObj(op)) {
      problems.push(`${path}: must be a card, as {"do": "take", "from": "A"}`);
      return;
    }
    const before = problems.length;
    const does = oneOf(op.do, doings, `${path}.do`, problems);
    if (problems.length > before) return;
    if (style === "pegs" && (does === "put" || does === "take"))
      problems.push(`${path}.do: a disc only moves from peg to peg; pegs take move and undo`);
    if (does === "put") {
      only(op, ["do", "item", "on"], path, problems, "a card put");
      checkItem(op.item, style === "pegs" ? "tubes" : style, `${path}.item`, problems, new Map());
      if (isObj(op.item) && op.item.ask === true)
        problems.push(`${path}.item: a card puts a thing, not a question mark`);
      ref(op.on, `${path}.on`, false);
    } else if (does === "take") {
      only(op, ["do", "from", "who"], path, problems, "a card take");
      ref(op.from, `${path}.from`, false);
      if (op.who !== undefined) text(op.who, `${path}.who`, problems, 8);
    } else if (does === "move") {
      only(op, ["do", "from", "to"], path, problems, "a card move");
      ref(op.from, `${path}.from`, true);
      ref(op.to, `${path}.to`, true);
      if (op.from !== undefined && op.from === op.to)
        problems.push(`${path}.to: a move goes to another stack`);
    } else only(op, ["do"], path, problems, "a card undo");
  });
  if (problems.length > 0) return;
  const done = play(scene as unknown as TubesScene);
  if ("why" in done)
    problems.push(`ops[${done.card - 1}]: card ${done.card} cannot be done: ${done.why}`);
}

function checkGoal(scene: Obj, style: Style, problems: Problems): void {
  if (scene.goal === undefined) return;
  const stacks = scene.stacks as Obj[];
  const goal = list(scene.goal, "goal", problems, stacks.length, stacks.length);
  const sizes = new Map<number, string>();
  goal.forEach((g, i) => {
    const path = `goal[${i}]`;
    if (!isObj(g)) {
      problems.push(`${path}: must be a stack with items`);
      return;
    }
    only(g, ["label", "items"], path, problems, "a stack of the goal");
    if (g.label !== undefined && g.label !== stacks[i]?.label)
      problems.push(
        `${path}.label: the goal keeps the stacks in their order; this is ${stacks[i]?.label}`,
      );
    const before = problems.length;
    const items = list(g.items, `${path}.items`, problems, 0, mostItems);
    items.forEach((item, j) => {
      checkItem(item, style, `${path}.items[${j}]`, problems, sizes);
    });
    const room = stacks[i]?.capacity;
    if (typeof room === "number" && items.length > room)
      problems.push(
        `${path}.items: ${items.length} things do not fit in a tube with room for ${room}`,
      );
    if (style === "pegs" && problems.length === before) graded(items, `${path}.items`, problems);
  });
}

// --- the drawing ------------------------------------------------------------------------------

type Box = { width: number; height: number };

function slabSize(scene: TubesScene): { w: number; h: number } {
  return scene.slab === "box" ? { w: 82, h: 40 } : { w: 96, h: 28 };
}

/** columnWidth is how wide one stack is drawn, its things included. */
function columnWidth(scene: TubesScene): number {
  const style = styleOf(scene);
  if (style === "tubes") return tubeW;
  const all = [
    ...scene.stacks.flatMap((s) => s.items),
    ...(scene.goal ?? []).flatMap((g) => g.items),
  ];
  if (style === "pegs") return discW(Math.max(...all.map((d) => (d as Disc).disc)));
  const slabbed = all.some((t) => typeof t === "object" && "card" in t);
  return slabbed ? slabSize(scene).w : thingSize + 6;
}

/** itemHeight is how much an item adds to a pile: a book or a box its slab, a thing its square. */
function itemHeight(scene: TubesScene, item: Item): number {
  return typeof item === "object" && "card" in item ? slabSize(scene).h : thingSize + 4;
}

/** standHeight is the height of the stacks' tallest part above their ground line. */
function standHeight(scene: TubesScene): number {
  const style = styleOf(scene);
  if (style === "tubes") return Math.max(...scene.stacks.map((s) => s.capacity!)) * slot + 8;
  const sets = [scene.stacks, ...(scene.goal ? [scene.goal] : [])];
  if (style === "pegs") {
    // A rod is as tall as every disc of the tower on one peg.
    const discs = sets.map((set) => set.reduce((sum, st) => sum + st.items.length, 0));
    return Math.max(...discs) * discH + 26;
  }
  const tallest = sets.flatMap((set) =>
    set.map((st) => st.items.reduce((sum, item) => sum + itemHeight(scene, item), 0)),
  );
  return Math.max(slot, ...tallest) + 4;
}

const pitchOf = (scene: TubesScene) => columnWidth(scene) + (styleOf(scene) === "tubes" ? 26 : 22);

function drawSlab(pen: Pen, scene: TubesScene, item: Thing, cx: number, bottom: number): void {
  const { w, h } = slabSize(scene);
  const c = typeof item === "object" && "card" in item ? (item.color ?? "white") : "white";
  const label = typeof item === "object" && "card" in item ? item.card : "";
  pen.el("rect", {
    x: cx - w / 2,
    y: bottom - h,
    width: w,
    height: h,
    rx: scene.slab === "box" ? 3 : 5,
    fill: colors[c].fill,
    stroke: ink,
    "stroke-width": outline,
    class: "item",
  });
  if (scene.slab === "box")
    pen.el("path", {
      d: `M${n(cx - w / 2)} ${n(bottom - h + 11)}H${n(cx + w / 2)}`,
      stroke: ink,
      "stroke-width": 1.6,
    });
  else
    pen.el("path", {
      d: `M${n(cx - w / 2 + 9)} ${n(bottom - h + 4)}V${n(bottom - 4)}M${n(cx + w / 2 - 9)} ${n(bottom - h + 4)}V${n(bottom - 4)}`,
      stroke: colors[c].dark,
      "stroke-width": 2,
    });
  pen.text(cx, bottom - h / 2 + (scene.slab === "box" ? 5 : 0), label, {
    size: 16,
    fill: textOn(c),
  });
}

function drawDisc(pen: Pen, d: Disc, cx: number, bottom: number, numbered: boolean): void {
  const w = discW(d.disc);
  const c = discColor(d);
  pen.el("rect", {
    x: cx - w / 2,
    y: bottom - discH,
    width: w,
    height: discH,
    rx: discH / 2,
    fill: colors[c].fill,
    stroke: ink,
    "stroke-width": outline,
    class: "item",
  });
  if (numbered) pen.text(cx, bottom - discH / 2, String(d.disc), { size: 14, fill: textOn(c) });
}

/**
 * drawStacks draws the stacks with their items at 0, 0, the ground line at
 * the height every stack of the scene stands on, and their labels under it.
 * Drawn to be placed smaller, at scale, its labels grow so that they keep
 * 15 px, and its discs show no sizes, which only their widths tell there.
 */
function drawStacks(pen: Pen, scene: TubesScene, stacks: { items: Item[] }[], scale = 1): Box {
  const style = styleOf(scene);
  const pitch = pitchOf(scene);
  const col = columnWidth(scene);
  const top = 6;
  const ground = top + standHeight(scene);
  const width = stacks.length * pitch - (pitch - col);
  if (style !== "tubes")
    pen.el("rect", {
      x: -8,
      y: ground,
      width: width + 16,
      height: 12,
      rx: 4,
      fill: colors.brown.fill,
      stroke: ink,
      "stroke-width": outline,
    });
  const labelSize = Math.max(18, 15 / scale);
  stacks.forEach((stack, i) => {
    const cx = i * pitch + col / 2;
    pen.add('<g class="stack">');
    if (style === "tubes") {
      const room = scene.stacks[i]!.capacity!;
      const r = tubeW / 2;
      const yTop = ground - room * slot - 8;
      pen.el("path", {
        d: `M${n(cx - r)} ${n(yTop)}V${n(ground - r)}A${n(r)} ${n(r)} 0 0 0 ${n(cx + r)} ${n(ground - r)}V${n(yTop)}`,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
      });
      pen.el("path", {
        d: `M${n(cx - r - 6)} ${n(yTop)}H${n(cx - r)}M${n(cx + r)} ${n(yTop)}H${n(cx + r + 6)}`,
        stroke: ink,
        "stroke-width": outline,
        "stroke-linecap": "round",
      });
      for (let k = 1; k < room; k++)
        pen.el("path", {
          d: `M${n(cx + r - 7)} ${n(ground - 4 - k * slot)}H${n(cx + r - 1)}`,
          stroke: faint,
          "stroke-width": 2,
        });
      stack.items.forEach((item, k) => {
        pen.add('<g class="item">');
        drawThing(pen, item as Thing, cx, ground - 4 - slot / 2 - k * slot, thingSize);
        pen.add("</g>");
      });
    } else if (style === "pegs") {
      const tallest = standHeight(scene) - 8;
      pen.el("rect", {
        x: cx - 5,
        y: ground - tallest,
        width: 10,
        height: tallest + 2,
        rx: 5,
        fill: colors.brown.dark,
        stroke: ink,
        "stroke-width": outline,
      });
      stack.items.forEach((item, k) => {
        drawDisc(pen, item as Disc, cx, ground - k * discH, scale === 1);
      });
    } else {
      let y = ground;
      for (const item of stack.items) {
        if (typeof item === "object" && "card" in item) drawSlab(pen, scene, item, cx, y);
        else {
          pen.add('<g class="item">');
          drawThing(pen, item as Thing, cx, y - (thingSize + 4) / 2, thingSize);
          pen.add("</g>");
        }
        y -= itemHeight(scene, item);
      }
    }
    pen.add("</g>");
    const label = scene.stacks[i]!.label;
    const below = (style === "tubes" ? 0 : 12) + labelSize;
    if (label !== undefined) pen.text(cx, ground + below, label, { size: labelSize });
  });
  const labelled = scene.stacks.some((s) => s.label !== undefined);
  return {
    width,
    height: ground + (style === "tubes" ? 6 : 14) + (labelled ? labelSize + 10 : 0),
  };
}

function arrow(pen: Pen, x: number, y1: number, y2: number, head = 7): void {
  const dir = y2 > y1 ? 1 : -1;
  pen.el("path", {
    d: `M${n(x)} ${n(y1)}V${n(y2 - dir * head * 0.6)}`,
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
  pen.el("path", {
    d: poly([
      { x, y: y2 },
      { x: x - head, y: y2 - dir * head * 1.2 },
      { x: x + head, y: y2 - dir * head * 1.2 },
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

/** drawCard draws a card of the strip with its top left corner at x, y. */
function drawCard(pen: Pen, scene: TubesScene, op: Op, k: number, x: number, y: number): void {
  const many = scene.stacks.length > 1;
  const cx = x + card / 2;
  pen.text(cx, y - 11, String(k), { size: 14, fill: colors.gray.dark });
  pen.el("rect", {
    x,
    y,
    width: card,
    height: card,
    rx: 10,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    class: "card",
  });
  if (op.do === "put") {
    if (styleOf(scene) === "piles" && isSlab(op.item)) {
      const c = (op.item as { color?: ColorName }).color ?? "white";
      pen.el("rect", {
        x: cx - 26,
        y: y + 10,
        width: 52,
        height: 24,
        rx: 4,
        fill: colors[c].fill,
        stroke: ink,
        "stroke-width": 2,
      });
      pen.text(cx, y + 22, (op.item as { card: string }).card, { size: 14, fill: textOn(c) });
    } else drawThing(pen, op.item, cx, y + 22, 30);
    if (many) {
      arrow(pen, cx - 13, y + 42, y + 64, 6);
      pen.text(cx + 9, y + 54, op.on!, { size: 17 });
    } else arrow(pen, cx, y + 42, y + 64, 6);
  } else if (op.do === "take") {
    if (many) {
      arrow(pen, cx - 13, y + 52, y + 14);
      pen.text(cx + 10, y + 36, op.from!, { size: 17 });
    } else arrow(pen, cx, y + 54, y + 14);
    if (op.who !== undefined) pen.text(cx, y + card + 15, op.who, { size: 15 });
  } else if (op.do === "move") {
    pen.text(cx - 20, y + 34, op.from, { size: 18 });
    pen.text(cx + 20, y + 34, op.to, { size: 18 });
    pen.el("path", {
      d: `M${n(cx - 9)} ${n(y + 36)}H${n(cx + 5)}`,
      stroke: ink,
      "stroke-width": 3,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d: poly([
        { x: cx + 10, y: y + 36 },
        { x: cx + 3, y: y + 31 },
        { x: cx + 3, y: y + 41 },
      ]),
      fill: ink,
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    });
  } else {
    // A curved arrow back, a half turn from the right round to the left, its head down.
    pen.el("path", {
      d: `M${n(cx + 13)} ${n(y + 40)}A13 13 0 1 0 ${n(cx - 13)} ${n(y + 27)}`,
      fill: "none",
      stroke: ink,
      "stroke-width": 3,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d: poly([
        { x: cx - 13, y: y + 36 },
        { x: cx - 20, y: y + 25 },
        { x: cx - 6, y: y + 25 },
      ]),
      fill: ink,
      stroke: ink,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    });
    pen.text(cx, y + 58, "undo", { size: 14 });
  }
}

/** harrow draws an arrow from left to right, from the stacks to their goal. */
function harrow(pen: Pen, x1: number, x2: number, y: number): void {
  pen.el("path", {
    d: `M${n(x1)} ${n(y)}H${n(x2 - 8)}`,
    stroke: ink,
    "stroke-width": 4,
    "stroke-linecap": "round",
  });
  pen.el("path", {
    d: poly([
      { x: x2, y },
      { x: x2 - 12, y: y - 9 },
      { x: x2 - 12, y: y + 9 },
    ]),
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
  });
}

function stripWidth(ops: readonly Op[]): number {
  const across = Math.min(perRow, ops.length);
  return across * card + (across - 1) * cardGap;
}

/** worded tells whether an item shows a text, as a card or a labelled ball does. */
function worded(item: Item): boolean {
  return typeof item === "object" && ("card" in item || ("label" in item && !!item.label));
}

/**
 * goalScale is how big the goal is drawn: beside the stacks, as small as 0.5
 * so that it fits, or under them when it does not. A goal whose things show
 * texts keeps its full size, so that the texts keep theirs.
 */
function goalScale(scene: TubesScene, stacksWidth: number): { scale: number; beside: boolean } {
  const full = (scene.goal ?? []).some((g) => g.items.some((i) => worded(i)));
  if (full) return { scale: 1, beside: 2 * stacksWidth + 72 <= widest };
  for (let k = 70; k >= 50; k -= 5)
    if (stacksWidth * (1 + k / 100) + 72 <= widest) return { scale: k / 100, beside: true };
  return { scale: 0.7, beside: false };
}

export const tubes: Kind = {
  kind: "tubes",
  members: ["kind", "style", "slab", "stacks", "ops", "goal"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const style =
      scene.style === undefined ? "tubes" : oneOf(scene.style, styles, "style", problems);
    if (scene.slab !== undefined) {
      oneOf(scene.slab, slabs, "slab", problems);
      if (style !== "piles") problems.push("slab: only piles hold books or boxes");
    }
    checkStacks(scene, style, problems);
    if (problems.length > 0) return;
    checkGoal(scene, style, problems);
    checkOps(scene, style, problems);
    if (problems.length > 0) return;
    const typed = scene as unknown as TubesScene;
    const width = typed.stacks.length * pitchOf(typed) - (pitchOf(typed) - columnWidth(typed));
    if (width > widest)
      problems.push(
        `stacks: ${typed.stacks.length} ${stackWord[style]}s of this width are ${Math.round(width)} px across, more than ${widest}; use fewer, or smaller discs`,
      );
    for (const op of typed.ops ?? [])
      if (op.do === "take" && op.who !== undefined && textWidth(op.who, 15) > card + cardGap)
        problems.push(`ops: the name "${op.who}" is too wide to stand under its card`);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as TubesScene;
    // The shelf of piles and the base of pegs stand out 8 px on either side of the stacks.
    const x0 = margin + 8;
    const main = pen.sub();
    const stacks = drawStacks(main, s, s.stacks);
    pen.place(main, x0, margin);
    let right = x0 + stacks.width;
    let bottom = margin + stacks.height;
    const frame = (sub: Pen, box: Box, gx: number, gy: number, scale: number) => {
      const gw = box.width * scale;
      const gh = box.height * scale;
      pen.el("rect", {
        x: gx - 12,
        y: gy - 30,
        width: gw + 24,
        height: gh + 38,
        rx: 12,
        fill: "none",
        stroke: faint,
        "stroke-width": 2,
        class: "goal",
      });
      pen.text(gx + gw / 2, gy - 16, "Goal", { size: 16 });
      pen.place(sub, gx, gy, scale);
      return { gw, gh };
    };
    if (s.goal) {
      const { scale, beside } = goalScale(s, stacks.width);
      const sub = pen.sub();
      const box = drawStacks(sub, s, s.goal, scale);
      if (beside) {
        const gx = right + 60;
        const gh = box.height * scale;
        const gy = Math.max(margin + 30, margin + stacks.height - gh - 8);
        const { gw } = frame(sub, box, gx, gy, scale);
        harrow(pen, right + 14, gx - 22, gy + gh / 2);
        right = gx + gw + 12;
        bottom = Math.max(bottom, gy + gh + 8);
      } else {
        const gw = box.width * scale;
        const gx = x0 + (stacks.width - gw) / 2;
        const { gh } = frame(sub, box, gx, bottom + 40, scale);
        bottom += gh + 48;
      }
    }
    if (s.ops) {
      const across = stripWidth(s.ops);
      const sx = x0 + Math.max(0, (right - x0 - across) / 2);
      right = Math.max(right, sx + across);
      let y = bottom + 34;
      for (let r = 0; r * perRow < s.ops.length; r++) {
        const row = s.ops.slice(r * perRow, (r + 1) * perRow);
        row.forEach((op, i) => {
          drawCard(pen, s, op, r * perRow + i + 1, sx + i * (card + cardGap), y);
        });
        const named = row.some((o) => o.do === "take" && o.who !== undefined);
        bottom = y + card + (named ? 22 : 0);
        y = bottom + 30;
      }
    }
    return { width: right + x0, height: bottom + margin };
  },
  describe(scene: Obj) {
    const s = scene as unknown as TubesScene;
    const style = styleOf(s);
    const word = stackWord[style];
    const k = s.stacks.length;
    const rooms = new Set(s.stacks.map((t) => t.capacity));
    const same = style === "tubes" && rooms.size === 1;
    const all = everything(s);
    const slabbed = all.filter((i) => isSlab(i)).length;
    const slabs = plural[s.slab ?? "book"]!;
    const on = slabbed === 0 ? "things" : slabbed === all.length ? slabs : `${slabs} and things`;
    const kinds = {
      tubes: "",
      pegs: " of a tower",
      piles: ` of ${on} on a shelf`,
    };
    const head =
      k === 1
        ? `${capital(article(word))}${kinds[style]}${same ? ` with room for ${s.stacks[0]!.capacity}` : ""}.`
        : `${k} ${word}s${kinds[style]}, ${listOf(s.stacks.map((t) => t.label!))}, from left to right${same ? `, each with room for ${s.stacks[0]!.capacity}` : ""}.`;
    const parts = [head, ...s.stacks.map((t, i) => sayStack(s, t.items, i, !same))];
    if (style === "pegs")
      parts.push("Size 1 is the smallest disc; the discs on the pegs show their sizes.");
    if (s.goal) {
      const goal = s.goal.map((g, i) => sayStack(s, g.items, i, false, false).slice(0, -1));
      parts.push(`The goal: ${goal.join("; ")}.`);
    }
    if (s.ops) {
      const ops = s.ops.map((op, i) => sayOp(s, op, i + 1));
      parts.push(
        `Under them, ${s.ops.length === 1 ? "1 card" : `${s.ops.length} numbered cards, done in turn`}: ${ops.join("; ")}.`,
      );
    }
    return parts.join(" ");
  },
};
