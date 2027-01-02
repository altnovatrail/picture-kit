import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { isObject, objects } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import { isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { commas, listRu, noun } from "../ru.ts";
import { colors, faint, ink, outline } from "../style.ts";
import { wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { ownShort } from "./spoken.ts";

/**
 * Pairs: two columns of up to 6 cards each — people, things or labels —
 * and the pairs they may make, one card of the left column with one of the
 * right, a title over each column. A thin line joins each pair allowed. A
 * card of the left column may rank its lines, a first choice and a second,
 * each marked 1 or 2 where it leaves the card, a second choice dashed; a
 * card that ranks one line ranks each of its lines. Bold lines are pairs
 * already made, a pairing: no card in two of them. Or no lines at all: a
 * number by each card says how many cards of the other column it is joined
 * to — the handshakes between two groups —, one of them a question mark at
 * most.
 *
 * The words name a card by its label, or by its object's word when it has
 * none, each name a card's own across both columns. A line, a bold pair or a
 * question names a card by its label, or by its object's id when it has no
 * label, "toy.kite", or by its index in its column. A label holds at most 8 characters, so
 * that the widest two columns fit in 640 pixels. The check refuses a bold
 * pair that no line allows, a card in two bold pairs, ranks that skip the
 * first choice, and counts that no lines could give: the two columns'
 * counts add up to the same number of lines, and no card is joined to one
 * card twice.
 */
export type Ref = string | number;
export type Card = { label?: string; thing?: string; count?: number | "?" };
export type Link = [Ref, Ref] | [Ref, Ref, number];
export type PairsScene = {
  kind: "pairs";
  titles?: [string, string];
  left: Card[];
  right: Card[];
  links?: Link[];
  chosen?: [Ref, Ref][];
};

export const mostCards = 6;
const mostLabel = 8;
const mostTitle = 14;

/** The pairs of a scene, each card by its index in its column. */
export type Pairs = {
  left: number;
  right: number;
  /** The lines, in the scene's order: a card on the left, one on the right, and the rank of the choice. */
  links: { l: number; r: number; rank?: number }[];
  /** The bold pairs, in the scene's order. */
  chosen: { l: number; r: number }[];
};

/** nameOf names a card: its label, or its object's word. */
export function nameOf(card: Card): string {
  return card.label ?? objects[card.thing!]!.word;
}

/** sayCard names a card in a sentence: its label, or "the kite". */
export function sayCard(card: Card): string {
  return card.label ?? `the ${objects[card.thing!]!.word}`;
}

/** cardAt finds a card of a column by its index, its label, or its object when it has no label. */
export function cardAt(cards: readonly Card[], ref: Ref): number {
  if (typeof ref === "number")
    return Number.isInteger(ref) && ref >= 0 && ref < cards.length ? ref : -1;
  return cards.findIndex((c) => c.label === ref || (c.label === undefined && c.thing === ref));
}

/** pairsOf reads the lines and the bold pairs of a scene the check passed. */
export function pairsOf(s: PairsScene): Pairs {
  return {
    left: s.left.length,
    right: s.right.length,
    links: (s.links ?? []).map((k) => ({
      l: cardAt(s.left, k[0]),
      r: cardAt(s.right, k[1]),
      ...(k.length === 3 ? { rank: k[2] } : {}),
    })),
    chosen: (s.chosen ?? []).map((c) => ({ l: cardAt(s.left, c[0]), r: cardAt(s.right, c[1]) })),
  };
}

/** counted tells whether the cards show counts instead of lines. */
export function counted(s: PairsScene): boolean {
  return [...s.left, ...s.right].some((c) => c.count !== undefined);
}

/**
 * fitsCounts tells whether lines between the columns, none joining two cards
 * twice, can give each card its count: the counts add up alike on both
 * sides, and for every k the k largest counts on the left are no more than
 * what the right column can take from k cards.
 */
export function fitsCounts(left: readonly number[], right: readonly number[]): boolean {
  const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
  if (sum(left) !== sum(right)) return false;
  const big = [...left].sort((a, b) => b - a);
  let first = 0;
  return big.every((c, k) => {
    first += c;
    return first <= sum(right.map((r) => Math.min(r, k + 1)));
  });
}

/**
 * missingCount is what the count shown as a question mark stands for: the
 * one number that makes the two columns' counts add up alike, or undefined
 * when there is no question mark.
 */
export function missingCount(s: PairsScene): number | undefined {
  const sum = (cards: readonly Card[]) =>
    cards.reduce((a, c) => a + (typeof c.count === "number" ? c.count : 0), 0);
  if (s.left.some((c) => c.count === "?")) return sum(s.right) - sum(s.left);
  if (s.right.some((c) => c.count === "?")) return sum(s.left) - sum(s.right);
  return undefined;
}

// --- the check ---------------------------------------------------------------------------------

function checkCards(s: Obj, side: "left" | "right", names: Set<string>, problems: Problems): void {
  const cards = list(s[side], side, problems, 1, mostCards);
  cards.forEach((c, i) => {
    const path = `${side}[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a card, as {"label": "Ann", "thing": "person.girl"}`);
      return;
    }
    only(c, ["label", "thing", "count"], path, problems, "a card");
    if (c.label !== undefined) text(c.label, `${path}.label`, problems, mostLabel);
    if (c.thing !== undefined && !isObject(c.thing))
      problems.push(`${path}.thing: "${String(c.thing)}" is not an object of the list`);
    if (c.label === undefined && c.thing === undefined)
      problems.push(`${path}: must have a label, a thing or both, as {"label": "Ann"}`);
    if (
      c.count !== undefined &&
      c.count !== "?" &&
      !(typeof c.count === "number" && Number.isInteger(c.count) && c.count >= 0)
    )
      problems.push(`${path}.count: must be a whole number from 0, or "?"`);
    const name =
      typeof c.label === "string"
        ? c.label
        : typeof c.thing === "string" && isObject(c.thing)
          ? objects[c.thing]!.word
          : undefined;
    if (name === undefined) return;
    if (names.has(name))
      problems.push(
        `${path}: "${name}" names another card already; give each card a name of its own`,
      );
    names.add(name);
  });
}

function checkCounts(s: PairsScene, problems: Problems): void {
  const before = problems.length;
  const cards = [
    ...s.left.map((c, i) => ({ c, path: `left[${i}]`, other: s.right.length })),
    ...s.right.map((c, i) => ({ c, path: `right[${i}]`, other: s.left.length })),
  ];
  const bare = cards.find(({ c }) => c.count === undefined);
  if (bare) problems.push(`${bare.path}.count: every card shows a count, or none does`);
  const asks = cards.filter(({ c }) => c.count === "?");
  if (asks.length > 1)
    problems.push(`${asks[1]!.path}.count: only one card may show a question mark`);
  for (const { c, path, other } of cards)
    if (typeof c.count === "number" && c.count > other)
      problems.push(`${path}.count: at most ${other}, the cards of the other column`);
  if (s.links !== undefined)
    problems.push("links: the counts stand for the lines; leave the lines out");
  if (s.chosen !== undefined)
    problems.push("chosen: the counts stand for the lines; draw no bold pairs");
  if (problems.length > before) return;
  const missing = missingCount(s);
  const fill = (cards: readonly Card[]) =>
    cards.map((c) => (c.count === "?" ? (missing ?? 0) : (c.count as number)));
  const ask = asks[0];
  if (ask && (missing! < 0 || missing! > ask.other)) {
    problems.push(
      `${ask.path}.count: the question mark would stand for ${missing}, and a card has from 0 to ${ask.other} lines`,
    );
    return;
  }
  const left = fill(s.left);
  const right = fill(s.right);
  const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
  if (sum(left) !== sum(right))
    problems.push(
      `left: the counts on the left add up to ${sum(left)} and those on the right to ${sum(right)}; each line counts once on each side`,
    );
  else if (!fitsCounts(left, right))
    problems.push(
      "right: no lines between the cards, none joining two cards twice, give these counts",
    );
}

function checkRef(
  ref: unknown,
  cards: readonly Card[],
  side: "left" | "right",
  path: string,
  problems: Problems,
): number {
  if (typeof ref !== "string" && typeof ref !== "number") {
    problems.push(`${path}: must name a card of ${side}, by its label or its index`);
    return -1;
  }
  const at = cardAt(cards, ref);
  if (at < 0)
    problems.push(
      `${path}: no card of ${side} is ${typeof ref === "number" ? `at ${ref}` : `named ${ref}`}`,
    );
  return at;
}

function checkLinks(s: PairsScene, problems: Problems): void {
  const before = problems.length;
  const links = list(s.links, "links", problems, 1, mostCards * mostCards);
  const seen = new Set<string>();
  const ranks = s.left.map(() => ({ ranked: [] as number[], plain: 0 }));
  const ranked: { k: number; l: number; rank: number }[] = [];
  links.forEach((k, i) => {
    const path = `links[${i}]`;
    if (!Array.isArray(k) || k.length < 2 || k.length > 3) {
      problems.push(
        `${path}: must be a pair of cards, as ["Ann", "toy.kite"], or with the rank of the choice, as ["Ann", "toy.kite", 1]`,
      );
      return;
    }
    const l = checkRef(k[0], s.left, "left", `${path}[0]`, problems);
    const r = checkRef(k[1], s.right, "right", `${path}[1]`, problems);
    if (k.length === 3 && k[2] !== 1 && k[2] !== 2)
      problems.push(`${path}[2]: the rank of a choice is 1, the first, or 2, the second`);
    if (l < 0 || r < 0) return;
    if (seen.has(`${l},${r}`))
      problems.push(
        `${path}: ${sayCard(s.left[l]!)} and ${sayCard(s.right[r]!)} are joined already`,
      );
    seen.add(`${l},${r}`);
    if (k.length === 3 && (k[2] === 1 || k[2] === 2)) {
      ranks[l]!.ranked.push(k[2]);
      ranked.push({ k: i, l, rank: k[2] });
    } else ranks[l]!.plain++;
  });
  if (problems.length > before) return;
  const wrong = ranked
    .map(({ k, l, rank }) => {
      const own = ranks[l]!;
      const name = capital(sayCard(s.left[l]!));
      if (own.plain > 0)
        return `links[${k}]: ${name} ranks a choice, so each of its lines needs a rank`;
      if (own.ranked.filter((x) => x === rank).length > 1)
        return `links[${k}][2]: ${name} has more than one choice ranked ${rank}`;
      if (rank === 2 && !own.ranked.includes(1))
        return `links[${k}][2]: ${name} has a second choice but no first`;
      return undefined;
    })
    .find((w) => w !== undefined);
  if (wrong !== undefined) problems.push(wrong);
}

function checkChosen(s: PairsScene, problems: Problems): void {
  if (s.chosen === undefined) return;
  if (s.links === undefined) {
    problems.push("chosen: bold pairs are drawn over the lines of links; give the lines too");
    return;
  }
  const chosen = list(s.chosen, "chosen", problems, 1, mostCards);
  const p = pairsOf({ ...s, chosen: [] });
  const usedL = new Set<number>();
  const usedR = new Set<number>();
  chosen.forEach((c, i) => {
    const path = `chosen[${i}]`;
    if (!Array.isArray(c) || c.length !== 2) {
      problems.push(`${path}: must be a pair of cards, as ["Ann", "toy.kite"]`);
      return;
    }
    const l = checkRef(c[0], s.left, "left", `${path}[0]`, problems);
    const r = checkRef(c[1], s.right, "right", `${path}[1]`, problems);
    if (l < 0 || r < 0) return;
    const both = `${sayCard(s.left[l]!)} and ${sayCard(s.right[r]!)}`;
    if (!p.links.some((k) => k.l === l && k.r === r))
      problems.push(`${path}: no line joins ${both}; a bold pair is one of the pairs allowed`);
    if (usedL.has(l))
      problems.push(`${path}[0]: ${capital(sayCard(s.left[l]!))} is in a bold pair already`);
    if (usedR.has(r))
      problems.push(`${path}[1]: ${capital(sayCard(s.right[r]!))} is in a bold pair already`);
    usedL.add(l);
    usedR.add(r);
  });
}

// --- the drawing -------------------------------------------------------------------------------

const cardH = 52;
const pitch = 64;
const emojiSize = 34;
const labelSize = 16;
const titleSize = 16;
const titleH = 30;
/** The least a title keeps from the picture's edge. */
const titleClear = 4;
/** How wide the gap between the columns is, with lines across it and without. */
const lineGap = 230;
const countGap = 150;
/** On a narrow sheet the gap gives way so that the picture is this wide, but never under its least. */
const narrowWidth = 424;
const leastGap = 110;
const rankR = 11;
/** How far from its card a count stands, clear of the card. */
const countAt = 21;
/** Where a rank's mark stands: against the card, on the line where it leaves. */
const rankAt = rankR + 1;
/** How far apart the two ranked lines of a card leave it. */
const rankSpread = 14;

function cardW(c: Card): number {
  const label = c.label === undefined ? 0 : textWidth(c.label, labelSize);
  if (c.thing !== undefined && c.label !== undefined) return 10 + emojiSize + 8 + label + 14;
  if (c.thing !== undefined) return 60;
  return Math.max(52, label + 28);
}

type Plan = {
  /** The inner edges: the right edge of the left column, the left edge of the right one. */
  innerL: number;
  innerR: number;
  wL: number;
  wR: number;
  yL: number[];
  yR: number[];
  top: number;
  width: number;
  height: number;
};

function planOf(s: PairsScene, narrow: boolean): Plan {
  const wL = Math.max(...s.left.map((c) => cardW(c)));
  const wR = Math.max(...s.right.map((c) => cardW(c)));
  // A title longer than its column and the margin beside it moves the column in, or makes room after it.
  const [inL, inR] = [wL, wR].map((w, i) =>
    Math.max(0, (textWidth(s.titles?.[i] ?? "", titleSize) - w) / 2 + titleClear - margin),
  ) as [number, number];
  const top = margin + (s.titles ? titleH : 0);
  const rows = Math.max(s.left.length, s.right.length);
  const ys = (n: number) =>
    Array.from({ length: n }, (_, i) => top + cardH / 2 + ((rows - n) * pitch) / 2 + i * pitch);
  const innerL = margin + inL + wL;
  const gap = counted(s) ? countGap : lineGap;
  const room = narrowWidth - innerL - wR - inR - margin;
  const innerR = innerL + (narrow ? Math.min(gap, Math.max(leastGap, room)) : gap);
  return {
    innerL,
    innerR,
    wL,
    wR,
    yL: ys(s.left.length),
    yR: ys(s.right.length),
    top,
    width: innerR + wR + inR + margin,
    height: top + (rows - 1) * pitch + cardH + margin,
  };
}

/** The point where each line leaves its card on the left: two ranked lines of a card leave apart, the upper one to the upper card. */
function startsOf(p: Pairs, plan: Plan): number[] {
  return p.links.map((k, i) => {
    const y = plan.yL[k.l]!;
    if (k.rank === undefined) return y;
    const mine = p.links.filter((o) => o.l === k.l);
    if (mine.length < 2) return y;
    const other = mine.find((o) => o !== p.links[i])!;
    const below =
      plan.yR[k.r]! > plan.yR[other.r]! || (plan.yR[k.r] === plan.yR[other.r] && k.r > other.r);
    return y + (below ? rankSpread : -rankSpread);
  });
}

function drawCard(pen: Pen, c: Card, x: number, cy: number, w: number): void {
  pen.add('<g class="card">');
  pen.el("rect", {
    x,
    y: cy - cardH / 2,
    width: w,
    height: cardH,
    rx: 10,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
  });
  const code = c.thing === undefined ? undefined : objects[c.thing]!.code;
  if (code !== undefined && c.label !== undefined) {
    const start = x + (w - emojiSize - 8 - textWidth(c.label, labelSize)) / 2;
    pen.emoji(code, start + emojiSize / 2, cy, emojiSize);
    pen.text(start + emojiSize + 8, cy, c.label, { size: labelSize, anchor: "start" });
  } else if (code !== undefined) pen.emoji(code, x + w / 2, cy, emojiSize + 4);
  else pen.text(x + w / 2, cy, c.label!, { size: labelSize });
  pen.add("</g>");
}

function drawCount(pen: Pen, count: number | "?", cx: number, cy: number): void {
  pen.add('<g class="count">');
  pen.el("circle", {
    cx,
    cy,
    r: 14,
    fill: colors.yellow.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  pen.text(cx, cy, String(count), { size: 15 });
  pen.add("</g>");
}

function drawPairs(pen: Pen, s: PairsScene): { width: number; height: number } {
  const plan = planOf(s, pen.tongue.narrow);
  const p = pairsOf(s);
  if (s.titles) {
    pen.text(plan.innerL - plan.wL / 2, margin + titleH / 2 - 4, s.titles[0], {
      size: titleSize,
      fill: colors.gray.dark,
    });
    pen.text(plan.innerR + plan.wR / 2, margin + titleH / 2 - 4, s.titles[1], {
      size: titleSize,
      fill: colors.gray.dark,
    });
  }
  const starts = startsOf(p, plan);
  p.links.forEach((k, i) => {
    pen.el("line", {
      x1: plan.innerL + (k.rank === undefined ? 0 : rankAt),
      y1: starts[i]!,
      x2: plan.innerR,
      y2: plan.yR[k.r]!,
      stroke: colors.gray.dark,
      "stroke-width": outline,
      "stroke-dasharray": k.rank === 2 ? "8 6" : undefined,
      class: "link",
    });
  });
  for (const c of p.chosen) {
    const i = p.links.findIndex((k) => k.l === c.l && k.r === c.r);
    pen.el("line", {
      x1: plan.innerL + (p.links[i]!.rank === undefined ? 0 : rankAt),
      y1: starts[i]!,
      x2: plan.innerR,
      y2: plan.yR[c.r]!,
      stroke: colors.blue.fill,
      "stroke-width": 6,
      "stroke-linecap": "round",
      class: "chosen",
    });
  }
  p.links.forEach((k, i) => {
    if (k.rank === undefined) return;
    const cx = plan.innerL + rankAt;
    const cy = starts[i]!;
    pen.add('<g class="rank">');
    pen.el("circle", {
      cx,
      cy,
      r: rankR,
      fill: k.rank === 1 ? colors.yellow.fill : faint,
      stroke: ink,
      "stroke-width": 2,
    });
    pen.text(cx, cy, String(k.rank), { size: 14 });
    pen.add("</g>");
  });
  for (const [i, c] of s.left.entries())
    drawCard(pen, c, plan.innerL - plan.wL, plan.yL[i]!, plan.wL);
  for (const [i, c] of s.right.entries()) drawCard(pen, c, plan.innerR, plan.yR[i]!, plan.wR);
  s.left.forEach((c, i) => {
    if (c.count !== undefined) drawCount(pen, c.count, plan.innerL + countAt, plan.yL[i]!);
  });
  s.right.forEach((c, i) => {
    if (c.count !== undefined) drawCount(pen, c.count, plan.innerR - countAt, plan.yR[i]!);
  });
  return { width: plan.width, height: plan.height };
}

// --- the words ---------------------------------------------------------------------------------

function cardWords(c: Card): string {
  const word = c.thing === undefined ? undefined : objects[c.thing]!.word;
  if (word !== undefined && c.label !== undefined) return `${article(word)} labelled ${c.label}`;
  if (word !== undefined) return article(word);
  return `a card labelled ${c.label}`;
}

function columnWords(cards: readonly Card[], title: string | undefined, where: string): string {
  const what =
    title === undefined ? `${cards.length === 1 ? "one card" : `${cards.length} cards`}` : title;
  return `on the ${where}, ${what}: ${listOf(cards.map((c) => cardWords(c)))}`;
}

function linkWords(s: PairsScene, p: Pairs): string {
  const ranked = p.links.some((k) => k.rank !== undefined);
  const parts = s.left.map((c, l) => {
    const mine = p.links.filter((k) => k.l === l);
    const name = sayCard(c);
    if (mine.length === 0) return `no line leaves ${sayCard(c)}`;
    if (mine[0]!.rank !== undefined) {
      const first = mine.find((k) => k.rank === 1)!;
      const second = mine.find((k) => k.rank === 2);
      const two = second ? ` and ${sayCard(s.right[second.r]!)} second` : "";
      return `${name} chose ${sayCard(s.right[first.r]!)} first${two}`;
    }
    return `${name} is joined to ${listOf(mine.map((k) => sayCard(s.right[k.r]!)))}`;
  });
  const how = ranked
    ? "Lines join the pairs allowed, a mark 1 on a solid line for a first choice, a mark 2 on a dashed line for a second"
    : "Lines join the pairs allowed";
  return `${how}: ${parts.join("; ")}.`;
}

function chosenWords(s: PairsScene, p: Pairs): string {
  if (p.chosen.length === 0) return "";
  const pairs = p.chosen.map((c) => `${sayCard(s.left[c.l]!)} with ${sayCard(s.right[c.r]!)}`);
  return ` Bold lines show the pairs already made: ${listOf(pairs)}.`;
}

function countWords(s: PairsScene): string {
  const say = (c: Card) => `${sayCard(c)} ${c.count === "?" ? "a question mark" : String(c.count)}`;
  return ` No lines are drawn: the number by each card says how many cards of the other column it is joined to: ${s.left.map((c) => say(c)).join(", ")}; ${s.right.map((c) => say(c)).join(", ")}.`;
}

function describePairs(s: PairsScene): string {
  const p = pairsOf(s);
  const columns = `Two columns of cards, ${columnWords(s.left, s.titles?.[0], "left")}; ${columnWords(s.right, s.titles?.[1], "right")}.`;
  if (counted(s)) return `${columns}${countWords(s)}`;
  if (p.links.length === 0) return columns;
  return `${columns} ${linkWords(s, p)}${chosenWords(s, p)}`;
}

// --- the words in Russian ----------------------------------------------------------------------

const cardRu = noun("f", "карточка", "карточки", "карточек", "карточки");

/** The most characters of a label in Russian, whose words are longer, and two columns of them still fit. */
const mostLabelRu = 10;

/**
 * said is a scene in the words of a tongue: in Russian its titles and labels are translated, and
 * one that its place has no room for is refused, as are two cards called alike.
 */
function said(s: PairsScene, tongue: Tongue): PairsScene {
  if (tongue.lang === "en") return s;
  const own = (words: string, most: number, path: string) => ownShort(tongue, words, most, path);
  const called = new Set<string>();
  const column = (side: "left" | "right") =>
    s[side].map((c, i) => {
      const path = `${side}[${i}]`;
      const card =
        c.label === undefined ? c : { ...c, label: own(c.label, mostLabelRu, `${path}.label`) };
      const name = sayCardRu(card);
      if (called.has(name))
        throw new SceneError([
          `${path}: "${name}" names another card already in ${tongue.lang}; give each card a name of its own`,
        ]);
      called.add(name);
      return card;
    });
  const titles = s.titles?.map((t, i) => own(t, mostTitle, `titles[${i}]`));
  const { links, chosen } = pairsOf(s);
  // The lines name their cards by index, since a label is another word now.
  return {
    ...s,
    ...(titles && { titles: titles as [string, string] }),
    left: column("left"),
    right: column("right"),
    ...(s.links && { links: links.map(({ l, r, rank }): Link => (rank ? [l, r, rank] : [l, r])) }),
    ...(s.chosen && { chosen: chosen.map(({ l, r }): [Ref, Ref] => [l, r]) }),
  };
}

/** sayCardRu names a card in a sentence: its label, or its object's word. */
function sayCardRu(card: Card): string {
  return card.label ?? wordOf(card.thing!, 1, "ru");
}

function columnRu(cards: readonly Card[], title: string | undefined, where: string): string {
  const words = cards.map((c) => {
    const word = c.thing === undefined ? cardRu.one : wordOf(c.thing, 1, "ru");
    return c.label === undefined ? word : `${word} «${c.label}»`;
  });
  return `${where}${title === undefined ? "" : `, под заголовком «${title}»`}: ${listRu(words)}`;
}

function linksRu(s: PairsScene, p: Pairs): string {
  const ranked = p.links.some((k) => k.rank !== undefined);
  const to = (k: Pairs["links"][number]) => sayCardRu(s.right[k.r]!);
  const parts = s.left.map((c, l) => {
    const mine = p.links.filter((k) => k.l === l);
    const name = sayCardRu(c);
    if (mine.length === 0) return `${name} — ни одной линии`;
    if (mine[0]!.rank === undefined) return `${name} — ${listRu(mine.map(to))}`;
    const second = mine.find((k) => k.rank === 2);
    const first = `${name} — первый выбор ${to(mine.find((k) => k.rank === 1)!)}`;
    return second ? `${first}, второй ${to(second)}` : first;
  });
  const how = ranked
    ? "Линии соединяют возможные пары, отметка 1 на сплошной линии — первый выбор, отметка 2 на штриховой — второй"
    : "Линии соединяют возможные пары";
  return `${how}: ${parts.join("; ")}.`;
}

function describeRu(s: PairsScene): string {
  const p = pairsOf(s);
  const columns = `Два столбца карточек. ${columnRu(s.left, s.titles?.[0], "Слева")}; ${columnRu(s.right, s.titles?.[1], "справа")}.`;
  if (counted(s)) {
    const say = (c: Card) => `${sayCardRu(c)} — ${c.count === "?" ? "знак вопроса" : c.count}`;
    const [left, right] = [s.left, s.right].map((cards) => commas(cards.map(say)));
    return `${columns} Линии не нарисованы: число рядом с карточкой говорит, со сколькими карточками другого столбца она соединена: ${left}; ${right}.`;
  }
  if (p.links.length === 0) return columns;
  const pairs = p.chosen.map((c) => `${sayCardRu(s.left[c.l]!)} — ${sayCardRu(s.right[c.r]!)}`);
  const bold =
    pairs.length === 0 ? "" : ` Жирными линиями показаны уже составленные пары: ${commas(pairs)}.`;
  return `${columns} ${linksRu(s, p)}${bold}`;
}

export const pairs: Kind = {
  kind: "pairs",
  members: ["kind", "titles", "left", "right", "links", "chosen"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    if (scene.titles !== undefined) {
      const titles = list(scene.titles, "titles", problems, 2, 2);
      for (const [i, t] of titles.entries()) text(t, `titles[${i}]`, problems, mostTitle);
    }
    const names = new Set<string>();
    checkCards(scene, "left", names, problems);
    checkCards(scene, "right", names, problems);
    if (problems.length > before) return;
    const s = scene as unknown as PairsScene;
    if (counted(s)) checkCounts(s, problems);
    else {
      if (s.links !== undefined) checkLinks(s, problems);
      if (problems.length > before) return;
      checkChosen(s, problems);
    }
  },
  draw(scene: Obj, pen: Pen) {
    return drawPairs(pen, said(scene as unknown as PairsScene, pen.tongue));
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as PairsScene;
    return tongue.lang === "ru" ? describeRu(said(s, tongue)) : describePairs(s);
  },
};
