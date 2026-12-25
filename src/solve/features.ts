import {
  boxOf,
  type Card,
  type Condition,
  type Creature,
  checkCondition,
  conditionWords,
  domains,
  type Feature,
  type FeaturesScene,
  type FeatureValue,
  featureNames,
  isAsk,
  isBox,
  keeps,
  lookOf,
  type TreeNode,
} from "../kinds/features.ts";
import type { Look } from "../kinds/features-parts.ts";
import { int, isObj, list, oneOf, only, type Problems, text } from "../read.ts";
import { colors } from "../style.ts";
import { alike, choicesOf } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions of feature cards: creatures whose features — body, colour,
 * eyes, mouth, horns, legs, pattern, hat, tail — a child counts and names. A
 * condition is a feature and a value, {"feature": "eyes", "is": 3}, or with
 * not, any other value. A card is named by its label, or by its place among
 * the cards from 0; an answer that is a card is its label, so every card it
 * may be has one. A card with a question mark is no creature: only the
 * questions of the "?" read a scene that holds one.
 *
 * Of the loose cards and the scene's rules, each a tick to keep or a cross
 * to avoid:
 *
 * - `fits-rules`: which card keeps every rule, a text, its label.
 * - `count-fit`: how many cards keep every rule, a number.
 *
 * Of the loose cards, with no rules drawn:
 *
 * - `how-many`: how many cards keep every condition of `with`, one to three,
 *   or with `either`, at least one of them, or with `exactly`, 1 to as many
 *   as `with` holds, just so many of them, whichever they are, a number.
 *   `exactly` goes without `either`, and then `with` holds no condition twice.
 * - `every`: whether every card that keeps every condition of `with`, one or
 *   two, also keeps `has`, a truth; when no card keeps `with` it has no
 *   answer.
 * - `odd-one-out`: the card that differs from all the others in a feature
 *   that the others share, a text, its label; when cards differ so in
 *   different features, it cannot be told.
 *
 * Of groups, each in its frame: the group `yes`, the creatures that have a
 * name ("These are Zogs"), and the group `no`, those that do not, each named
 * by its title or its place. A rule is one condition, or when no condition
 * tells the two groups apart, two conditions on two features joined by and;
 * a rule fits when every creature of yes keeps it and none of no does.
 *
 * - `rule-of`: the rule that fits, a text in the words of the rules: "2
 *   horns", "not red", "spots and 3 legs"; when two rules fit, it cannot be
 *   told.
 * - `belongs`: which creature has the name too, among the group `from` —
 *   a text, its label — or among the task's picture options, each a scene of
 *   one creature — a letter. The creature is the one that keeps a rule that
 *   fits; a rule that fits none of them, or more than one, is set aside,
 *   since one of them is meant, and when the rules left pick different ones,
 *   it cannot be told.
 *
 * Of the card with a question mark among loose cards: in one row, a feature
 * follows a part of 1 to 4 cards that repeats, which the row shows whole
 * once and then again but for one card; in rows of the same length that
 * fill a grid, a feature is the same along each row or each column, or
 * every row (every column) holds the same values, each once. A rule the
 * other cards agree with tells the value; when two rules hold, they tell the
 * same one, since a grid with one gap fills one way only so that both hold.
 *
 * - `feature-of-ask`: what the creature at the "?" has of `feature`: a
 *   number of eyes, horns or legs; whether it has a hat or a tail, a truth;
 *   or a text, its colour ("grey"), its body ("triangular"), its mouth ("a
 *   smile") or its pattern ("spots", "no pattern").
 * - `which-ask`: which of the task's picture options, each a scene of one
 *   creature, goes at the "?": the letter of the one that has every value
 *   the rules tell.
 *
 * Of the tree of questions under the loose cards:
 *
 * - `box-of`: which box the creature `card` goes down the tree to, a text,
 *   the box's label.
 * - `count-in-box`: how many creatures go down the tree to a box labelled
 *   `box`, a number.
 *
 * Of loose cards that children drew, one card each, and each card by one
 * child: the givens name the `children`, as many as the cards, and give
 * `clues`, one to four, each `{"who", "has"}` — the child's card keeps the
 * condition — or `{"who", "not"}` — it does not. Every way to give the
 * cards to the children that keeps every clue is tried, at most 720:
 *
 * - `whose`: which child drew the card `of`, by its label or place, a
 *   text, the child's name.
 * - `what-of`: which card the child `of` drew, a text, its label.
 *
 * When the ways that keep the clues answer differently, it cannot be told.
 *
 * The rules of groups are sought among every condition on one feature, 74 of
 * them, and then every two conditions on two features, 2 276: 2 350 rules at
 * most; a rule of three conditions is not sought.
 */
export type FeaturesQuestion =
  | { ask: "fits-rules" }
  | { ask: "count-fit" }
  | { ask: "odd-one-out" }
  | { ask: "which-ask" }
  | { ask: "how-many"; with: Condition[]; either?: boolean; exactly?: number }
  | { ask: "every"; with: Condition[]; has: Condition }
  | { ask: "rule-of"; yes: number | string; no: number | string }
  | { ask: "belongs"; yes: number | string; no: number | string; from?: number | string }
  | { ask: "feature-of-ask"; feature: Feature }
  | { ask: "box-of"; card: number | string }
  | { ask: "count-in-box"; box: string }
  | { ask: "whose"; of: number | string }
  | { ask: "what-of"; of: string };

/** A clue of who drew what: the child's card keeps the condition of has, or not that of not. */
export type Clue = { who: string; has?: Condition; not?: Condition };

/** The givens of whose and what-of: the children who drew the cards, and the clues. */
export type FeaturesGivens = { children: string[]; clues: Clue[] };

const members = {
  "fits-rules": [],
  "count-fit": [],
  "how-many": ["with", "either", "exactly"],
  every: ["with", "has"],
  "odd-one-out": [],
  "rule-of": ["yes", "no"],
  belongs: ["yes", "no", "from"],
  "feature-of-ask": ["feature"],
  "which-ask": [],
  "box-of": ["card"],
  "count-in-box": ["box"],
  whose: ["of"],
  "what-of": ["of"],
} as const;
type Ask = keyof typeof members;

/** What each ask reads of a scene: loose cards or groups, and whether rules, a tree or a "?" must stand. */
const needs: Record<Ask, { groups?: true; rules?: true; tree?: true; askCard?: true }> = {
  "fits-rules": { rules: true },
  "count-fit": { rules: true },
  "how-many": {},
  every: {},
  "odd-one-out": {},
  "rule-of": { groups: true },
  belongs: { groups: true },
  "feature-of-ask": { askCard: true },
  "which-ask": { askCard: true },
  "box-of": { tree: true },
  "count-in-box": { tree: true },
  whose: {},
  "what-of": {},
};

/** The asks of the children who drew the cards, which alone take givens. */
const drawn = (ask: Ask) => ask === "whose" || ask === "what-of";
const mostChildren = 6;
const mostClues = 4;

/** answerOf is the answer a feature's value gives, as the questions above name it. */
export function answerOf(feature: Feature, value: FeatureValue): Value {
  if (typeof value === "number") return { number: value };
  if (typeof value === "boolean") return { truth: value };
  if (feature === "color") return { text: colors[value as keyof typeof colors].word };
  if (feature === "body") return { text: value === "triangle" ? "triangular" : value };
  return { text: conditionWords({ feature, is: value }) };
}

// --- the check --------------------------------------------------------------------------------

function labelsOf(cards: readonly Card[]): (string | undefined)[] {
  return cards.map((c) => c.label);
}

/** labelled refuses a card an answer may be that has no label. */
function labelled(cards: readonly Card[], path: string, ask: string, problems: Problems): void {
  cards.forEach((c, i) => {
    if (c.label === undefined)
      problems.push(`${path}[${i}]: ${ask} answers by a card's label, and this card has none`);
  });
}

function conditions(value: unknown, path: string, most: number, problems: Problems): void {
  list(value, path, problems, 1, most).forEach((c, i) => {
    checkCondition(c, `${path}[${i}]`, problems);
  });
}

/** checkExactly reads how many of the conditions of with, each read already, a card keeps. */
function checkExactly(q: Record<string, unknown>, problems: Problems): void {
  const asked = (q.with as Condition[]).map((c) => conditionWords(c));
  if (q.either !== undefined)
    problems.push("question.exactly: goes without either; leave one of them out");
  int(q.exactly, "question.exactly", problems, 1, asked.length);
  asked.forEach((words, i) => {
    const first = asked.indexOf(words);
    if (first < i)
      problems.push(
        `question.with[${i}]: is question.with[${first}] again, which exactly counts once`,
      );
  });
}

/** oneCreature refuses a picture option that is not a single creature on a card of its own. */
function oneCreature(choice: FeaturesScene, path: string, problems: Problems): void {
  const only = choice.cards?.length === 1 && !isAsk(choice.cards[0]!);
  if (!only || choice.rules || choice.tree)
    problems.push(`${path}: a picture option is one creature, its card alone`);
}

/** pictured reads the picture options a question chooses among: creatures, no two alike. */
function pictured(offered: Offered | undefined, ask: string, problems: Problems): void {
  const before = problems.length;
  const choices = choicesOf(offered, ask, "features", oneCreature, problems);
  if (problems.length === before)
    alike(choices, (c) => JSON.stringify(lookOf(c.cards![0] as Creature)), problems);
}

function groupRef(ref: unknown, scene: FeaturesScene, path: string, problems: Problems) {
  return refOf(
    ref,
    scene.groups!.map((g) => g.title),
    "groups",
    path,
    problems,
  );
}

function checkGroups(
  ask: Ask,
  q: Record<string, unknown>,
  scene: FeaturesScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  const yes = groupRef(q.yes, scene, "question.yes", problems);
  const no = groupRef(q.no, scene, "question.no", problems);
  if (yes !== undefined && yes === no)
    problems.push(
      "question.no: the creatures that have the name and those that do not are two groups",
    );
  const used = [yes, no];
  if (ask === "belongs") {
    const picks = (offered?.choices ?? []).length > 0;
    if (picks && q.from !== undefined)
      problems.push("question.from: the creatures to choose from are the picture options");
    if (picks) {
      pictured(offered, ask, problems);
    } else if (q.from === undefined)
      problems.push("question.from: name the group to choose from, or offer picture options");
    else {
      const among = groupRef(q.from, scene, "question.from", problems);
      used.push(among);
      if (among !== undefined && (among === yes || among === no))
        problems.push("question.from: the group to choose from is a third group");
      if (among !== undefined)
        labelled(scene.groups![among]!.cards, `groups[${among}].cards`, ask, problems);
    }
  }
  if (used.every((u) => u !== undefined))
    scene.groups!.forEach((_, k) => {
      if (used.includes(k)) return;
      problems.push(`groups[${k}]: ${ask} reads no more groups than it names; leave it out`);
    });
  for (const k of [yes, no])
    if (k !== undefined && scene.groups![k]!.cards.some((c) => isAsk(c)))
      problems.push(`groups[${k}]: the creatures of the name show no question mark`);
}

function checkCards(
  ask: Ask,
  q: Record<string, unknown>,
  scene: FeaturesScene,
  offered: Offered | undefined,
  problems: Problems,
  children: string[] | undefined,
): void {
  const cards = scene.cards!;
  if (ask === "fits-rules" || ask === "odd-one-out") labelled(cards, "cards", ask, problems);
  if (ask === "how-many") {
    const before = problems.length;
    conditions(q.with, "question.with", 3, problems);
    const good = problems.length === before;
    flagOf(q.either, "question.either", problems);
    if (q.exactly !== undefined && good) checkExactly(q, problems);
  }
  if (ask === "every") {
    conditions(q.with, "question.with", 2, problems);
    checkCondition(q.has, "question.has", problems);
  }
  if (ask === "odd-one-out" && cards.length < 3)
    problems.push("cards: odd-one-out needs three cards or more");
  if (ask === "feature-of-ask") oneOf(q.feature, featureNames, "question.feature", problems);
  if (ask === "feature-of-ask" || ask === "which-ask") {
    const per = scene.perRow ?? cards.length;
    if (cards.length > per && (per < 2 || cards.length % per !== 0))
      problems.push(
        `perRow: the cards round the "?" fill a grid, rows of the same length, 2 or more`,
      );
  }
  if (ask === "which-ask") {
    pictured(offered, ask, problems);
  }
  if (ask === "box-of") refOf(q.card, labelsOf(cards), "cards", "question.card", problems);
  if (ask === "whose" || ask === "what-of") {
    labelled(cards, "cards", ask, problems);
    if (ask === "whose") refOf(q.of, labelsOf(cards), "cards", "question.of", problems);
    if (!children) return;
    if (children.length !== cards.length)
      problems.push(
        `givens.children: ${children.length} children drew ${cards.length} cards; each drew one card`,
      );
    if (ask === "what-of" && !(typeof q.of === "string" && children.includes(q.of)))
      problems.push(`question.of: must be the name of one of the children, ${children.join(", ")}`);
  }
  if (ask === "count-in-box") {
    const box = text(q.box, "question.box", problems, 6);
    if (box && !boxesOf(scene.tree!).includes(box))
      problems.push(`question.box: no box of the tree is labelled ${box}`);
  }
}

function boxesOf(node: TreeNode): string[] {
  return isBox(node) ? [node.box] : [...boxesOf(node.yes), ...boxesOf(node.no)];
}

function check(
  question: unknown,
  givens: unknown,
  scene: FeaturesScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read || !drawn(read.ask)) noGivens(givens, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const children = drawn(ask) ? checkDrawn(givens, problems) : undefined;
  if (!scene) {
    sceneless(ask, "a scene of features, the cards", problems);
    return problems;
  }
  const need = needs[ask];
  if (need.groups && !scene.groups) {
    problems.push(`groups: ${ask} reads groups of cards, and the scene has loose cards`);
    return problems;
  }
  if (!need.groups && !scene.cards) {
    problems.push(`cards: ${ask} reads loose cards, and the scene has groups`);
    return problems;
  }
  if (need.rules && !scene.rules)
    problems.push(`rules: ${ask} reads the rules, and there are none`);
  if (!need.rules && scene.rules) problems.push(`rules: ${ask} reads no rules; leave them out`);
  if (need.tree && !scene.tree) problems.push(`tree: ${ask} reads a tree, and there is none`);
  if (!need.tree && scene.tree) problems.push(`tree: ${ask} reads no tree; leave it out`);
  const asks = (scene.cards ?? []).filter((c) => isAsk(c)).length;
  if (need.askCard && asks === 0)
    problems.push(`cards: ${ask} asks of the card with a question mark, and there is none`);
  if (!need.askCard && !need.groups && asks > 0)
    problems.push(`cards: ${ask} reads creatures, and a card shows a question mark`);
  if (problems.length > 0) return problems;
  if (need.groups) checkGroups(ask, q, scene, offered, problems);
  else checkCards(ask, q, scene, offered, problems, children);
  return problems;
}

/** checkDrawn reads the givens of whose and what-of, and gives the children's names if they are good. */
function checkDrawn(givens: unknown, problems: Problems): string[] | undefined {
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object with children and clues, as {"children": ["Zoe", "Max"], "clues": [{"who": "Zoe", "has": {"feature": "hat", "is": true}}]}',
    );
    return undefined;
  }
  const before = problems.length;
  only(givens, ["children", "clues"], "givens", problems, "the givens of whose and what-of");
  const children = list(givens.children, "givens.children", problems, 2, mostChildren).map(
    (c, i) => text(c, `givens.children[${i}]`, problems, 12) ?? "",
  );
  if (new Set(children).size < children.length)
    problems.push("givens.children: two children share a name");
  list(givens.clues, "givens.clues", problems, 1, mostClues).forEach((clue, i) => {
    const path = `givens.clues[${i}]`;
    if (!isObj(clue)) {
      problems.push(
        `${path}: must be a clue, as {"who": "Zoe", "has": {"feature": "horns", "is": 2}}`,
      );
      return;
    }
    only(clue, ["who", "has", "not"], path, problems, "a clue");
    if (!(typeof clue.who === "string" && children.includes(clue.who)))
      problems.push(`${path}.who: must be the name of one of givens.children`);
    if ((clue.has === undefined) === (clue.not === undefined))
      problems.push(`${path}: a clue has one of has and not`);
    else if (clue.has !== undefined) checkCondition(clue.has, `${path}.has`, problems);
    else checkCondition(clue.not, `${path}.not`, problems);
  });
  return problems.length === before ? children : undefined;
}

// --- the rules of groups ----------------------------------------------------------------------

/** Every condition on one feature: each value, and each value with not but of a hat or a tail. */
function singles(): Condition[] {
  return featureNames.flatMap((feature) =>
    domains[feature].flatMap((is) => [
      { feature, is },
      ...(typeof is === "boolean" ? [] : [{ feature, is, not: true }]),
    ]),
  );
}

type Rule = Condition[];

function keepsAll(look: Look, rule: Rule): boolean {
  return rule.every((c) => keeps(look, c));
}

function ruleWords(rule: Rule): string {
  return rule.map((c) => conditionWords(c)).join(" and ");
}

/**
 * rulesOf finds the rules that tell the creatures of yes from those of no:
 * every condition that fits, or if none does, every two on two features.
 */
function rulesOf(yes: readonly Look[], no: readonly Look[]): Rule[] {
  const fits = (rule: Rule) =>
    yes.every((l) => keepsAll(l, rule)) && !no.some((l) => keepsAll(l, rule));
  const one = singles();
  const found = one.map((c) => [c]).filter((r) => fits(r));
  if (found.length > 0) return found;
  const pairs: Rule[] = [];
  for (let i = 0; i < one.length; i++)
    for (let j = i + 1; j < one.length; j++)
      if (one[i]!.feature !== one[j]!.feature) pairs.push([one[i]!, one[j]!]);
  return pairs.filter((r) => fits(r));
}

function looksOf(cards: readonly Card[]): Look[] {
  return cards.filter((c): c is Creature => !isAsk(c)).map((c) => lookOf(c));
}

function solveGroups(
  scene: FeaturesScene,
  question: Extract<FeaturesQuestion, { ask: "rule-of" | "belongs" }>,
  offered: Offered | undefined,
): Proof {
  const reads = ["groups"];
  const at = (ref: number | string) =>
    typeof ref === "number" ? ref : scene.groups!.findIndex((g) => g.title === ref);
  const yes = looksOf(scene.groups![at(question.yes)]!.cards);
  const no = looksOf(scene.groups![at(question.no)]!.cards);
  const rules = rulesOf(yes, no);
  if (rules.length === 0)
    return unsolved("no rule of one or two conditions fits the groups", reads);
  if (question.ask === "rule-of") {
    if (rules.length === 1) return solved({ text: ruleWords(rules[0]!) }, reads);
    return unsolved(
      `the rules ${rules.map((r) => ruleWords(r)).join(", ")} all fit`,
      reads,
      rules.map((r) => ({ text: ruleWords(r) })),
    );
  }
  const options =
    question.from === undefined
      ? ((offered?.choices ?? []) as FeaturesScene[]).map((c, i) => ({
          look: lookOf(c.cards![0] as Creature),
          answer: { letter: letters[i]! } as Value,
        }))
      : scene.groups![at(question.from)]!.cards.flatMap((c) =>
          isAsk(c) ? [] : [{ look: lookOf(c), answer: { text: c.label! } as Value }],
        );
  const picked: Value[] = [];
  const words = (v: Value) => ("text" in v ? v.text : (v as { letter: string }).letter);
  for (const rule of rules) {
    const keep = options.filter((o) => keepsAll(o.look, rule));
    if (keep.length !== 1) continue;
    if (!picked.some((p) => words(p) === words(keep[0]!.answer))) picked.push(keep[0]!.answer);
  }
  if (picked.length === 1) return solved(picked[0]!, reads);
  if (picked.length === 0)
    return unsolved("no rule that fits picks one creature among them", reads);
  return unsolved(`rules that fit pick ${picked.map((p) => words(p)).join(" or ")}`, reads, picked);
}

// --- the card with a question mark ------------------------------------------------------------

/** What the rules of a row or a grid tell of one feature at the "?", if one holds. */
function told(scene: FeaturesScene, feature: Feature): FeatureValue | undefined {
  const cards = scene.cards!;
  const per = scene.perRow ?? cards.length;
  const value = (c: Card) => (isAsk(c) ? undefined : lookOf(c)[feature]);
  const values = cards.map((c) => value(c));
  const ask = cards.findIndex((c) => isAsk(c));
  if (cards.length <= per) {
    for (let part = 1; part <= 4 && 2 * part <= cards.length; part++) {
      const same = (i: number, j: number) =>
        values[i] === undefined || values[j] === undefined || values[i] === values[j];
      let ok = true;
      for (let i = 0; i < cards.length && ok; i++) ok = same(i, i % part);
      for (let i = part; i < cards.length && ok; i++) ok = same(i, i - part);
      if (ok) return values.find((v, i) => v !== undefined && i % part === ask % part);
    }
    return undefined;
  }
  const rows = cards.length / per;
  const line = (k: number, across: boolean) =>
    across
      ? values.slice(k * per, (k + 1) * per)
      : Array.from({ length: rows }, (_, r) => values[r * per + k]);
  const lines = (across: boolean) =>
    Array.from({ length: across ? rows : per }, (_, k) => line(k, across));
  const mine = (across: boolean) => (across ? Math.floor(ask / per) : ask % per);
  for (const across of [true, false]) {
    const all = lines(across);
    const known = all.map((l) => l.filter((v) => v !== undefined));
    if (known.every((l) => l.every((v) => v === l[0]))) return known[mine(across)]![0];
    const full = known.filter((l) => l.length === all[0]!.length);
    const set = (l: readonly unknown[]) =>
      JSON.stringify([...l].map((v) => String(v)).sort((a, b) => a.localeCompare(b)));
    const distinct = known.every((l) => new Set(l).size === l.length);
    if (distinct && full.length > 0 && full.every((l) => set(l) === set(full[0]!))) {
      const missing = full[0]!.filter((v) => !known[mine(across)]!.includes(v));
      if (missing.length === 1) return missing[0];
    }
  }
  return undefined;
}

function solveAsk(
  scene: FeaturesScene,
  question: Extract<FeaturesQuestion, { ask: "feature-of-ask" | "which-ask" }>,
  offered: Offered | undefined,
): Proof {
  const reads = ["cards"];
  if (question.ask === "feature-of-ask") {
    const f = question.feature;
    const value = told(scene, f);
    if (value === undefined)
      return unsolved(`no rule of the cards tells the ${f} at the "?"`, reads);
    return solved(answerOf(f, value), reads);
  }
  const tells = featureNames.map((f) => ({ f, value: told(scene, f) }));
  const choices = (offered?.choices ?? []) as FeaturesScene[];
  const right = choices.flatMap((c, i) => {
    const look = lookOf(c.cards![0] as Creature);
    return tells.every((t) => t.value === undefined || t.value === look[t.f])
      ? [{ letter: letters[i]! }]
      : [];
  });
  if (right.length === 1) return solved(right[0]!, reads);
  if (right.length === 0)
    return unsolved('no picture option has every feature the rules tell at the "?"', reads);
  return unsolved(
    `options ${right.map((r) => r.letter).join(" and ")} all have what the rules tell`,
    reads,
    right,
  );
}

// --- the loose cards --------------------------------------------------------------------------

/** oddOnes are the cards that differ from all the others in a feature the others share. */
function oddOnes(looks: readonly Look[]): number[] {
  const odd: number[] = [];
  for (const f of featureNames)
    looks.forEach((l, i) => {
      const others = looks.filter((_, j) => j !== i);
      if (others.every((o) => o[f] === others[0]![f]) && l[f] !== others[0]![f] && !odd.includes(i))
        odd.push(i);
    });
  return odd.sort((a, b) => a - b);
}

/** ways lists every way to give each child one card, the card's index for each child. */
function ways(n: number): number[][] {
  if (n === 0) return [[]];
  return ways(n - 1).flatMap((w) =>
    Array.from({ length: n }, (_, at) => [...w.slice(0, at), n - 1, ...w.slice(at)]),
  );
}

function solveDrawn(
  cards: readonly Creature[],
  question: Extract<FeaturesQuestion, { ask: "whose" | "what-of" }>,
  givens: FeaturesGivens,
): Proof {
  const reads = ["cards"];
  const { children, clues } = givens;
  const looks = cards.map((c) => lookOf(c));
  const keepsClue = (way: number[], clue: Clue) => {
    const look = looks[way[children.indexOf(clue.who)]!]!;
    return clue.has ? keeps(look, clue.has) : !keeps(look, clue.not!);
  };
  const card =
    typeof question.of === "number" ? question.of : cards.findIndex((c) => c.label === question.of);
  const answers: string[] = [];
  for (const way of ways(children.length)) {
    if (!clues.every((clue) => keepsClue(way, clue))) continue;
    const answer =
      question.ask === "whose"
        ? children[way.indexOf(card)]!
        : cards[way[children.indexOf(question.of)]!]!.label!;
    if (!answers.includes(answer)) answers.push(answer);
  }
  const order = question.ask === "whose" ? children : cards.map((c) => c.label);
  answers.sort((x, y) => order.indexOf(x) - order.indexOf(y));
  if (answers.length === 1) return solved({ text: answers[0]! }, reads);
  if (answers.length === 0)
    return unsolved("no way to give each child one card keeps every clue", reads);
  return unsolved(
    `the clues allow ${answers.join(" or ")}`,
    reads,
    answers.map((text) => ({ text })),
  );
}

function solve(
  scene: FeaturesScene | undefined,
  question: FeaturesQuestion,
  givens?: FeaturesGivens,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  if (question.ask === "whose" || question.ask === "what-of")
    return solveDrawn(scene.cards! as Creature[], question, givens!);
  if (question.ask === "rule-of" || question.ask === "belongs")
    return solveGroups(scene, question, offered);
  if (question.ask === "feature-of-ask" || question.ask === "which-ask")
    return solveAsk(scene, question, offered);
  const cards = scene.cards! as Creature[];
  const looks = cards.map((c) => lookOf(c));
  if (question.ask === "box-of" || question.ask === "count-in-box") {
    const reads = ["cards", "tree"];
    const tree = scene.tree!;
    if (question.ask === "count-in-box")
      return solved({ number: looks.filter((l) => boxOf(tree, l) === question.box).length }, reads);
    const at =
      typeof question.card === "number"
        ? question.card
        : cards.findIndex((c) => c.label === question.card);
    return solved({ text: boxOf(tree, looks[at]!) }, reads);
  }
  if (question.ask === "fits-rules" || question.ask === "count-fit") {
    const reads = ["cards", "rules"];
    const fit = cards.filter((_, i) => keepsAll(looks[i]!, scene.rules!));
    if (question.ask === "count-fit") return solved({ number: fit.length }, reads);
    if (fit.length === 1) return solved({ text: fit[0]!.label! }, reads);
    if (fit.length === 0) return unsolved("no card keeps every rule", reads);
    return unsolved(
      `cards ${fit.map((c) => c.label).join(" and ")} all keep every rule`,
      reads,
      fit.map((c) => ({ text: c.label! })),
    );
  }
  const reads = ["cards"];
  if (question.ask === "how-many") {
    const keep = (l: Look) => {
      const kept = question.with.filter((c) => keeps(l, c)).length;
      if (question.exactly !== undefined) return kept === question.exactly;
      return question.either ? kept > 0 : kept === question.with.length;
    };
    return solved({ number: looks.filter((l) => keep(l)).length }, reads);
  }
  if (question.ask === "every") {
    const some = looks.filter((l) => keepsAll(l, question.with));
    if (some.length === 0) return unsolved(`no creature has ${ruleWords(question.with)}`, reads);
    return solved({ truth: some.every((l) => keeps(l, question.has)) }, reads);
  }
  const odd = oddOnes(looks);
  if (odd.length === 1) return solved({ text: cards[odd[0]!]!.label! }, reads);
  if (odd.length === 0)
    return unsolved("no card differs alone in a feature the others share", reads);
  return unsolved(
    `cards ${odd.map((i) => cards[i]!.label).join(" and ")} each differ alone in a feature`,
    reads,
    odd.map((i) => ({ text: cards[i]!.label! })),
  );
}

/**
 * The facts of feature cards are every card, loose or in a group, the title
 * of every group, every rule and the tree.
 */
function facts(scene: FeaturesScene): string[] {
  return [
    ...(scene.cards ?? []).map((_, i) => `cards[${i}]`),
    ...(scene.groups ?? []).flatMap((g, k) => [
      ...(g.title === undefined ? [] : [`groups[${k}].title`]),
      ...g.cards.map((_, i) => `groups[${k}].cards[${i}]`),
    ]),
    ...(scene.rules ?? []).map((_, i) => `rules[${i}]`),
    ...(scene.tree ? ["tree"] : []),
  ];
}

/** featuresSolver answers the questions of FeaturesQuestion about feature cards. */
export const featuresSolver: Solver<FeaturesScene, FeaturesQuestion, FeaturesGivens | undefined> = {
  name: "features",
  kinds: ["features"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
