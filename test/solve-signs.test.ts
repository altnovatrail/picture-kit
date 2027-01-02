import assert from "node:assert/strict";
import { test } from "node:test";
import type { SignsScene } from "../src/kinds/signs.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { signsSolver } from "../src/solve/signs.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("signs") as SignsScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("signs", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  try {
    prove("signs", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    assert.ok(
      error.problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(error.problems)}`,
    );
    return;
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const text = (t: string): Value => ({ text: t });
const number = (n: number): Value => ({ number: n });
const texts = (...ts: string[]) => ts.map((t) => text(t));
const numbers = (...ns: number[]) => ns.map((n) => number(n));
const undecided: Option = { undecided: true };

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, { ask: "where" }, text("B"), [...texts("A", "neither", "both"), undecided]],
  [1, { ask: "where" }, text("A"), [...texts("B", "C", "none"), undecided]],
  [2, { ask: "where" }, text("C"), [...texts("A", "B", "none"), undecided]],
  [3, { ask: "where" }, text("A"), [...texts("B", "C", "D"), undecided]],
  [4, { ask: "which", are: "knights" }, text("B"), [...texts("A", "A and B", "none"), undecided]],
  [
    5,
    { ask: "which", are: "knights" },
    text("Ben"),
    [...texts("Ann", "Cat", "Ann and Cat"), undecided],
  ],
  [6, { ask: "where" }, text("B"), [...texts("A", "C", "none"), undecided]],
  [7, { ask: "where" }, text("Zed"), [...texts("Yan", "Xia", "none"), undecided]],
  [8, { ask: "which", are: "knights" }, text("Cy"), [...texts("Ari", "Bo", "Di"), undecided]],
  [9, { ask: "how-many", are: "knights" }, number(3), numbers(0, 1, 2, 4)],
  [10, { ask: "where" }, text("D"), [...texts("A", "B", "C"), undecided]],
  [
    11,
    { ask: "which", are: "liars" },
    text("Al and Cal"),
    [...texts("Bea and Dee", "Cal", "Al"), undecided],
  ],
  [12, { ask: "where" }, text("B"), [...texts("A", "C", "none"), undecided]],
  [13, { ask: "where" }, text("B"), [...texts("A", "C", "D"), undecided]],
  [14, { ask: "most", are: "knights" }, number(3), numbers(1, 2, 4, 6)],
  [15, { ask: "how-many", are: "knights" }, number(4), numbers(2, 3, 5, 6)],
  [
    16,
    { ask: "which", are: "knights" },
    text("A and E"),
    [...texts("B and D", "A, C and E", "E"), undecided],
  ],
  [17, { ask: "where" }, text("Kay"), [...texts("Ida", "Jon", "Lou"), undecided]],
  [18, { ask: "how-many", are: "liars" }, number(4), numbers(2, 3, 5, 6)],
  [19, { ask: "fewest", are: "knights" }, number(5), numbers(3, 4, 6, 10)],
  [20, { ask: "most", are: "knights" }, number(8), numbers(0, 4, 6, 12)],
  [21, { ask: "where" }, text("I"), [...texts("C", "E", "G"), undecided]],
  [22, { ask: "most", are: "knights" }, number(4), numbers(2, 3, 5, 8)],
  [23, { ask: "how-many", are: "liars" }, number(4), [...numbers(2, 3, 5), undecided]],
  [24, { ask: "where" }, text("Cid"), texts("Ann", "Bob", "Dot", "Eve")],
  [25, { ask: "where" }, text("F"), [...texts("A", "D", "E"), undecided]],
  [26, { ask: "where" }, text("C"), [...texts("A", "B", "D"), undecided]],
  [27, { ask: "where" }, text("D"), [...texts("A", "B", "C"), undecided]],
  [
    28,
    { ask: "which", are: "liars" },
    text("Ben and Cat"),
    [...texts("Ann", "Ben", "Cat"), undecided],
  ],
  [29, { ask: "where" }, text("Lev"), [...texts("Kim", "Mia", "Ned"), undecided]],
  [30, { ask: "most", are: "knights" }, number(3), numbers(0, 2, 4, 6)],
  [31, { ask: "where" }, text("Ada"), [...texts("Bo", "Cy", "Di"), undecided]],
  [32, { ask: "at-place", place: 1 }, text("Dot"), [...texts("Pip", "Kit", "Mo"), undecided]],
  [33, { ask: "which", are: "knights" }, text("Ola"), texts("Ned", "Pia", "Ola and Pia", "none")],
  [34, { ask: "where" }, text("2"), [...texts("1", "3", "none"), undecided]],
  [35, { ask: "how-many", are: "liars" }, number(3), [...numbers(2, 4, 6), undecided]],
  [
    36,
    { ask: "which", are: "knights" },
    text("2 and 4"),
    [...texts("1 and 3", "2", "4"), undecided],
  ],
  [
    37,
    { ask: "which", are: "knights" },
    text("1, 3 and 5"),
    [...texts("2", "1 and 3", "all"), undecided],
  ],
  [38, { ask: "which", are: "liars" }, text("A"), [...texts("B", "C", "B and C"), undecided]],
  [39, { ask: "most", are: "knights" }, number(8), numbers(4, 6, 7, 12)],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = {
      solver: "signs",
      scene: gallery[n],
      question,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("who tells the truth, how many lie, and the most and fewest a ring allows", () => {
  assert.deepEqual(answer(gallery[11], { ask: "truthful", of: "Cal" }), { truth: false });
  assert.deepEqual(answer(gallery[11], { ask: "truthful", of: "Eli" }), { truth: true });
  assert.deepEqual(answer(gallery[0], { ask: "which", are: "knights" }), text("none"));
  assert.deepEqual(answer(gallery[9], { ask: "which", are: "knights" }), text("B, C and D"));
  assert.deepEqual(answer(gallery[14], { ask: "fewest", are: "knights" }), number(2));
  assert.deepEqual(answer(gallery[14], { ask: "most", are: "liars" }), number(4));
  assert.deepEqual(answer(gallery[19], { ask: "most", are: "knights" }), number(6));
  assert.deepEqual(answer(gallery[23], { ask: "fewest", are: "liars" }), number(4));
  // A count the statement gives keeps only the worlds with it.
  assert.deepEqual(
    answer(gallery[19], { ask: "how-many", are: "liars" }, { knights: 6 }),
    number(4),
  );
  assert.deepEqual(
    answer(gallery[23], { ask: "how-many", are: "knights" }, { liars: 4 }),
    number(3),
  );
});

test("a question the worlds answer differently is not proved, and names what they answer", () => {
  const ring = ask(gallery[20], { ask: "how-many", are: "knights" });
  assert.ok(!ring.proved);
  assert.deepEqual(ring.candidates, numbers(0, 8));
  assert.equal(ring.why, "4 ways of telling truth from lies fit, and they answer 0 or 8");
  const task = {
    solver: "signs",
    scene: gallery[20],
    question: { ask: "how-many", are: "knights" },
    options: [undecided, ...numbers(0, 4, 8, 12)],
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const six = ask(gallery[14], { ask: "which", are: "knights" }, { knights: 3 });
  assert.ok(!six.proved);
  assert.deepEqual(six.candidates, texts("A, C and E", "B, D and F"));
  const none = ask(gallery[14], { ask: "which", are: "knights" }, { knights: 4 });
  assert.deepEqual(none, {
    proved: false,
    candidates: [],
    why: "no way of telling truth from lies fits the statements and the rule",
    reads: ["rule", "all", ...gallery[14]!.items.map((_, i) => `items[${i}]`)],
  });
  const most = ask(gallery[14], { ask: "most", are: "knights" }, { knights: 4 });
  assert.ok(!most.proved);
});

test("each wrong question or givens is refused with its path", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "who" }, undefined, "question.ask: must be one of"],
    [gallery[0], { ask: "where", are: "knights" }, undefined, "question.are: not a member"],
    [
      gallery[0],
      { ask: "which", are: "kings" },
      undefined,
      "question.are: must be one of knights, liars",
    ],
    [gallery[0], { ask: "where" }, 3, "givens: must be an object"],
    [
      gallery[0],
      { ask: "where" },
      { count: 3 },
      "givens.count: not a member of the givens of signs",
    ],
    [
      gallery[14],
      { ask: "most", are: "knights" },
      { liars: 1, knights: 1 },
      "givens: give how many liars or how many knights",
    ],
    [
      gallery[14],
      { ask: "most", are: "knights" },
      { liars: 7 },
      "givens.liars: must be from 0 to 6",
    ],
    [
      gallery[14],
      { ask: "where" },
      undefined,
      "question.ask: where asks for the prize, and the scene has none",
    ],
    [
      gallery[5],
      { ask: "truthful", of: "Dan" },
      undefined,
      "question.of: must be the label of an item: Ann, Ben, Cat",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
});

/** The questions that a statement alone may tell, each with a test file of its own. */
const told = ["two-kinds", "talk-day", "told-crowd", "round-talk"];

test("a task with no scene is refused by every question that reads the signs", () => {
  for (const ask of signsSolver.questions.filter((q) => !told.includes(q)))
    assert.ok(
      signsSolver
        .check({ ask, are: "knights", of: "A" }, undefined, undefined)
        .includes(
          `scene: ${ask} reads a scene of signs, the statements and their rule, and the task has none`,
        ),
      ask,
    );
  assert.equal(signsSolver.solve(undefined, { ask: "where" }, {}).proved, false);
});

test("the reads cover every fact of the scene: the rule, the prize and every statement", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(signsSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(signsSolver.facts(gallery[0]!), ["rule", "prize", "items[0]", "items[1]"]);
  assert.deepEqual(signsSolver.facts(gallery[14]!).slice(0, 2), ["rule", "all"]);
});
