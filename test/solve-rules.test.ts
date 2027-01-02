import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import type { CardRule } from "../src/solve/rules.ts";
import { passes, type Sortable, type SortTest } from "../src/solve/sorting.ts";
import { colorNames } from "../src/style.ts";
import { shapeNames } from "../src/things.ts";
import { asker, lot, offers, once, turns } from "./uses.ts";

const { found, refused } = asker("rules");
/** when is a rule: if the first, then the second. */
const when = <A, B>(first: A, second: B) => ({
  if: first,
  // biome-ignore lint/suspicious/noThenProperty: the member of a rule, awaited nowhere
  then: second,
});
const turn = { ask: "must-turn" };
const shape = (color: string, name: string) => ({ shape: name, color });
const star = shape("blue", "star");
const circle = shape("blue", "circle");
const row = (...things: (string | object)[]) => ({
  kind: "line",
  style: "row",
  things: things.map((t) => (typeof t === "string" ? { card: t } : t)),
  labels: [..."ABCDEFGH"].slice(0, things.length),
});
const cards = row(star, circle, "8", "5", "6");
const even = { parity: "even" };
const starEven = when({ shape: "star" }, even);

test("must-turn names the cards whose hidden side can break the rule", () => {
  assert.equal(found(turn, { rule: starEven }, cards), "A and D");
  assert.equal(found({ ...turn, count: true }, { rule: starEven }, cards), 2);
  // The rule from its end: an even number needs a star.
  assert.equal(found(turn, { rule: when(even, { shape: "star" }) }, cards), "B, C and E");
  const two = [starEven, when({ shape: "circle" }, { "more-than": 6 })];
  assert.equal(found(turn, { rules: two }, cards), "A, B, D and E");
  const none = when({ color: "red" }, { "more-than": 4 });
  assert.equal(found(turn, { rule: none }, cards), "none");
  const task = {
    solver: "rules",
    scene: cards,
    question: turn,
    givens: { rule: starEven },
    options: offers("A", "D", "A and D", "A, B and D", "A, C and E").options,
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.equal(found({ ...turn, count: true }, { showing: [9, 14, 11, 6] }), 15);
});

test("must-turn agrees with a try of every shape and number that may be hidden", () => {
  const next = lot(31);
  const shapes = shapeNames.flatMap((s) => colorNames.map((color) => ({ shape: s, color })));
  const hidden: Sortable[] = Array.from({ length: 60 }, (_, i) => i + 1);
  const ofShape = (): SortTest =>
    next(2) ? { shape: shapeNames[next(3)]! } : { color: colorNames[next(3)]! };
  const ofNumber = (): SortTest =>
    [
      { parity: next(2) ? "even" : "odd" } as const,
      { "more-than": 1 + next(20) },
      { "less-than": 2 + next(20) },
      { leaves: { by: 2 + next(5), left: 0 } },
      { "ends-in": next(10) },
    ][next(5)]!;
  for (let round = 0; round < 200; round++) {
    const rules: CardRule[] = once(
      Array.from({ length: 1 + next(2) }, () =>
        next(2) ? when(ofShape(), ofNumber()) : when(ofNumber(), ofShape()),
      ),
    );
    const shown: Sortable[] = Array.from({ length: 3 + next(6) }, () =>
      next(2) ? next(30) : { shape: shapeNames[next(3)]!, color: colorNames[next(3)]! },
    );
    const breaks = (rule: CardRule, a: Sortable, b: Sortable) => {
      const [form, number] = typeof a === "number" ? [b, a] : [a, b];
      const holds = (t: SortTest) => passes(t, "shape" in t || "color" in t ? form : number);
      return holds(rule.if) && !holds(rule.then);
    };
    const turned = shown.filter((card) =>
      (typeof card === "number" ? shapes : hidden).some((other) =>
        rules.some((rule) => breaks(rule, card, other)),
      ),
    );
    const scene = row(...shown.map((s) => (typeof s === "number" ? String(s) : s)));
    const givens = rules.length === 1 ? { rule: rules[0] } : { rules };
    assert.equal(
      found({ ...turn, count: true }, givens, scene),
      turned.length,
      JSON.stringify({ givens, shown }),
    );
  }
});

const lamps = [
  when({ A: true }, { B: true }),
  when({ B: true }, { C: true }),
  when({ E: true }, { D: true }),
  when({ C: true }, { E: false }),
];
const follows = (is: boolean) => ({ ask: "what-follows", is });

test("what-follows finds the one sign that is sure", () => {
  const on = { rules: lamps, known: { A: true } };
  assert.equal(found(follows(false), on, undefined, offers("B", "C", "D", "E")), "E");
  assert.match(
    String(found(follows(true), on, undefined, offers("B", "C", "D"))),
    /^more than one name offered can be: "B", "C"$/,
  );
  // A rule is not read from its end: that C is on tells nothing of B.
  const back = { rules: lamps, known: { C: true } };
  assert.equal(
    found(follows(true), back, undefined, offers("A", "B", "D")),
    "no name offered can be",
  );
  assert.equal(
    found(follows(false), { rules: lamps, known: { D: false } }, undefined, offers("A", "C", "E")),
    "E",
  );
  const signs = ["A", "B", "C", "D", "E", "F"];
  assert.equal(found(follows(false), { ...on, signs }, undefined, offers("F", "D", "E")), "E");
  // With nothing known, a sign that would lead to its own opposite is not so.
  const loop = [when({ A: true }, { B: true }), when({ B: true }, { A: false })];
  assert.equal(found(follows(false), { rules: loop }, undefined, offers("A", "B")), "A");
  const against = { rules: loop, known: { A: true }, signs: ["A", "B", "C"] };
  assert.equal(
    found(follows(false), against, undefined, offers("B", "C")),
    "the rules and what is known cannot all hold",
  );
});

const hat = when({ rain: true }, { hat: true });

test("broken counts the days with the first and not the second", () => {
  const broken = { ask: "broken" };
  assert.equal(found(broken, { rule: hat, days: [5, 2, 4, 3] }), 2);
  const not = when({ rain: false }, { hat: false });
  assert.equal(found(broken, { rule: not, days: [5, 2, 4, 3] }), 4);
  const days = [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
    [true, false],
  ];
  assert.equal(found(broken, { rule: hat, days }), 2);
  assert.equal(found(broken, { rule: hat, days: [[false, true]] }), 0);
});

test("same-rule finds the sentence that the same cases break", () => {
  const same = { ask: "same-rule" };
  const rule = when({ star: true }, { even: true });
  const says = [
    { text: "If even, then a star", ...when({ even: true }, { star: true }) },
    { text: "If no star, then not even", ...when({ star: false }, { even: false }) },
    { text: "If not even, then no star", ...when({ even: false }, { star: false }) },
    { text: "If a star, then not even", ...when({ star: true }, { even: false }) },
  ];
  const texts = offers(...says.map((s) => s.text));
  assert.equal(found(same, { rule, says }, undefined, texts), "If not even, then no star");
  const twice = [...says, { text: "A star is always even", ...rule }];
  assert.match(String(found(same, { rule, says: twice })), /^more than one rule offered can be/);
  assert.equal(found(same, { rule, says: says.slice(0, 2) }), "no rule offered can be");
});

test("rules refuses what it does not read, each with its path", () => {
  const bad = (givens: object, scene: unknown = cards, question: object = turn) =>
    refused(question, givens, scene);
  assert.deepEqual(refused(turn, 5), ["givens: must be an object"]);
  assert.deepEqual(refused(turn, {}), [
    "scene: must-turn reads a row of cards, unless it has count and givens.showing, and the task has none",
  ]);
  assert.deepEqual(bad({}), ["givens: must hold rule, or rules, two of them, and not both"]);
  assert.deepEqual(bad({ rule: starEven, showing: [1, 2, 3, 4] }), [
    "givens.showing: the scene shows the cards",
  ]);
  assert.deepEqual(bad({ rules: [starEven] }), ["givens.rules: must hold at least 2"]);
  assert.match(bad({ rule: even })[0]!, /^givens\.rule: must be a rule, as /);
  assert.deepEqual(bad({ rule: when(even, { "more-than": 5 }) }), [
    "givens.rule: one of if and then is a test of a shape, and the other of a number",
  ]);
  const never = (test: object) => bad({ rule: when({ shape: "star" }, test) });
  const idle = ["givens.rule.then: every whole number from 1 passes it, or none does"];
  assert.deepEqual(never({ "more-than": 0 }), idle);
  assert.deepEqual(never({ "less-than": 1 }), idle);
  assert.match(never({ size: 5 })[0]!, /^givens\.rule\.then: must be a test/);
  const scene = (more: object) => bad({ rule: starEven }, { ...cards, ...more });
  assert.deepEqual(scene({ labels: ["A", "B", "C", "D", "D"] }), [
    "labels: must-turn names each card by its label, no two the same",
  ]);
  assert.deepEqual(scene({ labels: undefined }), [
    "labels: must-turn names each card by its label, no two the same",
  ]);
  assert.deepEqual(scene({ total: "9" }), ["total: must-turn reads the things and their labels"]);
  assert.deepEqual(bad({ rule: starEven }, row(star, "5")), [
    "things: must-turn reads 3 to 8 cards, each a shape or a number",
  ]);
  const word = "must be a coloured shape with no label of its own or a card with a whole number";
  assert.deepEqual(bad({ rule: starEven }, row("-5", "x", { ...star, label: "S" })), [
    `things[0]: ${word}, not card "−5"`,
    `things[1]: ${word}, not card "x"`,
    `things[2]: ${word}, not blue star S`,
  ]);
  const log = { kind: "line", style: "log", count: 3 };
  assert.deepEqual(bad({ rule: starEven }, log), [
    "style: must-turn reads cards in a row, style row, not log",
  ]);
  const count = { ...turn, count: true };
  assert.deepEqual(refused(count, { showing: [0, 0, 0, 0] }), ["givens.showing: all four are 0"]);
  assert.deepEqual(refused(count, { showing: [1, 2, 3], rule: starEven }), [
    "givens.rule: not a member of the givens of must-turn with no scene",
    "givens.showing: must hold at least 4",
  ]);
  const ask = (givens: object, ...names: string[]) =>
    refused(follows(true), givens, undefined, offers(...names));
  assert.deepEqual(
    refused({ ask: "what-follows" }, { rules: lamps }, undefined, offers("A", "B")),
    ["question.is: must be true or false"],
  );
  assert.deepEqual(ask({ rules: lamps, known: { A: 1 } }, "B", "C"), [
    'givens.known: must say what is so and what is not, as {"D": false}',
  ]);
  assert.deepEqual(ask({ rules: lamps, known: { A: true } }, "A", "Z"), [
    "options[0].text: is known already",
    "options[1].text: is none of the signs",
  ]);
  assert.deepEqual(ask({ rules: lamps }, "A"), [
    "options: what-follows answers among the names offered; offer two or more",
  ]);
  assert.deepEqual(ask({ rules: lamps, signs: ["A", "B", "C", "D", "D"] }, "A", "B"), [
    "givens.signs[4]: D stands twice",
    'givens.signs: "E" is not among them',
  ]);
  const nine = [..."ABCDEFGHI"];
  assert.deepEqual(ask({ rules: lamps, signs: nine }, "A", "B"), [
    "givens.signs: what-follows reads 2 to 8 signs",
  ]);
  const self = when({ A: true }, { A: false });
  assert.deepEqual(ask({ rules: [self] }, "A", "B"), ["givens.rules[0].then: names A, as if does"]);
  assert.deepEqual(ask({ rules: [when({ A: 1 }, { "": true })] }, "A", "B"), [
    'givens.rules[0].if: must be one name that is so or not, as {"rain": true}',
    "givens.rules[0].then: must be a text",
  ]);
  const broken = (days: unknown) => refused({ ask: "broken" }, { rule: hat, days });
  assert.match(broken([[true]])[0]!, /^givens\.days\[0\]: must be two truths, as \[true, false\]/);
  assert.deepEqual(broken([5, 2, 4]), ["givens.days: must hold at least 4"]);
  assert.deepEqual(broken([5, 2, 4, 1001]), ["givens.days[3]: must be from 0 to 1000"]);
  assert.deepEqual(refused({ ask: "broken" }, { rule: hat, days: [1, 2, 3, 4] }, cards), [
    "scene: broken reads none",
  ]);
  const says = [
    { text: "one", ...hat },
    { text: "two", ...when({ hat: true }, { sun: true }) },
  ];
  const same = (givens: object, ...texts: string[]) =>
    refused({ ask: "same-rule" }, givens, undefined, offers(...texts));
  assert.deepEqual(same({ rule: hat, says }), [
    "givens.says[1]: must be a rule of the same two names, rain and hat",
  ]);
  const fine = [says[0], { text: "three", ...hat }];
  assert.deepEqual(same({ rule: hat, says: fine }, "one", "four"), [
    "givens.says[1].text: is no option of the task",
    'givens.says: the option "four" is not among them',
  ]);
});

test("rules refuses a rule told twice, and no word of what is known", () => {
  const twice = "givens.rules[1]: tells what givens.rules[0] tells already";
  assert.deepEqual(refused(turn, { rules: [starEven, starEven] }, cards), [twice]);
  const names = offers("A", "B", "C");
  const ab = when({ A: true }, { B: true });
  const bc = when({ B: true }, { C: true });
  const ask = (givens: object) => refused(follows(true), givens, undefined, names);
  assert.deepEqual(ask({ rules: [ab, ab, bc] }), [twice]);
  // Without the second there is no first either: the same rule from its end.
  assert.deepEqual(ask({ rules: [ab, when({ B: false }, { A: false }), bc] }), [twice]);
  assert.deepEqual(ask({ rules: [ab, bc], known: null }), [
    'givens.known: must say what is so and what is not, as {"D": false}',
  ]);
  const turned = { rules: [ab, when({ B: true }, { A: true })], known: { A: true } };
  const signs = ["A", "B", "C"];
  assert.equal(found(follows(true), { ...turned, signs }, undefined, offers("B", "C")), "B");
});
