// Rules "if the first, then the second": what breaks one, which cards can show it, and what follows
// from several. A rule is broken by one thing alone, the first without the second.

import type { LineScene } from "../kinds/line.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { wordOf } from "../things.ts";
import { listOf } from "../words.ts";
import { among } from "./among.ts";
import { checkOffered } from "./enumerate-answers.ts";
import { cardNumber, notTwice } from "./enumerate-scenes.ts";
import { nothing, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";
import {
  checkTest,
  fits,
  onShapes,
  passes,
  type Sortable,
  type SortTest,
  sortableOf,
} from "./sorting.ts";

/**
 * A rule of cards with a shape on one side and a number on the other: if one side passes the test if,
 * the other passes then. One of the two is a test of a shape, `{"shape": "star"}` or
 * `{"color": "red"}`, and the other one of a number, `{"parity": "even"}` or `{"more-than": 5}`, each a
 * SortTest.
 */
export type CardRule = { if: SortTest; then: SortTest };

/**
 * Sign is one name that is so, true, or is not, false, as `{"rain": true}`: a name of up to 20
 * characters. A SignRule says that if one sign is as in if, another is as in then.
 */
export type Sign = Record<string, boolean>;
export type SignRule = { if: Sign; then: Sign };

/** The givens of the questions of `rules`; which one takes what is said at RulesQuestion. */
export type RulesGivens = {
  rule?: CardRule | SignRule;
  rules?: CardRule[] | SignRule[];
  /** must-turn with no scene: four counts, 0 to 1000, in the order that RulesQuestion tells. */
  showing?: [number, number, number, number];
  /** what-follows: every sign there is, 2 to 8 names; left out, those that rules and known name. */
  signs?: string[];
  /** what-follows: the signs that are known, each so or not. */
  known?: Sign;
  /** broken: the days one by one, or four counts of them, 0 to 1000. */
  days?: [boolean, boolean][] | [number, number, number, number];
  /** same-rule: what each text option says. */
  says?: ({ text: string } & SignRule)[];
};

/**
 * The questions about rules "if the first, then the second". A rule is broken where the first is so and
 * the second is not, and nowhere else.
 *
 * - `must-turn`: cards lie on a table, each with a shape on one side and a number on the other, and show
 *   one side; which must be turned over to find out whether givens.rule, a CardRule, holds, or whether
 *   both of givens.rules do, two of them: those whose hidden side can break a rule. Any shape in any
 *   colour and any whole number from 1 may be hidden. It reads a scene of line, style row, of 3 to 8
 *   things, each a number card, from 0, or a coloured shape, and its labels, one for each and no two
 *   the same. Their labels in the order of the row, a text, as words list them — "A", "A and D",
 *   "A, B and D" —, or "none"; or with `count`, how many they are, a number. With count and no scene it
 *   takes givens.showing alone: how many cards show a side that passes the test if of a rule, how many
 *   one that the test if could read and that fails it, how many show a side that passes the test then,
 *   and how many one that fails it.
 * - `what-follows`: givens.rules, 1 to 6 SignRules, all hold, and givens.known is so, left out where
 *   nothing is known. No two rules say the same, one from its end either, as "if not the second, then
 *   not the first". The one option, a text, a name not in known, that is then sure to be so, `is`
 *   true, or sure not to be so, false. Every text the task offers is such a name, two or more. Not
 *   proved where two of them are sure, or none is; no answer where the rules cannot all hold.
 * - `broken`: on how many days givens.rule, a SignRule, is broken, a number. givens.days is a list of 1
 *   to 31 days, each two truths, whether the sign that if names is so and whether the one that then
 *   names is; or four counts of days: both are so, the sign of if alone, the sign of then alone,
 *   neither.
 * - `same-rule`: the one text of givens.says, 2 to 5 rules of the same two names as givens.rule, a
 *   SignRule, each with its text, up to 40 characters, as the options write it, that is broken by the
 *   same cases as the rule, a text. Not proved where two are. Where the task offers texts, they are
 *   those of says.
 *
 * All but must-turn read no scene.
 */
export type RulesQuestion =
  | { ask: "must-turn"; count?: boolean }
  | { ask: "what-follows"; is: boolean }
  | { ask: "broken" | "same-rule" };

const members = {
  "must-turn": ["count"],
  "what-follows": ["is"],
  broken: [],
  "same-rule": [],
} as const;
type Ask = keyof typeof members;
const takes: Record<Ask, readonly string[]> = {
  "must-turn": ["rule", "rules", "showing"],
  "what-follows": ["signs", "rules", "known"],
  broken: ["rule", "days"],
  "same-rule": ["rule", "says"],
};
const nameMost = 20;
const countMost = 1000;

// --- the check of a rule -----------------------------------------------------

/** bothSides tells whether a whole number from 1 can pass a test of a number, and another can fail it. */
function bothSides(test: SortTest): boolean {
  if ("more-than" in test) return test["more-than"] >= 1;
  return !("less-than" in test) || test["less-than"] >= 2;
}

function checkRuleShape(value: unknown, path: string, form: string, problems: Problems): boolean {
  if (!isObj(value) || value.if === undefined || value.then === undefined) {
    problems.push(`${path}: must be a rule, as ${form}`);
    return false;
  }
  return true;
}

function checkCardRule(value: unknown, path: string, problems: Problems): void {
  const form = '{"if": {"shape": "star"}, "then": {"parity": "even"}}';
  if (!checkRuleShape(value, path, form, problems)) return;
  const rule = value as Obj;
  only(rule, ["if", "then"], path, problems, "a rule");
  const before = problems.length;
  for (const part of ["if", "then"] as const)
    if (
      checkTest(rule[part], `${path}.${part}`, problems) &&
      !onShapes(rule[part] as SortTest) &&
      !bothSides(rule[part] as SortTest)
    )
      problems.push(`${path}.${part}: every whole number from 1 passes it, or none does`);
  if (problems.length > before) return;
  if (onShapes(rule.if as SortTest) === onShapes(rule.then as SortTest))
    problems.push(`${path}: one of if and then is a test of a shape, and the other of a number`);
}

/** checkSign reads one name that is so or not, and gives the name. */
function checkSign(value: unknown, path: string, problems: Problems): string | undefined {
  const names = isObj(value) ? Object.keys(value) : [];
  if (!isObj(value) || names.length !== 1 || typeof value[names[0]!] !== "boolean") {
    problems.push(`${path}: must be one name that is so or not, as {"rain": true}`);
    return undefined;
  }
  return checkName(names[0], path, problems);
}

function checkName(name: unknown, path: string, problems: Problems): string | undefined {
  const before = problems.length;
  text(name, path, problems, nameMost);
  return problems.length > before ? undefined : (name as string);
}

/** checkSignRule reads a rule of two signs, and gives their names, that of if first. */
function checkSignRule(
  value: unknown,
  path: string,
  problems: Problems,
  more: readonly string[] = [],
): [string, string] | undefined {
  const form = '{"if": {"rain": true}, "then": {"hat": true}}';
  if (!checkRuleShape(value, path, form, problems)) return undefined;
  const rule = value as Obj;
  only(rule, ["if", "then", ...more], path, problems, "a rule");
  const first = checkSign(rule.if, `${path}.if`, problems);
  const second = checkSign(rule.then, `${path}.then`, problems);
  if (first === undefined || second === undefined) return undefined;
  if (first !== second) return [first, second];
  problems.push(`${path}.then: names ${first}, as if does`);
  return undefined;
}

// --- the check of a question -------------------------------------------------

function checkCards(scene: LineScene, problems: Problems): void {
  if (scene.style !== "row") {
    problems.push(`style: must-turn reads cards in a row, style row, not ${scene.style}`);
    return;
  }
  for (const m of ["gaps", "lengths", "total", "jumps", "unseen"] as const)
    if (scene[m] !== undefined) problems.push(`${m}: must-turn reads the things and their labels`);
  const things = scene.things!;
  if (things.length < 3 || things.length > 8)
    problems.push("things: must-turn reads 3 to 8 cards, each a shape or a number");
  things.forEach((t, i) => {
    const shape = typeof t === "object" && "shape" in t && t.label === undefined;
    const number = typeof t === "object" && "card" in t && cardNumber(t.card);
    if (!shape && (typeof number !== "number" || number < 0))
      problems.push(
        `things[${i}]: must be a coloured shape with no label of its own or a card with a whole number, not ${wordOf(t)}`,
      );
  });
  const labels = scene.labels ?? [];
  if (labels.length === 0 || labels.includes("") || new Set(labels).size < labels.length)
    problems.push("labels: must-turn names each card by its label, no two the same");
}

/** checkCounts reads four counts, one at least of them above 0. */
function checkCounts(value: unknown, path: string, problems: Problems): void {
  const before = problems.length;
  const counts = list(value, path, problems, 4, 4);
  counts.forEach((n, i) => {
    int(n, `${path}[${i}]`, problems, 0, countMost);
  });
  if (problems.length === before && counts.every((n) => n === 0))
    problems.push(`${path}: all four are 0`);
}

function checkTurn(q: Obj, g: Obj, scene: LineScene | undefined, problems: Problems): void {
  flagOf(q.count, "question.count", problems);
  if (!scene) {
    if (q.count !== true) {
      sceneless("must-turn", "a row of cards, unless it has count and givens.showing", problems);
      return;
    }
    only(g, ["showing"], "givens", problems, "the givens of must-turn with no scene");
    checkCounts(g.showing, "givens.showing", problems);
    return;
  }
  if (g.showing !== undefined) problems.push("givens.showing: the scene shows the cards");
  checkCards(scene, problems);
  if ((g.rule === undefined) === (g.rules === undefined))
    problems.push("givens: must hold rule, or rules, two of them, and not both");
  else if (g.rule !== undefined) checkCardRule(g.rule, "givens.rule", problems);
  else {
    const before = problems.length;
    const rules = list(g.rules, "givens.rules", problems, 2, 2);
    rules.forEach((r, i) => {
      checkCardRule(r, `givens.rules[${i}]`, problems);
    });
    if (problems.length === before)
      notTwice(
        (rules as CardRule[]).map((r) => [r.if, r.then]),
        "givens.rules",
        problems,
      );
  }
}

/** keptBy are the two signs one of which at least is so where a rule holds: its first as it is not, and its second. */
function keptBy({ if: first, then: second }: SignRule): [string, boolean][] {
  const [a, so] = signOf(first);
  return [[a, !so], signOf(second)];
}

const textsOf = (offered: Offered): string[] => [
  ...new Set(offered.options.flatMap((o) => ("text" in o ? [o.text] : []))),
];

/** signsIn are the names that the rules and what is known name, each once. */
const signsIn = (rules: readonly SignRule[], known: Sign): string[] => [
  ...new Set([...rules.flatMap((r) => [r.if, r.then]), known].flatMap((s) => Object.keys(s))),
];

function checkFollows(q: Obj, g: Obj, offered: Offered, problems: Problems): void {
  const before = problems.length;
  if (typeof q.is !== "boolean") problems.push("question.is: must be true or false");
  const rules = list(g.rules, "givens.rules", problems, 1, 6);
  rules.forEach((r, i) => {
    checkSignRule(r, `givens.rules[${i}]`, problems);
  });
  const known = g.known === undefined ? {} : g.known;
  if (!isObj(known) || Object.values(known).some((v) => typeof v !== "boolean")) {
    problems.push('givens.known: must say what is so and what is not, as {"D": false}');
    return;
  }
  for (const name of Object.keys(known)) checkName(name, "givens.known", problems);
  if (problems.length > before) return;
  notTwice(
    (rules as SignRule[]).map((r) => keptBy(r).sort(([a], [b]) => (a < b ? -1 : 1))),
    "givens.rules",
    problems,
  );
  const named = signsIn(rules as SignRule[], known as Sign);
  const signs = g.signs === undefined ? named : list(g.signs, "givens.signs", problems);
  signs.forEach((s, i) => {
    checkName(s, `givens.signs[${i}]`, problems);
    if (signs.indexOf(s) !== i) problems.push(`givens.signs[${i}]: ${String(s)} stands twice`);
  });
  for (const name of named)
    if (!signs.includes(name)) problems.push(`givens.signs: "${name}" is not among them`);
  if (signs.length < 2 || signs.length > 8)
    problems.push("givens.signs: what-follows reads 2 to 8 signs");
  offered.options.forEach((o, i) => {
    if (!("text" in o)) return;
    if (!signs.includes(o.text)) problems.push(`options[${i}].text: is none of the signs`);
    else if (o.text in known) problems.push(`options[${i}].text: is known already`);
  });
  if (textsOf(offered).length < 2)
    problems.push("options: what-follows answers among the names offered; offer two or more");
}

function checkBroken(g: Obj, problems: Problems): void {
  checkSignRule(g.rule, "givens.rule", problems);
  if (Array.isArray(g.days) && typeof g.days[0] === "number") {
    checkCounts(g.days, "givens.days", problems);
    return;
  }
  list(g.days, "givens.days", problems, 1, 31).forEach((d, i) => {
    if (!Array.isArray(d) || d.length !== 2 || d.some((v) => typeof v !== "boolean"))
      problems.push(
        `givens.days[${i}]: must be two truths, as [true, false]; or days are four counts, as [5, 2, 4, 3]`,
      );
  });
}

function checkSame(g: Obj, offered: Offered, problems: Problems): void {
  const before = problems.length;
  const names = checkSignRule(g.rule, "givens.rule", problems);
  list(g.says, "givens.says", problems, 2, 5).forEach((s, i) => {
    const path = `givens.says[${i}]`;
    const own = checkSignRule(s, path, problems, ["text"]);
    if (isObj(s)) text(s.text, `${path}.text`, problems, 40);
    if (names && own && !own.every((name) => names.includes(name)))
      problems.push(`${path}: must be a rule of the same two names, ${names.join(" and ")}`);
  });
  if (problems.length === before)
    checkOffered(g.says as { text: string }[], offered, problems, "givens.says");
}

function check(
  question: unknown,
  givens: unknown,
  scene: LineScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const asked = askOf(question, members, problems);
  if (!asked) return problems;
  const { q, ask } = asked;
  if (givens !== undefined && !isObj(givens)) problems.push("givens: must be an object");
  const g: Obj = isObj(givens) ? givens : {};
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (scene && ask !== "must-turn") problems.push(`scene: ${ask} reads none`);
  if (problems.length > 0) return problems;
  if (ask === "must-turn") checkTurn(q, g, scene, problems);
  else if (ask === "what-follows") checkFollows(q, g, offered, problems);
  else if (ask === "broken") checkBroken(g, problems);
  else checkSame(g, offered, problems);
  return problems;
}

// --- the answers -------------------------------------------------------------

/**
 * canBreak tells whether the hidden side of a card can break a rule: the side shown passes if, and the
 * hidden one may fail then; or the side shown fails then, and the hidden one may pass if. Any shape and
 * any number may be hidden, and the check has seen that the tests let some pass and some fail.
 */
function canBreak(shown: Sortable, rule: CardRule): boolean {
  return fits(rule.if, shown) ? passes(rule.if, shown) : !passes(rule.then, shown);
}

function turnProof(count: boolean, g: RulesGivens, scene: LineScene | undefined): Proof {
  if (!scene) return solved({ number: g.showing![0] + g.showing![3] }, []);
  const reads = facts(scene);
  const rules = (g.rules ?? [g.rule]) as CardRule[];
  const turned = scene.labels!.filter((_, i) =>
    rules.some((rule) => canBreak(sortableOf(scene.things![i]!)!, rule)),
  );
  if (count) return solved({ number: turned.length }, reads);
  return solved({ text: turned.length === 0 ? "none" : listOf(turned) }, reads);
}

/** signOf is the one name of a sign, and whether it is so. */
const signOf = (sign: Sign): [string, boolean] => Object.entries(sign)[0]!;

/** breaks tells whether a rule is broken where each sign is as told. */
function breaks({ if: first, then: second }: SignRule, told: ReadonlyMap<string, boolean>) {
  const [a, so] = signOf(first);
  const [b, then] = signOf(second);
  return told.get(a) === so && told.get(b) !== then;
}

/** waysOf lists every way for some names to be so or not. */
function waysOf(names: readonly string[]): Map<string, boolean>[] {
  return Array.from(
    { length: 2 ** names.length },
    (_, bits) => new Map(names.map((name, i) => [name, ((bits >> i) & 1) === 1])),
  );
}

function followsProof(is: boolean, g: RulesGivens, offered: Offered): Proof {
  const rules = g.rules as SignRule[];
  const known = g.known ?? {};
  const fit = waysOf(g.signs ?? signsIn(rules, known)).filter(
    (way) =>
      Object.entries(known).every(([name, so]) => way.get(name) === so) &&
      !rules.some((rule) => breaks(rule, way)),
  );
  if (fit.length === 0) return unsolved("the rules and what is known cannot all hold", []);
  const sure = (name: string) => fit.every((way) => way.get(name) === is);
  return among(textsOf(offered), sure, false, [], "name");
}

function brokenProof(g: RulesGivens): Proof {
  const rule = g.rule as SignRule;
  const names = [signOf(rule.if)[0], signOf(rule.then)[0]] as const;
  const breaksAt = (first: boolean, second: boolean) =>
    breaks(
      rule,
      new Map([
        [names[0], first],
        [names[1], second],
      ]),
    );
  const days = g.days!;
  if (typeof days[0] !== "number")
    return solved(
      { number: (days as [boolean, boolean][]).filter(([a, b]) => breaksAt(a, b)).length },
      [],
    );
  // One of the four sorts of days breaks the rule: that of its first with no second.
  const sorts = [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ] as const;
  return solved({ number: days[sorts.findIndex(([a, b]) => breaksAt(a, b))] as number }, []);
}

function sameProof(g: RulesGivens): Proof {
  const rule = g.rule as SignRule;
  const ways = waysOf(signsIn([rule], {}));
  const same = (said: SignRule) => ways.every((way) => breaks(rule, way) === breaks(said, way));
  const says = new Map(g.says!.map((s) => [s.text, s]));
  return among([...says.keys()], (t) => same(says.get(t)!), false, [], "rule");
}

function solve(
  scene: LineScene | undefined,
  question: RulesQuestion,
  givens: RulesGivens,
  offered: Offered = nothing,
): Proof {
  if (question.ask === "must-turn") return turnProof(question.count === true, givens, scene);
  if (question.ask === "what-follows") return followsProof(question.is, givens, offered);
  return question.ask === "broken" ? brokenProof(givens) : sameProof(givens);
}

/** The facts of a row of cards are its things, each with its label. */
const facts = (scene: LineScene): string[] => scene.things!.map((_, i) => `things[${i}]`);

/** rulesSolver answers the questions of RulesQuestion about rules "if the first, then the second". */
export const rulesSolver: Solver<LineScene, RulesQuestion, RulesGivens> = {
  name: "rules",
  kinds: ["line"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
