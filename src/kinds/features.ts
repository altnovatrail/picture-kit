import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Lang, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { adjective, colorsRu, counted, listRu, type Noun, noun } from "../ru.ts";
import {
  type ColorName,
  colorNames,
  colors,
  faint,
  ink,
  isColor,
  outline,
  soft,
} from "../style.ts";
import { n } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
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
 * keep, or a cross, to avoid. Or under the cards stands a tree of questions,
 * each about one feature, whose answers, yes or no, lead each creature down
 * to a box. Every eye, horn and leg is drawn apart from the others, so that
 * it can be counted.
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
/** A question of a tree, about one feature: a creature that has it goes on to yes, else to no. */
export type Branch = { feature: Feature; is: FeatureValue; yes: TreeNode; no: TreeNode };
/** The end of a way down a tree: a box with a label. */
export type Box = { box: string };
export type TreeNode = Branch | Box;
export type FeaturesScene = {
  kind: "features";
  cards?: Card[];
  perRow?: number;
  groups?: Group[];
  rules?: Condition[];
  tree?: TreeNode;
};

const mostCards = 12;
const mostInGroup = 5;
const mostGroups = 4;
const mostRules = 4;
const mostQuestions = 5;
const deepest = 3;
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

/** keeps tells whether a creature keeps a condition. */
export function keeps(look: Look, c: Condition): boolean {
  return (look[c.feature] === c.is) !== (c.not === true);
}

export function isBox(node: TreeNode): node is Box {
  return "box" in node;
}

/** boxOf is the label of the box a creature reaches down a tree. */
export function boxOf(node: TreeNode, look: Look): string {
  while (!isBox(node)) node = keeps(look, node) ? node.yes : node.no;
  return node.box;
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

// The words in Russian. What a creature has is said after "у него" — "у него 2 глаза, улыбка и
// нет хвоста" —, in the nominative or, for what it lacks, after "нет"; a hat or a tail it has
// after "есть", so that "нет шляпы и есть хвост" never reads as lacking both. A card, a rule and a
// question of a tree name a feature in the same words.

const bodyRu: Record<Body, string> = {
  round: "круглый",
  oval: "овальный",
  square: "квадратный",
  triangle: "треугольный",
};
const mouthRu: Record<Mouth, string> = {
  smile: "улыбка",
  sad: "грустный рот",
  open: "открытый рот",
};
const patternRu: Record<Pattern, string> = {
  plain: "нет узора",
  spots: "пятна",
  stripes: "полоски",
};
const eyeRu = noun("m", "глаз", "глаза", "глаз", "глаза");
const hornRu = noun("m", "рог", "рога", "рогов", "рога");
const legRu = noun("f", "нога", "ноги", "ног", "ноги");
const cardRu = noun("f", "карточка", "карточки", "карточек", "карточки");
const ruleRu = noun("n", "правило", "правила", "правил", "правила");

function manyRu(k: number, of: Noun): string {
  return k === 0 ? `нет ${of.many}` : counted(k, of);
}

/** hasRu says what a creature has of a feature: "3 глаза", "нет ног", "пятна", "есть шляпа", "красный цвет". */
export function hasRu(feature: Feature, value: FeatureValue): string {
  switch (feature) {
    case "body":
      return `${adjective(bodyRu[value as Body]).n} тело`;
    case "color":
      return `${colorsRu[value as ColorName].m} цвет`;
    case "eyes":
      return manyRu(value as number, eyeRu);
    case "mouth":
      return mouthRu[value as Mouth];
    case "horns":
      return manyRu(value as number, hornRu);
    case "legs":
      return manyRu(value as number, legRu);
    case "pattern":
      return patternRu[value as Pattern];
    case "hat":
      return value ? "есть шляпа" : "нет шляпы";
    case "tail":
      return value ? "есть хвост" : "нет хвоста";
  }
}

/** hasIn says what a creature has of a feature in a language. */
function hasIn(lang: Lang, feature: Feature, value: FeatureValue): string {
  return lang === "ru" ? hasRu(feature, value) : hasWords(feature, value);
}

/** The word of a colour or a body said of a creature: "red", "triangular". */
function isWord(feature: "color" | "body", value: FeatureValue): string {
  return feature === "color" ? colors[value as ColorName].word : bodyWords[value as Body];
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

/**
 * checkTree records what is wrong with a node of a tree at a path, and
 * counts its questions; depth is how many questions stand above it.
 */
function checkTree(
  value: unknown,
  path: string,
  problems: Problems,
  depth: number,
  count: { questions: number; asked: Set<string> },
): void {
  if (!isObj(value)) {
    problems.push(
      `${path}: must be a question, as {"feature": "eyes", "is": 3, "yes": …, "no": …}, or a box, as {"box": "A"}`,
    );
    return;
  }
  if ("box" in value) {
    only(value, ["box"], path, problems, "a box");
    text(value.box, `${path}.box`, problems, 6);
    if (depth === 0) problems.push(`${path}: a tree starts with a question`);
    return;
  }
  only(value, ["feature", "is", "yes", "no"], path, problems, "a question of a tree");
  if (depth === deepest) {
    problems.push(`${path}: a way down the tree asks ${deepest} questions at most; put a box here`);
    return;
  }
  count.questions++;
  const before = problems.length;
  const feature = oneOf(value.feature, featureNames, `${path}.feature`, problems);
  if (problems.length === before) checkValue(feature, value.is, `${path}.is`, problems);
  if (problems.length === before) {
    const words = questionWords(value as Branch);
    if (count.asked.has(words))
      problems.push(`${path}: another question of the tree asks "${words}" too; ask each once`);
    count.asked.add(words);
  }
  checkTree(value.yes, `${path}.yes`, problems, depth + 1, count);
  checkTree(value.no, `${path}.no`, problems, depth + 1, count);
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
  if (scene.tree !== undefined) {
    if (scene.cards === undefined) problems.push("tree: a tree sorts loose cards, not groups");
    if (scene.rules !== undefined)
      problems.push("rules: a tree asks its own questions; leave out the rules");
    if (asks > 0) problems.push("tree: a tree sorts creatures, and a card shows a question mark");
    const count = { questions: 0, asked: new Set<string>() };
    checkTree(scene.tree, "tree", problems, 0, count);
    if (count.questions > mostQuestions)
      problems.push(`tree: ${count.questions} questions, more than ${mostQuestions}`);
  }
}

// --- the layout -------------------------------------------------------------------------------

type Placed = { card: Card; x: number; y: number };
type Frame = { title?: string; x: number; y: number; w: number; h: number };
/** A node of a tree where it is drawn, its top middle, and where its yes and no are. */
type Spot = { node: TreeNode; x: number; y: number; yes?: Spot; no?: Spot };
type Layout = {
  cards: Placed[];
  frames: Frame[];
  rules: { x: number; w: number }[];
  tree: Spot[];
  width: number;
  height: number;
  cardH: number;
  above: number;
};

/** cardsOf lists every card, the loose ones or those of each group in turn. */
function cardsOf(scene: FeaturesScene): Card[] {
  return scene.cards ?? scene.groups!.flatMap((g) => g.cards);
}

const ruleH = 34;
const slot = 96;
const chipH = 32;
const step = 82;
const boxH = 40;
const treeGap = 28;

/** questionWords is what a question of a tree asks: "3 eyes?", "A hat?", "Red?". */
export function questionWords(b: Branch): string {
  return `${capital(hasWords(b.feature, b.is))}?`;
}

/** questionIn is a question of a tree in a language: "3 глаза?", "Шляпа?", "Красный цвет?". */
function questionIn(lang: Lang, b: Branch): string {
  return lang === "ru" ? `${capital(hasRu(b.feature, b.is))}?` : questionWords(b);
}

/** The words of the ways down a tree, as drawn by them. */
const waysRu = { yes: "да", no: "нет" } as const;

function chipWidth(b: Branch, tongue: Tongue): number {
  return textWidth(questionIn(tongue.lang, b), 15) + 26;
}

function boxWidth(b: Box, tongue: Tongue): number {
  return Math.max(52, textWidth(tongue.own(b.box), 17) + 24);
}

/**
 * spotsOf places a tree from its top down: each box in a slot of its own,
 * left to right, and each question over the middle of its yes and its no.
 */
function spotsOf(tree: TreeNode): { spots: Spot[]; width: number; height: number } {
  const spots: Spot[] = [];
  let boxes = 0;
  let lowest = 0;
  const place = (node: TreeNode, depth: number): Spot => {
    const y = depth * step;
    lowest = Math.max(lowest, y + (isBox(node) ? boxH : chipH));
    if (isBox(node)) {
      const spot = { node, x: boxes * slot + slot / 2, y };
      boxes++;
      spots.push(spot);
      return spot;
    }
    const yes = place(node.yes, depth + 1);
    const no = place(node.no, depth + 1);
    const spot = { node, x: (yes.x + no.x) / 2, y, yes, no };
    spots.push(spot);
    return spot;
  };
  place(tree, 0);
  return { spots, width: boxes * slot, height: lowest };
}

/**
 * rulesTooWide says that the rules, side by side, are wider than the picture in a language: check
 * refuses it in English, and a picture drawn in Russian, whose words are longer, is refused then.
 */
function rulesTooWide(rules: readonly Condition[], lang: Lang): string | undefined {
  const across = rules.reduce((w, r) => w + ruleWidth(r, lang) + 10, -10);
  if (across <= widest) return undefined;
  return `rules: the rules are ${Math.round(across)} px across${lang === "en" ? "" : " in Russian"}, more than ${widest}; give fewer`;
}

function ruleWidth(c: Condition, lang: Lang): number {
  return 38 + textWidth(hasIn(lang, c.feature, c.is), 16) + 12;
}

/** layoutOf places the rules on top, then the cards in rows, or the groups in lines. */
function layoutOf(scene: FeaturesScene, tongue: Tongue): Layout {
  const creatures = cardsOf(scene)
    .filter((c): c is Creature => !isAsk(c))
    .map((c) => extent(lookOf(c)));
  const above = Math.max(40, ...creatures.map((e) => e.above));
  const below = Math.max(30, ...creatures.map((e) => e.below));
  const labelled = cardsOf(scene).some((c) => c.label !== undefined);
  const cardH = 8 + above + below + (labelled ? 26 : 8);
  const rules: { x: number; w: number }[] = [];
  let x = 0;
  for (const r of scene.rules ?? []) {
    const w = ruleWidth(r, tongue.lang);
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
      placed.push({ card, x: c * (cardW + gap), y: y + r * (cardH + gap) });
    });
    const across = Math.min(per, scene.cards.length);
    width = Math.max(width, across * cardW + (across - 1) * gap);
    y += Math.ceil(scene.cards.length / per) * (cardH + gap) - gap;
  } else {
    const titled = scene.groups!.some((g) => g.title !== undefined);
    const frameH = cardH + 20 + (titled ? 28 : 0);
    let lineX = 0;
    let lineY = y;
    for (const g of scene.groups!) {
      const inner = g.cards.length * cardW + (g.cards.length - 1) * gap;
      const titleW = g.title === undefined ? 0 : textWidth(tongue.own(g.title), 16) + 4;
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
        });
      });
      lineX += w + 14;
      width = Math.max(width, lineX - 14);
    }
    y = lineY + frameH;
  }
  if (!scene.tree)
    return { cards: placed, frames, rules, tree: [], width, height: y, cardH, above };
  const tree = spotsOf(scene.tree);
  const across = Math.max(width, tree.width);
  const shift = (across - width) / 2;
  const top = y + treeGap;
  const left = (across - tree.width) / 2;
  for (const spot of tree.spots) {
    spot.x += left;
    spot.y += top;
  }
  return {
    cards: placed.map((p) => ({ ...p, x: p.x + shift })),
    frames,
    rules,
    tree: tree.spots,
    width: across,
    height: top + tree.height,
    cardH,
    above,
  };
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
  if (labelled)
    pen.text(x + cardW / 2, y + layout.cardH - 15, pen.tongue.own(card.label!), { size: 17 });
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
  pen.text(x + 34, y + ruleH / 2, hasIn(pen.tongue.lang, c.feature, c.is), {
    size: 16,
    anchor: "start",
  });
}

/** drawTree draws the lines of a tree with their yes and no, then its questions and boxes. */
function drawTree(pen: Pen, spots: readonly Spot[], x0: number, y0: number): void {
  for (const spot of spots)
    for (const [way, to] of [
      ["yes", spot.yes],
      ["no", spot.no],
    ] as const) {
      if (!to) continue;
      const x1 = x0 + spot.x;
      const y1 = y0 + spot.y + chipH;
      const x2 = x0 + to.x;
      const y2 = y0 + to.y;
      const bend = y1 + 12;
      pen.el("path", {
        d: `M${n(x1)} ${n(y1)}V${n(bend)}H${n(x2)}V${n(y2)}`,
        fill: "none",
        stroke: ink,
        "stroke-width": 2,
        "stroke-linejoin": "round",
        class: "way",
      });
      const my = (bend + y2) / 2;
      const word = pen.tongue.lang === "ru" ? waysRu[way] : way;
      const w = textWidth(word, 14) + 8;
      pen.el("rect", { x: x2 - w / 2, y: my - 10, width: w, height: 20, rx: 4, fill: "#ffffff" });
      pen.text(x2, my, word, {
        size: 14,
        weight: 600,
        fill: way === "yes" ? colors.green.dark : colors.red.dark,
      });
    }
  for (const spot of spots) {
    const x = x0 + spot.x;
    const y = y0 + spot.y;
    const node = spot.node;
    if (isBox(node)) {
      const w = boxWidth(node, pen.tongue);
      pen.el("rect", {
        x: x - w / 2,
        y,
        width: w,
        height: boxH,
        rx: 6,
        fill: soft,
        stroke: ink,
        "stroke-width": outline,
        class: "box",
      });
      pen.text(x, y + boxH / 2, pen.tongue.own(node.box), { size: 17, weight: 600 });
      continue;
    }
    const w = chipWidth(node, pen.tongue);
    pen.el("rect", {
      x: x - w / 2,
      y,
      width: w,
      height: chipH,
      rx: chipH / 2,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      class: "question",
    });
    pen.text(x, y + chipH / 2, questionIn(pen.tongue.lang, node), { size: 15 });
  }
}

// --- the words --------------------------------------------------------------------------------

/**
 * sayTree words a tree question by question, from the top: "3 eyes?": yes
 * leads to "A hat?", no to box C. Each question is asked once in a tree, so
 * its words name it.
 */
function sayTree(tree: Branch): string[] {
  const to = (node: TreeNode) => (isBox(node) ? `box ${node.box}` : `"${questionWords(node)}"`);
  const out: string[] = [];
  const todo: Branch[] = [tree];
  for (let i = 0; i < todo.length; i++) {
    const b = todo[i]!;
    out.push(`"${questionWords(b)}": yes leads to ${to(b.yes)}, no to ${to(b.no)}.`);
    for (const next of [b.yes, b.no]) if (!isBox(next)) todo.push(next);
  }
  return out;
}

function nameOf(card: Card, at: number): string {
  return card.label ?? `card ${at + 1}`;
}

function sayCards(scene: FeaturesScene): string[] {
  const all = cardsOf(scene);
  const looks = all.filter((c): c is Creature => !isAsk(c)).map((c) => lookOf(c));
  const shared = featureNames.filter(
    (f) => looks.length > 0 && looks.every((l) => l[f] === looks[0]![f]),
  );
  const varying = featureNames.filter((f) => !shared.includes(f));
  const out: string[] = [];
  if (shared.length > 0 && looks.length > 1) {
    const is = (["color", "body"] as const).flatMap((f) =>
      shared.includes(f) ? [isWord(f, looks[0]![f])] : [],
    );
    const has = shared.flatMap((f) =>
      f === "color" || f === "body" ? [] : [hasWords(f, looks[0]![f])],
    );
    const isPart = is.length > 0 ? `is ${listOf(is)}` : "";
    const hasPart = has.length > 0 ? `has ${listOf(has)}` : "";
    out.push(`Every creature ${[isPart, hasPart].filter((p) => p).join("; each ")}.`);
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
    const named = scene.cards.map((c, i) => one(c, i));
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

function sayTreeRu(tree: Branch, tongue: Tongue): string[] {
  const to = (node: TreeNode) =>
    isBox(node) ? `к коробке ${tongue.own(node.box)}` : `к «${questionIn("ru", node)}»`;
  const out: string[] = [];
  const todo: Branch[] = [tree];
  for (let i = 0; i < todo.length; i++) {
    const b = todo[i]!;
    out.push(`«${questionIn("ru", b)}»: «да» ведёт ${to(b.yes)}, «нет» — ${to(b.no)}.`);
    for (const next of [b.yes, b.no]) if (!isBox(next)) todo.push(next);
  }
  return out;
}

function sayCardsRu(scene: FeaturesScene, tongue: Tongue): string[] {
  const all = cardsOf(scene);
  const looks = all.filter((c): c is Creature => !isAsk(c)).map((c) => lookOf(c));
  const shared = featureNames.filter(
    (f) => looks.length > 0 && looks.every((l) => l[f] === looks[0]![f]),
  );
  const varying = featureNames.filter((f) => !shared.includes(f));
  const out: string[] = [];
  if (shared.length > 0 && looks.length > 1) {
    const first = looks[0]!;
    const is = [
      ...(shared.includes("color") ? [colorsRu[first.color].pl] : []),
      ...(shared.includes("body") ? [adjective(bodyRu[first.body]).pl] : []),
    ];
    const has = shared.flatMap((f) => (f === "color" || f === "body" ? [] : [hasRu(f, first[f])]));
    if (is.length > 0)
      out.push(`Все существа ${listRu(is)}${has.length > 0 ? `; у каждого ${listRu(has)}` : ""}.`);
    else out.push(`У каждого существа ${listRu(has)}.`);
  }
  const name = (card: Card, at: number) =>
    card.label === undefined ? `карточка ${at + 1}` : tongue.own(card.label);
  const one = (card: Card, at: number) => {
    if (isAsk(card)) return `${name(card, at)}: карточка со знаком вопроса`;
    const look = lookOf(card);
    const adjectives = [
      ...(varying.includes("color") || looks.length === 1 ? [colorsRu[look.color].n] : []),
      ...(varying.includes("body") || looks.length === 1 ? [adjective(bodyRu[look.body]).n] : []),
    ];
    const has = (looks.length === 1 ? featureNames : varying)
      .filter((f) => f !== "color" && f !== "body")
      .map((f) => hasRu(f, look[f]));
    const what = [...adjectives, "существо"].join(" ");
    return `${name(card, at)}: ${what}${has.length > 0 ? `, у него ${listRu(has)}` : ""}`;
  };
  if (scene.cards) {
    const per = scene.perRow ?? scene.cards.length;
    const rows = Math.ceil(scene.cards.length / per);
    const named = scene.cards.map((c, i) => one(c, i));
    if (rows === 1) out.push(`Слева направо: ${named.join("; ")}.`);
    else
      for (let r = 0; r < rows; r++)
        out.push(
          `Ряд ${r + 1} сверху, слева направо: ${named.slice(r * per, (r + 1) * per).join("; ")}.`,
        );
    return out;
  }
  let at = 0;
  scene.groups!.forEach((g, k) => {
    const named = g.cards.map((c) => one(c, at++));
    const title = g.title === undefined ? `Группа ${k + 1}` : `Группа «${tongue.own(g.title)}»`;
    out.push(`${title}, слева направо: ${named.join("; ")}.`);
  });
  return out;
}

function describeRu(s: FeaturesScene, tongue: Tongue): string {
  const k = cardsOf(s).length;
  const some = k === 1 ? "Карточка с существом" : `${counted(k, cardRu)} с существами`;
  let head: string;
  if (s.cards) {
    const per = s.perRow ?? k;
    const rows = Math.ceil(k / per);
    head =
      rows === 1
        ? `${some}${k === 1 ? "" : " в ряд"}.`
        : `${some} в ${rows} рядах по ${per}${k % per === 0 ? "" : ", последний ряд короче"}.`;
  } else {
    const g = s.groups!.length;
    const titled = s.groups!.some((group) => group.title) ? " со своим названием" : "";
    head = `${some} в ${g === 1 ? "одной группе, в рамке" : `${g} группах, каждая в рамке`}${titled}.`;
  }
  const rules = s.rules
    ? [
        `Над ${k === 1 ? "карточкой" : "карточками"} ${s.rules.length === 1 ? "правило" : counted(s.rules.length, ruleRu)}: галочка — признак, который должен быть, крестик — признак, которого быть не должно; ${s.rules
          .map((r) => `${r.not ? "крестик" : "галочка"} у слов «${hasRu(r.feature, r.is)}»`)
          .join("; ")}.`,
      ]
    : [];
  const tree = s.tree
    ? [
        "Под карточками дерево вопросов раскладывает существ по коробкам: существо начинает с верхнего вопроса и по своему ответу на каждый вопрос идёт по «да» или по «нет» вниз, до коробки.",
        ...sayTreeRu(s.tree as Branch, tongue),
      ]
    : [];
  return [head, ...rules, ...sayCardsRu(s, tongue), ...tree].join(" ");
}

export const features: Kind = {
  kind: "features",
  members: ["kind", "cards", "perRow", "groups", "rules", "tree"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    checkCards(scene, problems);
    if (scene.rules !== undefined)
      list(scene.rules, "rules", problems, 1, mostRules).forEach((r, i) => {
        checkCondition(r, `rules[${i}]`, problems);
      });
    if (problems.length > 0) return;
    // Six cards in a row, a group of five with its title and a tree of six boxes all fit; only
    // the rules, side by side, may not.
    const problem = rulesTooWide((scene.rules ?? []) as Condition[], "en");
    if (problem) problems.push(problem);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as FeaturesScene;
    const tooWide = rulesTooWide(s.rules ?? [], pen.tongue.lang);
    if (tooWide) throw new SceneError([tooWide]);
    const layout = layoutOf(s, pen.tongue);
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
        pen.text(x0 + f.x + 12, y0 + f.y + 19, pen.tongue.own(f.title), {
          size: 16,
          anchor: "start",
        });
    }
    for (const p of layout.cards) drawCard(pen, { ...p, x: x0 + p.x, y: y0 + p.y }, layout);
    drawTree(pen, layout.tree, x0, y0);
    return { width: layout.width + 2 * x0, height: layout.height + 2 * y0 };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as FeaturesScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const k = cardsOf(s).length;
    const some = k === 1 ? "A card with a creature" : `${k} cards of creatures`;
    let head: string;
    if (s.cards) {
      const per = s.perRow ?? k;
      const rows = Math.ceil(k / per);
      head =
        rows === 1
          ? `${some}${k === 1 ? "" : " in a row"}.`
          : `${k} cards of creatures in ${rows} rows of ${per}${k % per === 0 ? "" : ", the last row shorter"}.`;
    } else {
      const g = s.groups!.length;
      const titled = s.groups!.some((group) => group.title) ? " with its title" : "";
      head = `${some} in ${g === 1 ? "a group, in a frame" : `${g} groups, each in a frame`}${titled}.`;
    }
    const rules = s.rules
      ? [
          `${s.rules.length === 1 ? "A rule" : `${s.rules.length} rules`} above ${k === 1 ? "it" : "them"}, a tick for a feature to have and a cross for one not to have: ${s.rules
            .map((r) => `${r.not ? "a cross" : "a tick"} by ${hasWords(r.feature, r.is)}`)
            .join("; ")}.`,
        ]
      : [];
    const tree = s.tree
      ? [
          `Under the cards, a tree of questions sorts the creatures into boxes: a creature starts at the question at the top and follows "yes" or "no" by its answer to each question, down to a box.`,
          ...sayTree(s.tree as Branch),
        ]
      : [];
    return [head, ...rules, ...sayCards(s), ...tree].join(" ");
  },
};
