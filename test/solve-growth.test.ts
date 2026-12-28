import assert from "node:assert/strict";
import { test } from "node:test";
import { countOf, type GrowthScene, ruleNames, ruleOf } from "../src/kinds/growth.ts";
import { buildOf, type RuleName } from "../src/kinds/growth-parts.ts";
import { SceneError } from "../src/render.ts";
import { type GrowthQuestion, growthSolver } from "../src/solve/growth.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("growth") as GrowthScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("growth", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("growth", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const plain = (rule: RuleName) => ({ kind: "growth", rule });

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, GrowthQuestion, number | boolean][] = [
  [0, { ask: "count", stage: 10 }, 31],
  [1, { ask: "count", stage: 10 }, 55],
  [2, { ask: "count", stage: 10, part: "coloured" }, 44],
  [3, { ask: "stage-of", count: 100 }, 8],
  [4, { ask: "count", stage: 6 }, 51],
  [5, { ask: "stage-of", count: 70 }, 7],
  [6, { ask: "added", stage: 6 }, 30],
  [7, { ask: "perimeter", stage: 10 }, 84],
  [8, { ask: "count", stage: 5 }, 60],
  [9, { ask: "count", stage: 10 }, 21],
  [10, { ask: "count", stage: 20 }, 400],
  [11, { ask: "is-stage", count: 100 }, false],
  [12, { ask: "most", count: 100 }, 19],
  [13, { ask: "total", upto: 12 }, 364],
  [14, { ask: "stage-of", count: 48 }, 12],
  [15, { ask: "count", stage: 10 }, 165],
  [16, { ask: "count", stage: 7 }, 37],
  [17, { ask: "count", stage: 20 }, 41],
  [18, { ask: "added", stage: 5 }, 14],
  [19, { ask: "total", upto: 6 }, 56],
  [20, { ask: "count", stage: 3 }, 12],
  [21, { ask: "count", stage: 9 }, 81],
  [22, { ask: "total", upto: 10 }, 220],
  [23, { ask: "count", stage: 12 }, 234],
  [24, { ask: "count", stage: 20 }, 484],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("growth", gallery[i], question);
    const want = typeof value === "boolean" ? { truth: value } : { number: value };
    assert.deepEqual(proof.proved && proof.answer, want, `scene ${i}`);
    assert.deepEqual(unread(growthSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(30, 31, 33, 34, 40), 1],
    [1, numbers(45, 50, 55, 66, 100), 2],
    [2, numbers(36, 40, 44, 100, 144), 2],
    [3, numbers(6, 7, 8, 9, 10), 2],
    [5, numbers(5, 6, 7, 8, 10), 2],
    [6, numbers(6, 24, 30, 36, 91), 2],
    [7, numbers(40, 41, 44, 84, 88), 3],
    [12, numbers(18, 19, 20, 21, 33), 1],
    [13, numbers(78, 144, 286, 364, 455), 3],
    [14, numbers(11, 12, 13, 16, 47), 1],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "growth", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  const yesNo = {
    solver: "growth",
    scene: gallery[11],
    question: asked[11]![1],
    options: [{ truth: true }, { truth: false }],
    key: 1,
  };
  for (const turned of turns(yesNo)) assert.deepEqual(checkTask(turned), []);
});

// --- the answers against the stages built ---------------------------------------------------------

/** builtCount counts what stage k is built of, from the drawing's own pieces. */
function builtCount(rule: RuleName, k: number, part?: "coloured" | "white"): number {
  const b = buildOf(rule, k);
  if (part === "white") return b.tiles.filter((t) => t.white).length;
  if (part === "coloured") return b.tiles.filter((t) => !t.white).length;
  return b.dots.length + b.sticks.length + b.tiles.length + b.cards.length;
}

test("the answers agree with the stages built, one after another", () => {
  for (const rule of ruleNames) {
    const scene = plain(rule);
    const counts = Array.from({ length: 9 }, (_, i) => builtCount(rule, i + 1));
    for (let k = 1; k <= 9; k++) {
      assert.deepEqual(answer(scene, { ask: "count", stage: k }), { number: counts[k - 1] });
      if (k > 1)
        assert.deepEqual(answer(scene, { ask: "added", stage: k }), {
          number: counts[k - 1]! - counts[k - 2]!,
        });
      assert.deepEqual(answer(scene, { ask: "total", upto: k }), {
        number: counts.slice(0, k).reduce((m, c) => m + c, 0),
      });
    }
    // Every count up to the ninth stage's: the stage that holds it, if any, and the last that
    // can be built with it.
    for (let c = 1; c <= counts[8]!; c++) {
      const exact = counts.indexOf(c);
      const last = counts.filter((n) => n <= c).length;
      const found = prove("growth", scene, { ask: "stage-of", count: c });
      if (exact < 0) assert.equal(found.proved, false, `${rule} ${c}`);
      else assert.deepEqual(found.proved && found.answer, { number: exact + 1 }, `${rule} ${c}`);
      assert.deepEqual(answer(scene, { ask: "is-stage", count: c }), { truth: exact >= 0 });
      const most = prove("growth", scene, { ask: "most", count: c });
      if (last === 0) assert.equal(most.proved, false, `${rule} ${c}`);
      else assert.deepEqual(most.proved && most.answer, { number: last }, `${rule} ${c}`);
    }
  }
  for (const part of ["coloured", "white"] as const)
    for (let k = 1; k <= 9; k++)
      assert.deepEqual(answer(plain("tile-borders"), { ask: "count", stage: k, part }), {
        number: builtCount("tile-borders", k, part),
      });
  assert.deepEqual(answer(plain("tile-borders"), { ask: "stage-of", count: 49, part: "white" }), {
    number: 7,
  });
  assert.deepEqual(answer(plain("tile-borders"), { ask: "total", upto: 3, part: "coloured" }), {
    number: 8 + 12 + 16,
  });
});

test("each stage holds more than the one before and at least its number, so a search ends", () => {
  for (const rule of ruleNames)
    for (const part of ruleOf(rule).parts ?? [undefined])
      for (let k = 1; k <= 2000; k++) {
        const here = countOf(rule, k, part);
        assert.ok(here >= k, `${rule} ${part ?? ""} ${k}`);
        if (k > 1) assert.ok(here > countOf(rule, k - 1, part), `${rule} ${part ?? ""} ${k}`);
      }
  // A count far past the stages drawn is found as fast.
  assert.deepEqual(answer(plain("stick-squares"), { ask: "stage-of", count: 3001 }), {
    number: 1000,
  });
  assert.deepEqual(answer(plain("dot-triangles"), { ask: "most", count: 10_000_000 }), {
    number: 4471,
  });
  const none = prove("growth", plain("stick-squares"), { ask: "stage-of", count: 3000 });
  assert.equal(none.proved, false);
  assert.match(!none.proved ? none.why : "", /^no stage holds exactly 3000$/);
  const less = prove("growth", plain("tile-borders"), { ask: "most", count: 8 });
  assert.equal(less.proved, false);
  assert.match(!less.proved ? less.why : "", /^stage 1 alone holds more than 8$/);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const asks10 = { ...plain("stick-squares"), ask: 10 };
  const cases: [unknown, unknown, string[], unknown?][] = [
    [
      plain("stick-squares"),
      "count",
      ['question: must be an object with ask, as {"ask": "count"}'],
    ],
    [
      plain("stick-squares"),
      { ask: "count", stage: 3, by: 1 },
      ["question.by: not a member of a question count"],
    ],
    [
      plain("stick-squares"),
      { ask: "count", stage: 0 },
      ["question.stage: must be from 1 to 1000"],
    ],
    [plain("stick-squares"), { ask: "count" }, ["question.stage: must be a whole number"]],
    [
      plain("stick-squares"),
      { ask: "added", stage: 1 },
      ["question.stage: must be from 2 to 1000"],
    ],
    [
      plain("stick-squares"),
      { ask: "total", upto: 1001 },
      ["question.upto: must be from 1 to 1000"],
    ],
    [asks10, { ask: "count", stage: 9 }, ["question.stage: the picture asks of stage 10"]],
    [asks10, { ask: "total", upto: 9 }, ["question.upto: the picture asks of stage 10"]],
    [
      asks10,
      { ask: "stage-of", count: 31 },
      [
        "ask: the picture asks of stage 10, and stage-of asks which stage; leave the question mark out",
      ],
    ],
    [
      plain("stick-squares"),
      { ask: "most", count: 0 },
      ["question.count: must be from 1 to 10000000"],
    ],
    [
      plain("stick-squares"),
      { ask: "count", stage: 3, part: "white" },
      ["question.part: only a square of tiles with a border has parts to count apart"],
    ],
    [
      plain("tile-borders"),
      { ask: "count", stage: 3, part: "blue" },
      ["question.part: must be one of coloured, white"],
    ],
    [
      plain("dot-squares"),
      { ask: "perimeter", stage: 3 },
      ["question: perimeter measures round tiles, and these figures are of dots"],
    ],
    [plain("dot-squares"), { ask: "count", stage: 3 }, ["givens: must be an object"], 3],
    [
      plain("dot-squares"),
      { ask: "count", stage: 3 },
      ["givens.numbers: not a member of the givens of this solver, which takes none"],
      { numbers: [1] },
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are the rule and the stage asked of", () => {
  assert.deepEqual(growthSolver.check({ ask: "count", stage: 3 }, undefined, undefined), [
    "scene: count reads a growing figure, and the task has none",
  ]);
  assert.equal(growthSolver.check({ ask: "grow" }, undefined, undefined).length, 1);
  assert.equal(growthSolver.solve(undefined, { ask: "count", stage: 3 }, undefined).proved, false);
  assert.deepEqual(growthSolver.facts(gallery[0]!), ["rule", "ask"]);
  assert.deepEqual(growthSolver.facts(gallery[3]!), ["rule"]);
  // The stage the picture asks of is read by a question about that stage.
  assert.deepEqual(prove("growth", gallery[0], { ask: "count", stage: 10 }).reads, ["rule", "ask"]);
  assert.deepEqual(prove("growth", gallery[3], { ask: "count", stage: 10 }).reads, ["rule"]);
});
