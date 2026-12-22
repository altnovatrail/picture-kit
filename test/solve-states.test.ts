import assert from "node:assert/strict";
import { test } from "node:test";
import type { StatesScene } from "../src/kinds/states.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import type { Value } from "../src/solve/proof.ts";
import { unread } from "../src/solve/proof.ts";
import { type StatesQuestion, statesSolver } from "../src/solve/states.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("states") as StatesScene[];
const card = (c: string) => ({ card: c });
const bead = (b: string) => ({ ball: b });
const strip = (...row: unknown[]) => ({ kind: "states", strip: row });
const letters = (...rows: string[]) => rows.map((r) => strip(...r.split("").map((c) => card(c))));

const proof = (scene: unknown, question: unknown, choices?: unknown[]) =>
  prove("states", scene, question, undefined, choices && pictures(choices));
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const p = proof(scene, question, choices);
  return p.proved ? p.answer : p;
};
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("states", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

/** The picture options each scene of the gallery that answers among them is drawn with. */
const offered: Record<number, unknown[]> = {
  0: letters("ABD", "ABDD", "ABCABD", "ABCD", "ABCABDD"),
  4: [
    strip(bead("red"), bead("blue"), bead("green")),
    strip(bead("red"), bead("green"), bead("green"), bead("blue")),
    strip(bead("red"), bead("red"), bead("blue")),
    strip(bead("red"), bead("green")),
    strip(bead("red"), bead("blue"), bead("blue"), bead("blue")),
  ],
  12: letters("A", "B", "BB", "AAAA", "BAA"),
  13: letters("ADEFGH", "FBCGH", "ABCDGH", "CGH", "EFBCDEFGH"),
  14: letters("ABBABAAB", "ABABABAB", "ABBAABBA", "AABBABBA", "ABBABABA"),
  20: [
    strip(bead("red"), bead("green"), bead("blue")),
    strip(bead("red"), bead("green"), bead("green")),
    strip(bead("red"), bead("blue")),
    strip(bead("green"), bead("red"), bead("blue")),
    strip(bead("red"), bead("green"), bead("blue"), bead("blue")),
  ],
};

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, StatesQuestion, Value][] = [
  [0, { ask: "cannot-make" }, { letter: "D" }],
  [1, { ask: "missing" }, { thing: "nature.drop" }],
  [2, { ask: "after", steps: 10 }, { thing: "animal.rabbit" }],
  [3, { ask: "fewest" }, { number: 4 }],
  [4, { ask: "cannot-make" }, { letter: "C" }],
  [5, { ask: "count-walks", length: 5 }, { number: 4 }],
  [6, { ask: "longest" }, { number: 4 }],
  [7, { ask: "longest" }, { number: 5 }],
  [8, { ask: "count-walks", length: 8 }, { number: 6 }],
  [9, { ask: "missing" }, { thing: card("0") }],
  [10, { ask: "length-after", steps: 8 }, { number: 55 }],
  [11, { ask: "count-after", steps: 5, of: bead("red") as never }, { number: 70 }],
  [12, { ask: "cannot-make" }, { letter: "B" }],
  [13, { ask: "cannot-make" }, { letter: "C" }],
  [14, { ask: "after", steps: 3 }, { letter: "A" }],
  [15, { ask: "fewest" }, { number: 3 }],
  [16, { ask: "length-after", steps: 2 }, { number: 6 }],
  [17, { ask: "after", steps: 6 }, { thing: "nature.rose" }],
  [18, { ask: "count-after", steps: 2, of: "fruit.pear" as never }, { number: 4 }],
  [19, { ask: "after", steps: 4 }, { thing: "place.tent" }],
  [20, { ask: "after", steps: 1 }, { letter: "A" }],
  [21, { ask: "before", steps: 14 }, { thing: "place.house" }],
  [22, { ask: "after", steps: 23 }, { thing: "nature.sunflower" }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const p = proof(gallery[i], question, offered[i]);
    assert.deepEqual(p.proved && p.answer, value, `scene ${i}: ${JSON.stringify(p)}`);
    assert.deepEqual(unread(statesSolver.facts(gallery[i]!), p.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
  const tasks = [
    [3, numbers(2, 3, 4, 5, 6), 2],
    [6, numbers(2, 3, 4, 5, 6), 2],
    [10, numbers(21, 34, 55, 89, 144), 2],
    [11, numbers(29, 41, 70, 99, 169), 2],
    [15, numbers(2, 3, 4, 5, 6), 1],
    [16, numbers(2, 4, 5, 6, 8), 3],
    [18, numbers(2, 3, 4, 6, 8), 2],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "states", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  for (const i of [0, 4, 12, 13, 14, 20]) {
    const want = (asked[i]![2] as { letter: string }).letter;
    const task = {
      solver: "states",
      scene: gallery[i],
      question: asked[i]![1],
      ...pictures(offered[i]!),
      key: "ABCDE".indexOf(want),
    };
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), [], `scene ${i}`);
  }
  const things = [
    { thing: "nature.sun" },
    { thing: "nature.cloud" },
    { thing: "nature.drop" },
    { thing: "nature.rainbow" },
    { thing: "nature.snowflake" },
  ];
  const weather = {
    solver: "states",
    scene: gallery[1],
    question: asked[1]![1],
    options: things,
    key: 2,
  };
  for (const turned of turns(weather)) assert.deepEqual(checkTask(turned), []);
});

test("what cannot be told, or has no answer, is no proof", () => {
  const ring = gallery[0]!;
  const two = proof(ring, { ask: "can-make" }, letters("ABD", "ABDD"));
  assert.equal(!two.proved && two.why, "options alike all show a strip a walk writes");
  assert.deepEqual(!two.proved && two.candidates, [{ letter: "A" }, { letter: "B" }]);
  assert.deepEqual(answer(ring, { ask: "can-make" }, letters("ABD", "ABC")), { letter: "A" });
  const none = proof(ring, { ask: "can-make" }, letters("BA", "CB"));
  assert.equal(!none.proved && none.why, "no picture option shows a strip a walk writes");
  // Any state may stand in place of "?" when every state leads to every other.
  const loose = {
    kind: "states",
    states: [card("A"), card("B")],
    arrows: [
      { from: 0, to: 0 },
      { from: 0, to: 1 },
      { from: 1, to: 0 },
      { from: 1, to: 1 },
    ],
    strip: [card("A"), { ask: true }, card("B")],
  };
  const both = proof(loose, { ask: "missing" });
  assert.equal(!both.proved && both.why, "each of A, B makes a strip a walk writes");
  assert.deepEqual(!both.proved && both.candidates, [{ thing: card("A") }, { thing: card("B") }]);
  const blocked = { ...loose, arrows: [{ from: 0, to: 0 }] };
  const no = proof(blocked, { ask: "missing" });
  assert.equal(!no.proved && no.why, 'no symbol in place of "?" makes a strip a walk writes');
  const cut = {
    kind: "states",
    states: [card("A"), card("B")],
    arrows: [{ from: 1, to: 0 }],
    start: 0,
    ends: [1],
  };
  assert.equal(
    (proof(cut, { ask: "longest" }) as { why: string }).why,
    "no walk ends where a walk may end",
  );
  assert.equal(
    (proof(cut, { ask: "fewest" }) as { why: string }).why,
    "no walk reaches a double ring",
  );
  const wide = {
    kind: "states",
    states: "ABCDEFGH".split("").map((c) => card(c)),
    arrows: Array.from({ length: 24 }, (_, k) => ({
      from: k % 8,
      to: ((k % 8) + 1 + Math.floor(k / 8)) % 8,
    })),
  };
  const many = proof(wide, { ask: "count-walks", length: 12 });
  assert.equal(!many.proved && many.why, "the search stopped after 1000000 tries");
  assert.deepEqual(answer(wide, { ask: "count-walks", length: 2 }), { number: 24 });
});

test("cards of rules: rows made or not, the fewest steps, the rows after steps, and the counts", () => {
  const twice = {
    kind: "states",
    rules: [
      { from: [card("A")], to: [card("A"), card("A")] },
      { from: [card("A"), card("A")], to: [card("A")] },
    ],
    word: [card("A")],
  };
  // A row may grow past what the search follows and shrink again: "cannot" is not proved, and
  // neither is "can", for the option it cannot tell may be one the cards make too.
  const open = proof(twice, { ask: "cannot-make" }, letters("B", "AAA"));
  assert.equal(
    !open.proved && open.why,
    "the rows grow past 24 symbols and may shrink again, so it cannot tell whether A can be made",
  );
  assert.equal(proof(twice, { ask: "can-make" }, letters("B", "AAA")).proved, false);
  const alike = proof(twice, { ask: "can-make" }, letters("AAAAA", "AAA"));
  assert.equal(!alike.proved && alike.why, "options alike all show a row the cards make");
  const goal = { ...twice, strip: [card("A"), card("A"), card("A"), card("A")] };
  assert.deepEqual(answer(goal, { ask: "fewest" }), { number: 3 });
  const far = { ...twice, strip: [card("B")] };
  assert.equal(
    (proof(far, { ask: "fewest" }) as { why: string }).why,
    "the rows grow past 24 symbols and may shrink again",
  );
  const grow = {
    kind: "states",
    rules: [{ from: [card("A")], to: [card("A"), card("B")] }],
    word: [card("A")],
    strip: [card("B")],
  };
  assert.equal(
    (proof(grow, { ask: "fewest" }) as { why: string }).why,
    "no steps make the goal row",
  );
  assert.deepEqual(answer({ ...grow, strip: undefined }, { ask: "count-made", steps: 3 }), {
    number: 1,
  });
  assert.deepEqual(answer(gallery[12], { ask: "count-made", steps: 2 }), { number: 7 });
  const all = gallery[14]!;
  const long = proof(all, { ask: "after", steps: 5 }, letters("AB", "BA"));
  assert.equal(!long.proved && long.why, "the row grows past 24 symbols");
  const four = {
    kind: "states",
    rules: [{ from: [card("A")], to: [card("A"), card("A"), card("A"), card("A")] }],
    mode: "all",
    word: [card("A")],
  };
  assert.deepEqual(answer(four, { ask: "length-after", steps: 20 }), { number: 4 ** 20 });
  const huge = proof(four, { ask: "length-after", steps: 40 });
  assert.equal(!huge.proved && huge.why, "the counts pass what a number holds exactly");
  const gone = {
    kind: "states",
    rules: [
      { from: [bead("red")], to: [bead("blue")] },
      { from: [bead("blue")], to: [bead("green")] },
    ],
    mode: "all",
    word: [bead("red")],
  };
  assert.deepEqual(answer(gone, { ask: "count-after", steps: 2, of: bead("red") }), { number: 0 });
  assert.deepEqual(answer(gone, { ask: "count-after", steps: 2, of: bead("green") }), {
    number: 1,
  });
});

test("a question the picture cannot answer is refused with its path", () => {
  const [ring, weather, ball, fruit] = [gallery[0], gallery[1], gallery[2], gallery[3]];
  const [fib] = [gallery[10]];
  const cases: [unknown, unknown, string, (unknown[] | undefined)?, unknown?][] = [
    [gallery[6], { ask: "longest" }, "givens: must be an object", undefined, 3],
    [
      gallery[6],
      { ask: "widest" },
      "question.ask: must be one of can-make, cannot-make, missing, longest, fewest, count-walks, after, before, count-made, length-after, count-after",
    ],
    [
      ring,
      { ask: "can-make" },
      "choices: can-make answers by the letter of a picture option, and the task has none; give two or more",
    ],
    [
      ring,
      { ask: "can-make" },
      "choices[0]: must be a scene of states",
      [examples("die")[0], strip(card("A"))],
    ],
    [
      ring,
      { ask: "can-make" },
      "choices[1]: a picture option is a scene of states that shows a strip alone",
      [strip(card("A")), ring],
    ],
    [ring, { ask: "cannot-make" }, "choices[1]: looks the same as choices[0]", letters("AB", "AB")],
    [
      strip(card("A")),
      { ask: "longest" },
      "scene: longest reads a diagram or cards, and the scene shows a strip alone",
    ],
    [
      ring,
      { ask: "count-made", steps: 2 },
      "question.ask: count-made counts rows that cards make, and the picture is a diagram",
    ],
    [
      ring,
      { ask: "missing" },
      'strip: missing reads the "?" of a strip beneath, and the picture shows none',
    ],
    [weather, { ask: "longest" }, "strip: longest reads no strip beneath; leave it out"],
    [
      gallery[6],
      { ask: "fewest" },
      "ends: fewest counts a walk to a double ring, and the diagram has none",
    ],
    [ring, { ask: "count-walks", length: 13 }, "question.length: must be from 1 to 12"],
    [ball, { ask: "after", steps: 0 }, "question.steps: must be from 1 to 1000000"],
    [
      { ...ball, start: undefined },
      { ask: "after", steps: 3 },
      "start: after follows the walk from the start, and the diagram has none",
    ],
    [
      ring,
      { ask: "after", steps: 3 },
      "arrows: after follows the one arrow out of each state, and states[1] has 2",
    ],
    [
      fruit,
      { ask: "longest" },
      "question.ask: longest reads the walks of a diagram, and the picture shows cards",
    ],
    [
      { ...fruit, strip: undefined },
      { ask: "fewest" },
      "strip: fewest makes the goal row, the strip, and the picture shows none",
    ],
    [fruit, { ask: "count-made", steps: 2 }, "strip: count-made reads no goal row; leave it out"],
    [gallery[12], { ask: "count-made", steps: 21 }, "question.steps: must be from 1 to 20"],
    [
      fib,
      { ask: "count-made", steps: 2 },
      'mode: count-made uses one card a step, and the cards are in mode "all"',
    ],
    [fib, { ask: "after", steps: 13 }, "question.steps: must be from 1 to 12", letters("AB", "BA")],
    [
      fib,
      { ask: "after", steps: 2 },
      "choices: after answers by the letter of a picture option, and the task has none; give two or more",
    ],
    [fib, { ask: "length-after", steps: 41 }, "question.steps: must be from 1 to 40"],
    [
      gallery[12],
      { ask: "length-after", steps: 2 },
      'mode: length-after changes every symbol a step; the cards must be in mode "all"',
    ],
    [
      fib,
      { ask: "count-after", steps: 2, of: "fruit.plum" },
      'question.of: "fruit.plum" is not an object of the list',
    ],
    [
      fib,
      { ask: "count-after", steps: 2, of: card("C") },
      "question.of: no card and not the start row shows it",
    ],
  ];
  for (const [scene, question, problem, choices, givens] of cases)
    assert.equal(refused(scene, question, choices, givens)[0], problem, JSON.stringify(question));
  assert.equal(
    statesSolver.check({ ask: "longest" }, undefined, undefined)[0],
    "scene: longest reads a scene of states, and the task has none",
  );
  assert.equal(statesSolver.solve(undefined, { ask: "longest" }, undefined).proved, false);
});

test("the facts of states are each state and arrow, the start, the rings, the cards and the rows", () => {
  assert.deepEqual(statesSolver.facts(gallery[0]!), [
    "states[0]",
    "states[1]",
    "states[2]",
    "states[3]",
    "arrows[0]",
    "arrows[1]",
    "arrows[2]",
    "arrows[3]",
    "arrows[4]",
    "start",
    "ends",
  ]);
  assert.deepEqual(statesSolver.facts(gallery[3]!), ["rules[0]", "rules[1]", "word", "strip"]);
  assert.deepEqual(statesSolver.facts(gallery[10]!), ["rules[0]", "rules[1]", "word", "mode"]);
  assert.deepEqual(statesSolver.facts(strip(card("A")) as StatesScene), ["strip"]);
});

test("before walks back along the arrows from the one double ring", () => {
  const ring = gallery[21]!;
  assert.deepEqual(answer(ring, { ask: "before", steps: 1 }), { thing: "place.tent" });
  assert.deepEqual(answer(ring, { ask: "before", steps: 6 }), { thing: "place.castle" });
  const started = { ...ring, start: 0 };
  assert.ok(
    refused(started, { ask: "before", steps: 3 }).includes(
      "start: before asks where the walk started, so the diagram shows no start",
    ),
  );
  assert.ok(
    refused({ ...ring, ends: [1, 2] }, { ask: "before", steps: 3 }).includes(
      "ends: before walks back from one double ring, and the diagram needs exactly one",
    ),
  );
  const forked = { ...ring, arrows: [...ring.arrows!.slice(1), { from: 0, to: 2 }] };
  assert.ok(
    refused(forked, { ask: "before", steps: 3 }).includes(
      "arrows: before follows the one arrow into each state back, and states[1] has 1 out and 0 in",
    ),
  );
  assert.ok(
    refused(ring, { ask: "before", steps: 101 }).includes("question.steps: must be from 1 to 100"),
  );
  assert.ok(
    refused(gallery[16], { ask: "before", steps: 2 }).includes(
      "question.ask: before reads the walks of a diagram, and the picture shows cards",
    ),
  );
});
