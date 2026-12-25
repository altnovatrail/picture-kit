import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeaturesScene } from "../src/kinds/features.ts";
import { SceneError } from "../src/render.ts";
import { answerOf, featuresSolver } from "../src/solve/features.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("features") as FeaturesScene[];
type Offer = { options?: readonly unknown[]; choices?: readonly unknown[] };
const answer = (scene: unknown, question: unknown, offered?: Offer) => {
  const proof = prove("features", scene, question, undefined, offered);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, offered?: Offer) => {
  try {
    prove("features", scene, question, givens, offered);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const has = (feature: string, is: unknown, not?: boolean) =>
  not ? { feature, is, not: true } : { feature, is };
const one = (card: object) => ({ kind: "features", cards: [card] });
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** The picture options of the gallery's scenes 13 and 17, A first. */
const wugs = [
  one({ color: "purple", pattern: "spots", legs: 4 }),
  one({ color: "orange", tail: true, body: "oval", eyes: 3 }),
  one({ color: "pink", pattern: "spots", tail: true, body: "triangle", legs: 3 }),
  one({ color: "yellow", pattern: "stripes", tail: true, legs: 2 }),
  one({ color: "blue", pattern: "spots", horns: 2, body: "oval" }),
];
const gap = [
  one({ color: "red", eyes: 3, body: "triangle" }),
  one({ color: "red", eyes: 2, body: "triangle" }),
  one({ color: "blue", eyes: 3, body: "triangle" }),
  one({ color: "red", eyes: 3, body: "square" }),
  one({ color: "yellow", eyes: 3, body: "triangle" }),
];

/** The picture options of the Bips of grade 1, A first: C alone is striped with two eyes. */
const bips = [
  one({ color: "pink", pattern: "stripes", eyes: 3 }),
  one({ color: "yellow", pattern: "spots" }),
  one({ color: "green", pattern: "stripes" }),
  one({ color: "blue" }),
  one({ color: "orange", pattern: "stripes", hat: true, eyes: 3 }),
];
/** Who drew the cards of the gallery's scene 30: Zoe has horns, Max no hat, so Ivy drew B. */
const drew = {
  children: ["Zoe", "Max", "Ivy"],
  clues: [
    { who: "Zoe", has: has("horns", 0, true) },
    { who: "Max", has: has("hat", false) },
  ],
};
/** Who drew the cards of scene 31: Ana's has a tail, Ben's no spots, so Kim drew A. */
const spotted = {
  children: ["Ana", "Ben", "Kim"],
  clues: [
    { who: "Ben", not: has("pattern", "spots") },
    { who: "Ana", has: has("tail", true) },
  ],
};

/**
 * The question each scene of the gallery is drawn for, its answer, its picture options, and the
 * givens of the children who drew the cards.
 */
const cards = {
  children: ["Lia", "Max", "Noa", "Oli"],
  clues: [
    { who: "Lia", has: has("legs", 4) },
    { who: "Max", not: has("horns", 0) },
    { who: "Max", not: has("hat", true) },
    { who: "Noa", has: has("pattern", "spots") },
  ],
};
/** Who drew the cards of scene 34: Ben and Kim drew C and D, so Mia drew E and Leo is left A. */
const creatures = {
  children: ["Ana", "Ben", "Kim", "Leo", "Mia"],
  clues: [
    { who: "Ana", has: has("hat", false) },
    { who: "Ben", has: has("legs", 4) },
    { who: "Kim", has: has("legs", 4) },
    { who: "Mia", has: has("horns", 0) },
  ],
};
const asked: [number, unknown, unknown, (unknown[] | undefined)?, unknown?][] = [
  [0, { ask: "fits-rules" }, { text: "C" }],
  [1, { ask: "how-many", with: [has("pattern", "spots"), has("legs", 4)] }, { number: 3 }],
  [2, { ask: "odd-one-out" }, { text: "C" }],
  [3, { ask: "feature-of-ask", feature: "legs" }, { number: 4 }],
  [4, { ask: "belongs", yes: 0, no: 1, from: 2 }, { text: "C" }],
  [5, { ask: "count-fit" }, { number: 3 }],
  [6, { ask: "box-of", card: "D" }, { text: "3" }],
  [7, { ask: "feature-of-ask", feature: "legs" }, { number: 6 }],
  [8, { ask: "rule-of", yes: 0, no: 1 }, { text: "stripes" }],
  [9, { ask: "every", with: [has("hat", true)], has: has("tail", true) }, { truth: false }],
  [10, { ask: "feature-of-ask", feature: "legs" }, { number: 4 }],
  [11, { ask: "count-in-box", box: "Q" }, { number: 4 }],
  [12, { ask: "fits-rules" }, { text: "D" }],
  [13, { ask: "belongs", yes: 0, no: 1 }, { letter: "C" }, wugs],
  [14, { ask: "how-many", with: [has("legs", 0), has("hat", true)], either: true }, { number: 5 }],
  [15, { ask: "count-in-box", box: "3" }, { number: 3 }],
  [16, { ask: "odd-one-out" }, { text: "D" }],
  [17, { ask: "which-ask" }, { letter: "A" }, gap],
  [
    18,
    { ask: "every", with: [has("pattern", "spots"), has("horns", 2)], has: has("legs", 4) },
    { truth: false },
  ],
  [
    19,
    { ask: "rule-of", yes: "These are Quibs", no: "These are not Quibs" },
    {
      text: "2 horns and 3 legs",
    },
  ],
  [20, { ask: "belongs", yes: 0, no: 1, from: "Which is a Neb?" }, { text: "C" }],
  [21, { ask: "box-of", card: "D" }, { text: "Z" }],
  [22, { ask: "feature-of-ask", feature: "horns" }, { number: 3 }],
  [23, { ask: "count-fit" }, { number: 4 }],
  [24, { ask: "fits-rules" }, { text: "B" }],
  [25, { ask: "how-many", with: [has("pattern", "spots"), has("eyes", 2)] }, { number: 2 }],
  [26, { ask: "odd-one-out" }, { text: "D" }],
  [27, { ask: "belongs", yes: "Bips", no: "Not Bips" }, { letter: "C" }, bips],
  [28, { ask: "fits-rules" }, { text: "B" }],
  [29, { ask: "box-of", card: "C" }, { text: "1" }],
  [30, { ask: "whose", of: "C" }, { text: "Max" }, undefined, drew],
  [31, { ask: "what-of", of: "Kim" }, { text: "A" }, undefined, spotted],
  [
    32,
    { ask: "how-many", either: true, with: [has("pattern", "spots"), has("horns", 2)] },
    { number: 5 },
  ],
  [33, { ask: "whose", of: "C" }, { text: "Lia" }, undefined, cards],
  [34, { ask: "whose", of: "A" }, { text: "Leo" }, undefined, creatures],
  [35, { ask: "feature-of-ask", feature: "horns" }, { number: 1 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value, choices, givens] of asked) {
    const proof = prove("features", gallery[i], question, givens, choices && pictures(choices));
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(featuresSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "fits-rules" },
      options: texts("A", "B", "C", "D", "E"),
      key: 2,
    },
    {
      scene: gallery[8],
      question: { ask: "rule-of", yes: 0, no: 1 },
      options: texts("2 legs", "stripes", "spots", "no horns", "2 eyes"),
      key: 1,
    },
    {
      scene: gallery[10],
      question: { ask: "feature-of-ask", feature: "legs" },
      options: numbers(2, 3, 4, 5, 6),
      key: 2,
    },
    {
      scene: gallery[9],
      question: { ask: "every", with: [has("hat", true)], has: has("tail", true) },
      options: [{ truth: true }, { truth: false }],
      key: 1,
    },
    { scene: gallery[13], question: { ask: "belongs", yes: 0, no: 1 }, ...pictures(wugs), key: 2 },
    { scene: gallery[17], question: { ask: "which-ask" }, ...pictures(gap), key: 0 },
    {
      scene: gallery[21],
      question: { ask: "box-of", card: "D" },
      options: texts("W", "X", "Y", "Z", "V"),
      key: 3,
    },
    {
      // Two rules fit the groups of Zogs when the third group is left out: rule-of cannot tell.
      scene: { ...gallery[4]!, groups: gallery[4]!.groups!.slice(0, 2) },
      question: { ask: "rule-of", yes: 0, no: 1 },
      options: [...texts("2 horns", "4 legs", "spots", "1 horn"), { undecided: true }],
      key: 0,
    },
  ];
  const nobody = [{ undecided: true }, { text: "Nobody" }];
  const grade1 = [
    {
      scene: gallery[24],
      question: { ask: "fits-rules" },
      options: texts("A", "B", "C", "D", "E"),
      key: 1,
    },
    {
      scene: gallery[25],
      question: { ask: "how-many", with: [has("pattern", "spots"), has("eyes", 2)] },
      options: numbers(1, 2, 3, 4, 6),
      key: 1,
    },
    {
      scene: gallery[26],
      question: { ask: "odd-one-out" },
      options: texts("A", "B", "C", "D", "E"),
      key: 3,
    },
    {
      scene: gallery[27],
      question: { ask: "belongs", yes: "Bips", no: "Not Bips" },
      ...pictures(bips),
      key: 2,
    },
    {
      scene: gallery[30],
      question: { ask: "whose", of: "C" },
      givens: drew,
      options: [...texts("Zoe", "Max", "Ivy"), ...nobody],
      key: 1,
    },
    {
      // One clue leaves Max and Ivy for C: it cannot be told.
      scene: gallery[30],
      question: { ask: "whose", of: "C" },
      givens: { ...drew, clues: drew.clues.slice(0, 1) },
      options: [...texts("Zoe", "Max", "Ivy"), ...nobody],
      key: 3,
    },
    {
      scene: gallery[31],
      question: { ask: "what-of", of: "Kim" },
      givens: spotted,
      options: texts("A", "B", "C", "It cannot be told", "None"),
      key: 0,
    },
  ];
  for (const task of [...tasks, ...grade1])
    for (const turned of turns({ solver: "features", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("cards that keep the rules, conditions and statements", () => {
  const cards = (...looks: object[]) => ({
    kind: "features",
    cards: looks.map((l, i) => ({ label: "ABCDEF"[i], ...l })),
  });
  const ruled = {
    ...cards({ color: "red", eyes: 3 }, { color: "blue", eyes: 3 }, { color: "green" }),
    rules: [has("eyes", 3)],
  };
  assert.deepEqual(answer(ruled, { ask: "count-fit" }), { number: 2 });
  assert.deepEqual(answer(ruled, { ask: "fits-rules" }), {
    proved: false,
    candidates: texts("A", "B"),
    why: "cards A and B all keep every rule",
    reads: ["cards", "rules"],
  });
  const none = answer({ ...ruled, rules: [has("eyes", 1)] }, { ask: "fits-rules" });
  assert.ok("why" in none && none.why === "no card keeps every rule");
  const plain = cards({ color: "red", hat: true }, { color: "blue" }, { color: "red", legs: 0 });
  assert.deepEqual(
    answer(plain, { ask: "how-many", with: [has("color", "red"), has("hat", true, true)] }),
    { number: 1 },
  );
  assert.deepEqual(
    answer(plain, { ask: "how-many", with: [has("legs", 0), has("hat", true)], either: true }),
    { number: 2 },
  );
  assert.deepEqual(
    answer(plain, { ask: "every", with: [has("color", "red")], has: has("eyes", 2) }),
    { truth: true },
  );
  const vacuous = answer(plain, { ask: "every", with: [has("horns", 3)], has: has("eyes", 2) });
  assert.ok("why" in vacuous && vacuous.why === "no creature has 3 horns");
});

test("the odd one out is the one card that differs in a feature all the others share", () => {
  const row = (...looks: object[]) => ({
    kind: "features",
    cards: looks.map((l, i) => ({ label: "ABCDEF"[i], ...l })),
  });
  assert.deepEqual(
    answer(row({ color: "red" }, { color: "red" }, { color: "blue" }, { color: "red" }), {
      ask: "odd-one-out",
    }),
    { text: "C" },
  );
  // Each of two cards differs alone, in a feature of its own: it cannot be told.
  const two = answer(
    row({ color: "red" }, { color: "red", eyes: 3 }, { color: "blue" }, { color: "red" }),
    { ask: "odd-one-out" },
  );
  assert.ok("why" in two);
  assert.deepEqual(two.candidates, texts("B", "C"));
  assert.equal(two.why, "cards B and C each differ alone in a feature");
  const none = answer(
    row({ color: "red" }, { color: "blue" }, { color: "red" }, { color: "blue" }),
    {
      ask: "odd-one-out",
    },
  );
  assert.ok("why" in none && none.why === "no card differs alone in a feature the others share");
});

test("groups: the rule that fits, and the creature that keeps it", () => {
  const groups = (yes: object[], no: object[], among?: object[]) => ({
    kind: "features",
    groups: [
      { title: "Zogs", cards: yes },
      { title: "Not Zogs", cards: no },
      ...(among ? [{ title: "Which?", cards: among }] : []),
    ],
  });
  // A rule of one condition with not: every creature that is not a Zog is red.
  const notRed = groups(
    [{ color: "blue" }, { color: "green", legs: 4 }],
    [{ color: "red" }, { color: "red", legs: 4 }],
  );
  assert.deepEqual(answer(notRed, { ask: "rule-of", yes: "Zogs", no: "Not Zogs" }), {
    text: "not red",
  });
  // No rule of one or two conditions tells two creatures alike apart.
  const alike = groups([{ color: "blue" }], [{ color: "blue" }], [{ label: "A", color: "red" }]);
  const nothing = answer(alike, { ask: "belongs", yes: 0, no: 1, from: 2 });
  assert.ok("why" in nothing && nothing.why === "no rule of one or two conditions fits the groups");
  // Two rules fit, and each picks a different creature among the third group.
  const split = groups(
    [{ color: "blue", eyes: 3 }],
    [{ color: "red" }],
    [
      { label: "A", color: "blue" },
      { label: "B", color: "green", eyes: 3 },
    ],
  );
  const either = answer(split, { ask: "belongs", yes: 0, no: 1, from: 2 });
  assert.ok("why" in either);
  assert.match(either.why, /^rules that fit pick A or B$/);
  // A rule that picks none of them is set aside; none left picks one.
  const missed = groups(
    [
      { color: "blue", eyes: 3 },
      { color: "blue", eyes: 3, legs: 4 },
    ],
    [{ color: "red", eyes: 3 }, { color: "blue" }],
    [
      { label: "A", color: "green" },
      { label: "B", color: "pink" },
    ],
  );
  const lost = answer(missed, { ask: "belongs", yes: 0, no: 1, from: 2 });
  assert.ok("why" in lost && lost.why === "no rule that fits picks one creature among them");
  // No one condition fits, and four rules of two do: which is meant cannot be told.
  const named = { ...missed, groups: missed.groups.slice(0, 2) };
  const four = answer(named, { ask: "rule-of", yes: 0, no: 1 });
  assert.ok("why" in four);
  assert.deepEqual(
    four.candidates,
    texts("not red and not 2 eyes", "not red and 3 eyes", "blue and not 2 eyes", "blue and 3 eyes"),
  );
  assert.match(four.why, /^the rules not red and not 2 eyes, .* all fit$/);
});

test("the card with a question mark: a part that repeats, rows and columns", () => {
  const row = (...cards: object[]) => ({ kind: "features", cards });
  const q = { ask: true };
  // A part of two repeats; the "?" may stand inside the row.
  const inside = row({ color: "red" }, { color: "blue" }, q, { color: "blue" }, { color: "red" });
  assert.deepEqual(answer(inside, { ask: "feature-of-ask", feature: "color" }), { text: "red" });
  assert.deepEqual(answer(inside, { ask: "feature-of-ask", feature: "hat" }), { truth: false });
  // Three cards and a "?" show no part twice.
  const short = answer(row({ color: "red" }, { color: "blue" }, { color: "green" }, q), {
    ask: "feature-of-ask",
    feature: "color",
  });
  assert.ok("why" in short && short.why === 'no rule of the cards tells the color at the "?"');
  // In a grid, a colour along each row, bodies that each row holds once, and legs no rule tells.
  const grid = {
    kind: "features",
    perRow: 2,
    cards: [
      { color: "red", body: "square", legs: 2 },
      { color: "red", body: "oval", legs: 4 },
      { color: "blue", body: "oval", legs: 3 },
      q,
    ],
  };
  assert.deepEqual(answer(grid, { ask: "feature-of-ask", feature: "body" }), { text: "square" });
  const legs = answer(grid, { ask: "feature-of-ask", feature: "legs" });
  assert.ok("why" in legs && legs.why === 'no rule of the cards tells the legs at the "?"');
  assert.deepEqual(answer(grid, { ask: "feature-of-ask", feature: "color" }), { text: "blue" });
  assert.deepEqual(answer(grid, { ask: "feature-of-ask", feature: "mouth" }), { text: "a smile" });
  // Picture options: none has what the rules tell, or two do.
  const options = [one({ color: "green" }), one({ color: "pink" })];
  const missing = answer(grid, { ask: "which-ask" }, pictures(options));
  assert.ok("why" in missing);
  assert.equal(missing.why, 'no picture option has every feature the rules tell at the "?"');
  const two = answer(
    grid,
    { ask: "which-ask" },
    pictures([
      one({ color: "blue", body: "square", legs: 1 }),
      one({ color: "blue", body: "square", legs: 5 }),
    ]),
  );
  assert.ok("why" in two && two.why === "options A and B all have what the rules tell");
});

test("who drew which card: every way to give the cards that keeps the clues", () => {
  const three = gallery[30]!;
  const ask = (question: unknown, givens: unknown) => {
    const proof = prove("features", three, question, givens);
    return proof.proved ? proof.answer : proof;
  };
  assert.deepEqual(ask({ ask: "what-of", of: "Ivy" }, drew), { text: "B" });
  assert.deepEqual(ask({ ask: "whose", of: 0 }, drew), { text: "Zoe" });
  assert.deepEqual(ask({ ask: "whose", of: "A" }, { ...drew, clues: drew.clues.slice(1) }), {
    proved: false,
    candidates: texts("Zoe", "Ivy"),
    why: "the clues allow Zoe or Ivy",
    reads: ["cards"],
  });
  // Two children cannot both have the one card with horns.
  assert.deepEqual(
    ask(
      { ask: "whose", of: "A" },
      {
        ...drew,
        clues: [drew.clues[0], { who: "Ivy", has: has("horns", 2) }],
      },
    ),
    {
      proved: false,
      candidates: [],
      why: "no way to give each child one card keeps every clue",
      reads: ["cards"],
    },
  );
  assert.deepEqual(unread(featuresSolver.facts(three), ["cards"]), []);
  const cases: [unknown, unknown, string][] = [
    [{ ask: "whose", of: "C" }, undefined, "givens: must be an object with children and clues"],
    [{ ask: "whose", of: "C" }, { ...drew, n: 1 }, "givens.n: not a member"],
    [{ ask: "whose", of: "C" }, { ...drew, children: ["Zoe"] }, "givens.children: "],
    [
      { ask: "whose", of: "C" },
      { ...drew, children: ["Zoe", "Zoe", "Ivy"] },
      "givens.children: two children share a name",
    ],
    [
      { ask: "whose", of: "C" },
      { ...drew, children: ["Zoe", "Max"] },
      "givens.children: 2 children drew 3 cards; each drew one card",
    ],
    [{ ask: "whose", of: "C" }, { ...drew, clues: [] }, "givens.clues: "],
    [{ ask: "whose", of: "C" }, { ...drew, clues: ["Zoe"] }, "givens.clues[0]: must be a clue"],
    [
      { ask: "whose", of: "C" },
      { ...drew, clues: [{ who: "Tom", has: has("hat", true) }] },
      "givens.clues[0].who: must be the name of one of givens.children",
    ],
    [
      { ask: "whose", of: "C" },
      { ...drew, clues: [{ who: "Zoe" }] },
      "givens.clues[0]: a clue has one of has and not",
    ],
    [
      { ask: "whose", of: "C" },
      { ...drew, clues: [{ who: "Zoe", has: has("hat", true), not: has("hat", true) }] },
      "givens.clues[0]: a clue has one of has and not",
    ],
    [
      { ask: "whose", of: "C" },
      { ...drew, clues: [{ who: "Zoe", has: { feature: "wings", is: 2 } }] },
      "givens.clues[0].has.feature: ",
    ],
    [
      { ask: "whose", of: "C" },
      { ...drew, clues: [{ who: "Zoe", not: { feature: "eyes", is: 9 } }] },
      "givens.clues[0].not.is: ",
    ],
    [{ ask: "whose", of: "Q" }, drew, "question.of: none of cards is labelled Q"],
    [
      { ask: "what-of", of: "Tom" },
      drew,
      "question.of: must be the name of one of the children, Zoe, Max, Ivy",
    ],
  ];
  for (const [question, givens, problem] of cases) {
    const got = refused(three, question, givens);
    assert.ok(
      got.some((p) => p.startsWith(problem)),
      `${problem}\n${got.join("\n")}`,
    );
  }
  assert.ok(
    refused(
      { kind: "features", cards: [{ color: "red" }, { color: "blue" }] },
      { ask: "whose", of: 0 },
      {
        children: ["Zoe", "Max"],
        clues: [{ who: "Zoe", has: has("hat", true) }],
      },
    ).includes("cards[0]: whose answers by a card's label, and this card has none"),
  );
});

test("the answer of a feature's value", () => {
  assert.deepEqual(
    [
      answerOf("eyes", 2),
      answerOf("tail", true),
      answerOf("color", "gray"),
      answerOf("body", "triangle"),
      answerOf("body", "oval"),
      answerOf("pattern", "plain"),
      answerOf("mouth", "sad"),
    ],
    [
      { number: 2 },
      { truth: true },
      { text: "grey" },
      { text: "triangular" },
      { text: "oval" },
      { text: "no pattern" },
      { text: "a sad mouth" },
    ],
  );
});

test("a question is refused when the scene cannot answer it", () => {
  const ruled = gallery[0]!;
  const rows = gallery[1]!;
  const zogs = gallery[4]!;
  const sorted = gallery[6]!;
  const grid = gallery[10]!;
  const cases: [unknown, unknown, string, Offer?][] = [
    [
      ruled,
      { ask: "which" },
      "question.ask: must be one of fits-rules, count-fit, how-many, every, odd-one-out, rule-of, belongs, feature-of-ask, which-ask, box-of, count-in-box, whose, what-of",
    ],
    [
      ruled,
      { ask: "fits-rules", card: "A" },
      "question.card: not a member of a question fits-rules",
    ],
    [rows, { ask: "count-fit" }, "rules: count-fit reads the rules, and there are none"],
    [ruled, { ask: "odd-one-out" }, "rules: odd-one-out reads no rules; leave them out"],
    [rows, { ask: "box-of", card: 0 }, "tree: box-of reads a tree, and there is none"],
    [sorted, { ask: "odd-one-out" }, "tree: odd-one-out reads no tree; leave it out"],
    [
      zogs,
      { ask: "how-many", with: [has("eyes", 2)] },
      "cards: how-many reads loose cards, and the scene has groups",
    ],
    [
      rows,
      { ask: "rule-of", yes: 0, no: 1 },
      "groups: rule-of reads groups of cards, and the scene has loose cards",
    ],
    [
      rows,
      { ask: "which-ask" },
      "cards: which-ask asks of the card with a question mark, and there is none",
    ],
    [
      grid,
      { ask: "odd-one-out" },
      "cards: odd-one-out reads creatures, and a card shows a question mark",
    ],
    [
      rows,
      { ask: "odd-one-out" },
      "cards[0]: odd-one-out answers by a card's label, and this card has none",
    ],
    [
      {
        kind: "features",
        cards: [
          { label: "A", color: "red" },
          { label: "B", color: "blue" },
        ],
      },
      { ask: "odd-one-out" },
      "cards: odd-one-out needs three cards or more",
    ],
    [rows, { ask: "how-many", with: [] }, "question.with: must hold at least 1"],
    [
      rows,
      { ask: "how-many", with: [has("eyes", 2), has("eyes", 1), has("eyes", 3), has("legs", 2)] },
      "question.with: must hold at most 3",
    ],
    [rows, { ask: "how-many", with: [has("eyes", 4)] }, "question.with[0].is: must be from 1 to 3"],
    [
      rows,
      { ask: "how-many", with: [has("eyes", 2)], either: 1 },
      "question.either: must be true or false",
    ],
    [
      rows,
      { ask: "every", with: [has("eyes", 2)], has: { feature: "nose" } },
      "question.has.feature: must be one of body, color, eyes, mouth, horns, legs, pattern, hat, tail",
    ],
    [
      grid,
      { ask: "feature-of-ask", feature: "nose" },
      "question.feature: must be one of body, color, eyes, mouth, horns, legs, pattern, hat, tail",
    ],
    [
      {
        kind: "features",
        perRow: 3,
        cards: [{ color: "red" }, { color: "red" }, { color: "red" }, { ask: true }],
      },
      { ask: "feature-of-ask", feature: "color" },
      'perRow: the cards round the "?" fill a grid, rows of the same length, 2 or more',
    ],
    [
      grid,
      { ask: "which-ask" },
      "choices: which-ask answers by the letter of a picture option, and the task has none; give two or more",
    ],
    [
      grid,
      { ask: "which-ask" },
      "choices[1]: a picture option is one creature, its card alone",
      pictures([
        one({ color: "red" }),
        { kind: "features", cards: [{ color: "red" }, { color: "blue" }] },
      ]),
    ],
    [
      grid,
      { ask: "which-ask" },
      "choices[1]: looks the same as choices[0]",
      pictures([one({ color: "red" }), one({ color: "red", eyes: 2 })]),
    ],
    [
      grid,
      { ask: "which-ask" },
      "choices[0]: must be a scene of features",
      pictures([
        { kind: "die", standard: true, dice: [{ top: 1, front: 2, right: 3 }] },
        one({ color: "red" }),
      ]),
    ],
    [sorted, { ask: "box-of", card: "Q" }, "question.card: none of cards is labelled Q"],
    [sorted, { ask: "count-in-box", box: "9" }, "question.box: no box of the tree is labelled 9"],
    [
      zogs,
      { ask: "rule-of", yes: 0, no: 0 },
      "question.no: the creatures that have the name and those that do not are two groups",
    ],
    [zogs, { ask: "rule-of", yes: "Zogs", no: 1 }, "question.yes: none of groups is labelled Zogs"],
    [
      zogs,
      { ask: "rule-of", yes: 0, no: 1 },
      "groups[2]: rule-of reads no more groups than it names; leave it out",
    ],
    [
      zogs,
      { ask: "belongs", yes: 0, no: 1 },
      "question.from: name the group to choose from, or offer picture options",
    ],
    [
      zogs,
      { ask: "belongs", yes: 0, no: 1, from: 1 },
      "question.from: the group to choose from is a third group",
    ],
    [
      zogs,
      { ask: "belongs", yes: 0, no: 1, from: 2 },
      "question.from: the creatures to choose from are the picture options",
      pictures(wugs),
    ],
    [
      {
        ...zogs,
        groups: [
          zogs.groups![0],
          zogs.groups![1],
          { cards: [{ color: "red" }, { color: "blue" }] },
        ],
      },
      { ask: "belongs", yes: 0, no: 1, from: 2 },
      "groups[2].cards[0]: belongs answers by a card's label, and this card has none",
    ],
    [
      { ...zogs, groups: [{ cards: [{ color: "red" }, { ask: true }] }, zogs.groups![1]] },
      { ask: "rule-of", yes: 0, no: 1 },
      "groups[0]: the creatures of the name show no question mark",
    ],
    [
      ruled,
      { ask: "fits-rules" },
      "givens.n: not a member of the givens of this solver, which takes none",
    ],
  ];
  for (const [scene, question, problem, offered] of cases) {
    const givens = problem.startsWith("givens") ? { n: 1 } : undefined;
    const got = refused(scene, question, givens, offered);
    assert.ok(got.includes(problem), `${problem}\n${got.join("\n")}`);
  }
});

test("a task with no scene is refused, and the facts are every card, title, rule and tree", () => {
  assert.deepEqual(featuresSolver.check({ ask: "odd-one-out" }, undefined, undefined), [
    "scene: odd-one-out reads a scene of features, the cards, and the task has none",
  ]);
  assert.equal(featuresSolver.check("odd", undefined, undefined).length, 1);
  assert.deepEqual(featuresSolver.solve(undefined, { ask: "odd-one-out" }, undefined), {
    proved: false,
    candidates: [],
    why: "the solver reads a scene, and there is none",
    reads: [],
  });
  assert.deepEqual(featuresSolver.facts(gallery[4]!).slice(0, 5), [
    "groups[0].title",
    "groups[0].cards[0]",
    "groups[0].cards[1]",
    "groups[0].cards[2]",
    "groups[1].title",
  ]);
  assert.deepEqual(featuresSolver.facts(gallery[0]!).slice(-3), [
    "cards[5]",
    "rules[0]",
    "rules[1]",
  ]);
  assert.deepEqual(featuresSolver.facts(gallery[6]!).slice(-2), ["cards[4]", "tree"]);
  const task = {
    solver: "features",
    scene: { ...gallery[2]!, cards: gallery[2]!.cards!.map((c) => ({ ...c })) },
    question: { ask: "odd-one-out" },
    options: texts("A", "B", "C", "D", "E"),
    key: 2,
  };
  assert.deepEqual(checkTask(task), []);
  // The scene shows rules the question does not read: refused before the gate.
  assert.deepEqual(checkTask({ ...task, scene: { ...task.scene, rules: [has("eyes", 2)] } }), [
    "rules: odd-one-out reads no rules; leave them out",
  ]);
});

test("how-many with exactly counts the cards that keep just so many conditions", () => {
  const card = (horns: number, spots: boolean, hat: boolean) => ({
    ...gallery[1]!.cards![0]!,
    label: undefined,
    horns,
    pattern: spots ? "spots" : "plain",
    hat,
  });
  const scene = {
    kind: "features",
    cards: [card(2, true, false), card(2, false, true), card(0, true, false), card(2, true, true)],
  };
  const signs = [has("horns", 2), has("pattern", "spots"), has("hat", true)];
  const count = (exactly: number) =>
    answer(scene, { ask: "how-many", with: signs, exactly }) as { number: number };
  assert.deepEqual(
    [1, 2, 3].map((k) => count(k).number),
    [1, 2, 1],
  );
  assert.deepEqual(count(3), answer(scene, { ask: "how-many", with: signs }));
  const why = (more: object) => refused(scene, { ask: "how-many", with: signs, ...more });
  assert.deepEqual(why({ exactly: 4 }), ["question.exactly: must be from 1 to 3"]);
  assert.deepEqual(why({ exactly: 0, either: true }), [
    "question.exactly: goes without either; leave one of them out",
    "question.exactly: must be from 1 to 3",
  ]);
  const twice = [has("hat", true), has("hat", false, true)];
  assert.deepEqual(why({ with: twice, exactly: 1 }), [
    "question.with[1]: is question.with[0] again, which exactly counts once",
  ]);
  assert.deepEqual(why({ with: [has("horns", 9)], exactly: 1 }).length, 1);
});
