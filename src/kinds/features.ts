import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, colors, faint, ink, isColor, outline } from "../style.ts";
import { article, listOf } from "../words.ts";
import {
  type Body,
  bodies,
  drawCreature,
  drawMark,
  extent,
  type Look,
  type Mouth,
  mouths,
  type Pattern,
  patterns,
} from "./features-parts.ts";

/**
 * Features: cards of creatures the program draws itself, each made of
 * features that a child can count and name — the shape of its body and its
 * colour, 1 to 3 eyes, its mouth, 0 to 3 horns, 0 to 6 legs, spots or
 * stripes, a hat and a tail. The cards stand in rows, or in framed groups
 * each with a title ("These are Zogs"), and a card may be a "?" where the
 * question asks. Beside them may stand rules, each a feature with a tick, to
 * keep, or a cross, to avoid. Every eye, horn and leg is drawn apart from the
 * others, so that it can be counted.
 */
export type Creature = Partial<Omit<Look, "color">> & { color: ColorName; label?: string };
export type Card = Creature | { ask: true; label?: string };
export const featureNames = [
  "body",
  "color",
  "eyes",
  "mouth",
  "horns",
  "legs",
  "pattern",
  "hat",
  "tail",
] as const;
export type Feature = (typeof featureNames)[number];
export type FeatureValue = string | number | boolean;
/** A condition on a feature: it is the value, or with not, it is not. */
export type Condition = { feature: Feature; is: FeatureValue; not?: boolean };
export type Group = { title?: string; cards: Card[] };
export type FeaturesScene = {
  kind: "features";
  cards?: Card[];
  perRow?: number;
  groups?: Group[];
  rules?: Condition[];
};

const mostCards = 12;
const mostInGroup = 5;
const mostGroups = 4;
const mostRules = 4;
const cardW = 86;
const gap = 8;
const widest = 616;

/** The features a creature has when its card names none. */
const defaults: Omit<Look, "color"> = {
  body: "round",
  eyes: 2,
  mouth: "smile",
  horns: 0,
  legs: 2,
  pattern: "plain",
  hat: false,
  tail: false,
};

export function isAsk(card: Card): card is { ask: true; label?: string } {
  return "ask" in card;
}

/** lookOf is a creature with every feature, its card's or the default. */
export function lookOf(card: Creature): Look {
  return { ...defaults, ...card } as Look;
}

/** featureOf is what a creature has of a feature. */
export function featureOf(look: Look, feature: Feature): FeatureValue {
  return look[feature];
}

/** keeps tells whether a creature keeps a condition. */
export function keeps(look: Look, c: Condition): boolean {
  return (look[c.feature] === c.is) !== (c.not === true);
}

/** The values a feature may take, in their order. */
export const domains: Record<Feature, readonly FeatureValue[]> = {
  body: bodies,
  color: colorNames,
  eyes: [1, 2, 3],
  mouth: mouths,
  horns: [0, 1, 2, 3],
  legs: [0, 1, 2, 3, 4, 5, 6],
  pattern: patterns,
  hat: [true, false],
  tail: [true, false],
};

const bodyWords: Record<Body, string> = {
  round: "round",
  oval: "oval",
  square: "square",
  triangle: "triangular",
};
const mouthWords: Record<Mouth, string> = {
  smile: "a smile",
  sad: "a sad mouth",
  open: "an open mouth",
};
const patternWords: Record<Pattern, string> = {
  plain: "no pattern",
  spots: "spots",
  stripes: "stripes",
};

function many(k: number, one: string, more: string): string {
  return k === 0 ? `no ${more}` : `${k} ${k === 1 ? one : more}`;
}

/**
 * hasWords says what a creature has of a feature, as its card and a rule
 * name it: "3 eyes", "no legs", "spots", "a hat", "no tail", "red", "round
 * body". A task that answers with a rule writes it in these words.
 */
export function hasWords(feature: Feature, value: FeatureValue): string {
  switch (feature) {
    case "body":
      return `${bodyWords[value as Body]} body`;
    case "color":
      return colors[value as ColorName].word;
    case "eyes":
      return many(value as number, "eye", "eyes");
    case "mouth":
      return mouthWords[value as Mouth];
    case "horns":
      return many(value as number, "horn", "horns");
    case "legs":
      return many(value as number, "leg", "legs");
    case "pattern":
      return patternWords[value as Pattern];
    case "hat":
      return value ? "a hat" : "no hat";
    case "tail":
      return value ? "a tail" : "no tail";
  }
}

/**
 * conditionWords names a condition: its value's words, or with not, its
 * opposite: "not red", "not 2 eyes", "legs" for not no legs, "a pattern"
 * for not plain, "no hat" for not a hat.
 */
export function conditionWords(c: Condition): string {
  if (!c.not) return hasWords(c.feature, c.is);
  if (c.feature === "hat" || c.feature === "tail") return hasWords(c.feature, !c.is);
  if ((c.feature === "legs" || c.feature === "horns") && c.is === 0) return c.feature;
  if (c.feature === "pattern" && c.is === "plain") return "a pattern";
  if (c.feature === "pattern" || c.feature === "mouth")
    return `no ${hasWords(c.feature, c.is).replace(/^an? /, "")}`;
  return `not ${hasWords(c.feature, c.is)}`;
}

/** The words of a feature's value said of every card at once: "is red", "has 2 eyes". */
function sharedWords(feature: Feature, value: FeatureValue): string {
  if (feature === "color") return `is ${colors[value as ColorName].word}`;
  if (feature === "body") return `is ${bodyWords[value as Body]}`;
  return `has ${hasWords(feature, value)}`;
}

// --- the check --------------------------------------------------------------------------------

function checkValue(feature: Feature, value: unknown, path: string, problems: Problems): void {
  const domain = domains[feature];
  if (feature === "hat" || feature === "tail") {
    if (typeof value !== "boolean") problems.push(`${path}: must be true or false`);
  } else if (feature === "eyes") int(value, path, problems, 1, 3);
  else if (feature === "horns") int(value, path, problems, 0, 3);
  else if (feature === "legs") int(value, path, problems, 0, 6);
  else if (feature === "color") {
    if (!isColor(value)) problems.push(`${path}: must be a colour: ${colorNames.join(", ")}`);
  } else oneOf(value, domain as readonly string[], path, problems);
}

/** checkCondition records what is wrong with a condition on a feature, at a path. */
export function checkCondition(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a condition, as {"feature": "eyes", "is": 3}`);
    return;
  }
  only(value, ["feature", "is", "not"], path, problems, "a condition");
  const before = problems.length;
  const feature = oneOf(value.feature, featureNames, `${path}.feature`, problems);
  if (problems.length > before) return;
  checkValue(feature, value.is, `${path}.is`, problems);
  if (value.not !== undefined && typeof value.not !== "boolean")
    problems.push(`${path}.not: must be true or false`);
}

const cardMembers = ["label", ...featureNames];

function checkCard(value: unknown, path: string, problems: Problems, labels: Set<string>): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a card, as {"color": "red", "eyes": 3}`);
    return;
  }
  if (value.label !== undefined) {
    const label = text(value.label, `${path}.label`, problems, 6);
    if (labels.has(label)) problems.push(`${path}.label: "${label}" names another card too`);
    labels.add(label);
  }
  if ("ask" in value) {
    only(value, ["ask", "label"], path, problems, "a card with a question mark");
    if (value.ask !== true) problems.push(`${path}.ask: must be true`);
    return;
  }
  only(value, cardMembers, path, problems, "a card");
  if (value.color === undefined) problems.push(`${path}.color: a creature has a colour`);
  for (const feature of featureNames)
    if (value[feature] !== undefined)
      checkValue(feature, value[feature], `${path}.${feature}`, problems);
  if (value.color === "black" && value.pattern !== undefined && value.pattern !== "plain")
    problems.push(
      `${path}.pattern: a black creature shows no ${value.pattern}; take another colour`,
    );
  if (value.hat === true && value.horns === 3)
    problems.push(`${path}.horns: a hat leaves room for 2 horns at most`);
}

function checkCards(scene: Obj, problems: Problems): void {
  const labels = new Set<string>();
  let asks = 0;
  let total = 0;
  const each = (cards: unknown[], path: string) => {
    cards.forEach((c, i) => {
      checkCard(c, `${path}[${i}]`, problems, labels);
      if (isObj(c) && "ask" in c) asks++;
    });
    total += cards.length;
  };
  if ((scene.cards === undefined) === (scene.groups === undefined)) {
    problems.push("cards: a scene of features has either cards or groups of cards");
    return;
  }
  if (scene.cards !== undefined) {
    const cards = list(scene.cards, "cards", problems, 1, mostCards);
    each(cards, "cards");
    if (scene.perRow !== undefined) int(scene.perRow, "perRow", problems, 1, 6);
    else if (cards.length > 6)
      problems.push(`perRow: ${cards.length} cards stand in rows; say how many in each, up to 6`);
  } else {
    if (scene.perRow !== undefined) problems.push("perRow: only loose cards stand in rows");
    list(scene.groups, "groups", problems, 1, mostGroups).forEach((g, i) => {
      const path = `groups[${i}]`;
      if (!isObj(g)) {
        problems.push(`${path}: must be a group with cards`);
        return;
      }
      only(g, ["title", "cards"], path, problems, "a group");
      if (g.title !== undefined) text(g.title, `${path}.title`, problems, 22);
      each(list(g.cards, `${path}.cards`, problems, 1, mostInGroup), `${path}.cards`);
    });
    if (total > 16) problems.push(`groups: ${total} cards in all, more than 16`);
  }
  if (asks > 1) problems.push(`cards: ${asks} cards show a question mark; one at most`);
}

// --- the layout -------------------------------------------------------------------------------

type Placed = { card: Card; x: number; y: number; path: string };
type Frame = { title?: string; x: number; y: number; w: number; h: number };
type Layout = {
  cards: Placed[];
  frames: Frame[];
  rules: { x: number; w: number }[];
  rulesY: number;
  width: number;
  height: number;
  cardH: number;
  above: number;
};

function cardsOf(scene: FeaturesScene): { card: Card; path: string }[] {
  if (scene.cards) return scene.cards.map((card, i) => ({ card, path: `cards[${i}]` }));
  return scene.groups!.flatMap((g, k) =>
    g.cards.map((card, i) => ({ card, path: `groups[${k}].cards[${i}]` })),
  );
}

const ruleH = 34;

function ruleWidth(c: Condition): number {
  return 38 + textWidth(hasWords(c.feature, c.is), 16) + 12;
}

/** layoutOf places the rules on top, then the cards in rows, or the groups in lines. */
function layoutOf(scene: FeaturesScene): Layout {
  const creatures = cardsOf(scene)
    .map((c) => c.card)
    .filter((c): c is Creature => !isAsk(c))
    .map((c) => extent(lookOf(c)));
  const above = Math.max(40, ...creatures.map((e) => e.above));
  const below = Math.max(30, ...creatures.map((e) => e.below));
  const labelled = cardsOf(scene).some((c) => c.card.label !== undefined);
  const cardH = 8 + above + below + (labelled ? 26 : 8);
  const rules: { x: number; w: number }[] = [];
  let x = 0;
  for (const r of scene.rules ?? []) {
    const w = ruleWidth(r);
    rules.push({ x, w });
    x += w + 10;
  }
  const rulesWidth = Math.max(0, x - 10);
  let y = scene.rules ? ruleH + 16 : 0;
  const placed: Placed[] = [];
  const frames: Frame[] = [];
  let width = rulesWidth;
  if (scene.cards) {
    const per = scene.perRow ?? scene.cards.length;
    scene.cards.forEach((card, i) => {
      const r = Math.floor(i / per);
      const c = i % per;
      placed.push({ card, x: c * (cardW + gap), y: y + r * (cardH + gap), path: `cards[${i}]` });
    });
    const across = Math.min(per, scene.cards.length);
    width = Math.max(width, across * cardW + (across - 1) * gap);
    y += Math.ceil(scene.cards.length / per) * (cardH + gap) - gap;
  } else {
    const titled = scene.groups!.some((g) => g.title !== undefined);
    const frameH = cardH + 20 + (titled ? 28 : 0);
    let lineX = 0;
    let lineY = y;
    scene.groups!.forEach((g, k) => {
      const inner = g.cards.length * cardW + (g.cards.length - 1) * gap;
      const titleW = g.title === undefined ? 0 : textWidth(g.title, 16) + 4;
      const w = Math.max(inner, titleW) + 20;
      if (lineX > 0 && lineX + w > widest) {
        lineX = 0;
        lineY += frameH + 14;
      }
      frames.push({
        ...(g.title === undefined ? {} : { title: g.title }),
        x: lineX,
        y: lineY,
        w,
        h: frameH,
      });
      const cx = lineX + 10 + (w - 20 - inner) / 2;
      g.cards.forEach((card, i) => {
        placed.push({
          card,
          x: cx + i * (cardW + gap),
          y: lineY + 10 + (titled ? 28 : 0),
          path: `groups[${k}].cards[${i}]`,
        });
      });
      lineX += w + 14;
      width = Math.max(width, lineX - 14);
    });
    y = lineY + frameH;
  }
  return { cards: placed, frames, rules, rulesY: 0, width, height: y, cardH, above };
}

function drawCard(pen: Pen, p: Placed, layout: Layout): void {
  const { card, x, y } = p;
  const ask = isAsk(card);
  pen.el("rect", {
    x,
    y,
    width: cardW,
    height: layout.cardH,
    rx: 12,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": ask ? "7 5" : undefined,
    class: "card",
  });
  const labelled = card.label !== undefined;
  if (ask) {
    const mid = y + 8 + layout.above;
    pen.text(x + cardW / 2, mid, "?", { size: 40 });
  } else {
    pen.add('<g class="creature">');
    drawCreature(pen, lookOf(card), x + cardW / 2, y + 8 + layout.above);
    pen.add("</g>");
  }
  if (labelled) pen.text(x + cardW / 2, y + layout.cardH - 15, card.label!, { size: 17 });
}

function drawRule(pen: Pen, c: Condition, x: number, y: number, w: number): void {
  pen.el("rect", {
    x,
    y,
    width: w,
    height: ruleH,
    rx: ruleH / 2,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
    class: "rule",
  });
  drawMark(pen, !c.not, x + 18, y + ruleH / 2);
  pen.text(x + 34, y + ruleH / 2, hasWords(c.feature, c.is), { size: 16, anchor: "start" });
}

// --- the words --------------------------------------------------------------------------------

function nameOf(card: Card, at: number): string {
  return card.label ?? `card ${at + 1}`;
}

function sayCards(scene: FeaturesScene): string[] {
  const all = cardsOf(scene).map((c) => c.card);
  const looks = all.filter((c): c is Creature => !isAsk(c)).map(lookOf);
  const shared = featureNames.filter(
    (f) => looks.length > 0 && looks.every((l) => l[f] === looks[0]![f]),
  );
  const varying = featureNames.filter((f) => !shared.includes(f));
  const out: string[] = [];
  if (shared.length > 0 && looks.length > 1) {
    const is = shared.filter((f) => f === "color" || f === "body");
    const has = shared.filter((f) => f !== "color" && f !== "body");
    const said = [
      ...is.map((f) => sharedWords(f, looks[0]![f])),
      ...(has.length > 0 ? [`has ${listOf(has.map((f) => hasWords(f, looks[0]![f])))}`] : []),
    ];
    out.push(`Every creature ${listOf(said)}.`);
  }
  const one = (card: Card, at: number) => {
    if (isAsk(card)) return `${nameOf(card, at)}: a card with a question mark`;
    const look = lookOf(card);
    const adjectives = [
      ...(varying.includes("color") || looks.length === 1 ? [colors[look.color].word] : []),
      ...(varying.includes("body") || looks.length === 1 ? [bodyWords[look.body]] : []),
    ];
    const withs = (looks.length === 1 ? featureNames : varying)
      .filter((f) => f !== "color" && f !== "body")
      .map((f) => hasWords(f, look[f]));
    const what = article([...adjectives, "creature"].join(" "));
    return `${nameOf(card, at)}: ${what}${withs.length > 0 ? ` with ${listOf(withs)}` : ""}`;
  };
  if (scene.cards) {
    const per = scene.perRow ?? scene.cards.length;
    const rows = Math.ceil(scene.cards.length / per);
    const named = scene.cards.map(one);
    if (rows === 1) out.push(`From left to right: ${named.join("; ")}.`);
    else
      for (let r = 0; r < rows; r++)
        out.push(
          `Row ${r + 1} from the top, from the left: ${named.slice(r * per, (r + 1) * per).join("; ")}.`,
        );
    return out;
  }
  let at = 0;
  scene.groups!.forEach((g, k) => {
    const named = g.cards.map((c) => one(c, at++));
    const title = g.title === undefined ? `Group ${k + 1}` : `The group "${g.title}"`;
    out.push(`${title}, from the left: ${named.join("; ")}.`);
  });
  return out;
}

export const features: Kind = {
  kind: "features",
  members: ["kind", "cards", "perRow", "groups", "rules"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    checkCards(scene, problems);
    if (scene.rules !== undefined)
      list(scene.rules, "rules", problems, 1, mostRules).forEach((r, i) => {
        checkCondition(r, `rules[${i}]`, problems);
      });
    if (problems.length > 0) return;
    const layout = layoutOf(scene as unknown as FeaturesScene);
    if (layout.width > widest)
      problems.push(
        scene.rules !== undefined &&
          layout.rules.length > 0 &&
          layout.width === Math.max(0, ...layout.rules.map((r) => r.x + r.w))
          ? `rules: the rules are ${Math.round(layout.width)} px across, more than ${widest}; give fewer`
          : `perRow: the cards are ${Math.round(layout.width)} px across, more than ${widest}`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as FeaturesScene;
    const layout = layoutOf(s);
    const x0 = margin + 2;
    const y0 = margin + 2;
    (s.rules ?? []).forEach((r, i) => {
      const at = layout.rules[i]!;
      drawRule(pen, r, x0 + at.x, y0, at.w);
    });
    for (const f of layout.frames) {
      pen.el("rect", {
        x: x0 + f.x,
        y: y0 + f.y,
        width: f.w,
        height: f.h,
        rx: 14,
        fill: "none",
        stroke: faint,
        "stroke-width": 2.5,
        class: "group",
      });
      if (f.title !== undefined)
        pen.text(x0 + f.x + 12, y0 + f.y + 19, f.title, { size: 16, anchor: "start" });
    }
    for (const p of layout.cards) drawCard(pen, { ...p, x: x0 + p.x, y: y0 + p.y }, layout);
    return { width: layout.width + 2 * x0, height: layout.height + 2 * y0 };
  },
  describe(scene: Obj) {
    const s = scene as unknown as FeaturesScene;
    const k = cardsOf(s).length;
    let head: string;
    if (s.cards) {
      const per = s.perRow ?? k;
      const rows = Math.ceil(k / per);
      head =
        rows === 1
          ? `${k === 1 ? "A card" : `${k} cards`} of creatures in a row.`
          : `${k} cards of creatures in ${rows} rows of ${per}${k % per === 0 ? "" : ", the last row shorter"}.`;
    } else
      head = `${k} cards of creatures in ${s.groups!.length === 1 ? "a group" : `${s.groups!.length} groups`}, each in a frame${s.groups!.some((g) => g.title) ? " with its title" : ""}.`;
    const rules = s.rules
      ? [
          `${s.rules.length === 1 ? "A rule" : `${s.rules.length} rules`} above them, a tick for a feature to have and a cross for one not to have: ${s.rules
            .map((r) => `${r.not ? "a cross" : "a tick"} by ${hasWords(r.feature, r.is)}`)
            .join("; ")}.`,
        ]
      : [];
    return [head, ...rules, ...sayCards(s)].join(" ");
  },
};
