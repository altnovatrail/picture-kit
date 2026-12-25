import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { vennSolver } from "../src/solve/venn.ts";
import { turns } from "./uses.ts";

const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("venn", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("venn", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  assert.ok(proof.proved, JSON.stringify(proof));
  return proof.answer;
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** Children with a cat, with a dog, both, and neither, in a class. */
const pets = {
  kind: "venn",
  sets: [{ label: "cat" }, { label: "dog" }],
  box: true,
  regions: [
    { in: [1], count: 6 },
    { in: [1, 2], count: 3 },
    { in: [2], count: 5 },
    { in: [], count: 4 },
  ],
};

test("count-in adds the parts the question names, inside and outside the circles", () => {
  assert.deepEqual(answer(pets, { ask: "count-in", in: [1] }), { number: 9 });
  assert.deepEqual(answer(pets, { ask: "count-in", in: [1], out: [2] }), { number: 6 });
  assert.deepEqual(answer(pets, { ask: "count-in", in: [1, 2], either: true }), { number: 14 });
  assert.deepEqual(answer(pets, { ask: "count-in", in: [], out: [1, 2] }), { number: 4 });
  assert.deepEqual(answer(pets, { ask: "count-in", in: [] }), { number: 18 });
  assert.deepEqual(ask(pets, { ask: "count-in", in: [2] }).reads, [
    "sets[0]",
    "sets[1]",
    "regions[0]",
    "regions[1]",
    "regions[2]",
    "regions[3]",
    "box",
  ]);
  const things = {
    kind: "venn",
    sets: [{ label: "red" }, { label: "circles" }],
    regions: [
      { in: [1], things: [{ shape: "square", color: "red" }] },
      {
        in: [1, 2],
        things: [
          { shape: "circle", color: "red" },
          { shape: "circle", color: "red" },
        ],
      },
      { in: [2], texts: ["7"] },
    ],
  };
  assert.deepEqual(answer(things, { ask: "count-in", in: [1, 2], either: true }), { number: 4 });
});

test("count-in finds an unknown part from the totals, or says it cannot be told", () => {
  const club = {
    kind: "venn",
    sets: [{ label: "swim" }, { label: "run" }],
    box: true,
    regions: [
      { in: [1, 2], ask: true },
      { in: [], count: 0 },
    ],
  };
  const totals = { sets: [12, 9], all: 17 };
  assert.deepEqual(answer(club, { ask: "count-in", in: [1, 2] }, totals), { number: 4 });
  assert.deepEqual(answer(club, { ask: "count-in", in: [1], out: [2] }, totals), { number: 8 });
  const loose = ask(club, { ask: "count-in", in: [1, 2] }, { sets: [12, 9] });
  assert.equal(loose.proved, false);
  assert.deepEqual(!loose.proved && loose.candidates, numbers(0, 9));
  assert.deepEqual(
    answer(club, { ask: "count-in", in: [1, 2], bound: "least" }, { sets: [12, 9] }),
    {
      number: 0,
    },
  );
  assert.deepEqual(
    answer(club, { ask: "count-in", in: [1, 2], bound: "most" }, { sets: [12, 9] }),
    {
      number: 9,
    },
  );
  const told = { kind: "venn", sets: club.sets, box: true };
  const parts = {
    sets: [12, null],
    parts: [
      { in: [1, 2], count: 5 },
      { in: [2], count: 2 },
    ],
  };
  assert.deepEqual(answer(told, { ask: "count-in", in: [1], out: [2] }, parts), { number: 7 });
  const free = ask(told, { ask: "count-in", in: [], out: [1, 2] }, parts);
  assert.deepEqual(!free.proved && free.candidates, numbers(0, 10000));
  const task = {
    solver: "venn",
    scene: club,
    question: { ask: "count-in", in: [1, 2] },
    givens: totals,
    options: numbers(3, 4, 5, 8, 21),
    key: 1,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const three = {
    kind: "venn",
    sets: [{ label: "A" }, { label: "B" }, { label: "C" }],
    regions: [
      { in: [1], count: 2 },
      { in: [1, 2], count: 1 },
      { in: [2], count: 3 },
      { in: [1, 3], count: 2 },
      { in: [1, 2, 3], ask: true },
      { in: [2, 3], count: 1 },
      { in: [3], count: 4 },
    ],
  };
  assert.deepEqual(answer(three, { ask: "count-in", in: [1, 2, 3] }, { sets: [null, null, 9] }), {
    number: 2,
  });
});

test("count-in refuses parts, sets and totals that do not fit the diagram", () => {
  assert.deepEqual(refused(pets, { ask: "count-in", in: [1, 3], out: [1] }), [
    "question.in[1]: must be from 1 to 2",
    "question.out: set 1 is in question.in too",
  ]);
  assert.deepEqual(refused(pets, { ask: "count-in", in: [1, 1], either: 1, bound: "some" }), [
    "question.in[1]: names set 1 twice",
    "question.either: must be true or false",
    "question.bound: must be one of least, most",
  ]);
  assert.deepEqual(refused(pets, { ask: "count-in", in: [], either: true }), [
    "question.either: names at least one set of question.in",
  ]);
  const open = { kind: "venn", sets: [{ label: "A" }, { label: "B" }] };
  assert.deepEqual(refused(open, { ask: "count-in", in: [1] }), [
    "regions: the diagram shows no part and the givens tell none",
  ]);
  assert.deepEqual(refused(open, { ask: "count-in", in: [1] }, { all: 5, sets: [3] }), [
    "givens.sets: must hold at least 2",
    "givens.all: how many in all are in the box; give box",
  ]);
  assert.deepEqual(
    refused(
      pets,
      { ask: "count-in", in: [1] },
      { parts: [{ in: [1], count: 2 }, 4, { in: [1], count: 1, x: 1 }] },
    ),
    [
      "givens.parts[0]: the scene draws this part as regions[0]",
      'givens.parts[1]: must be a part, as {"in": [1], "count": 4}',
      "givens.parts[2].x: not a member of a part",
      "givens.parts[2]: the scene draws this part as regions[0]",
    ],
  );
  assert.deepEqual(
    refused(
      open,
      { ask: "count-in", in: [1] },
      {
        parts: [
          { in: [], count: 2 },
          { in: [1], count: 1 },
          { in: [1], count: 3 },
        ],
      },
    ),
    [
      "givens.parts[0]: with no box, nothing stands outside the circles",
      "givens.parts[2]: tells a part told already",
    ],
  );
  const inside = {
    kind: "venn",
    sets: [{ label: "A" }, { label: "B" }],
    layout: "inside",
    regions: [{ in: [1], count: 2 }],
  };
  assert.deepEqual(
    refused(inside, { ask: "count-in", in: [1] }, { parts: [{ in: [2], count: 1 }] }),
    ["givens.parts[0].in: the picture has no such part"],
  );
  assert.deepEqual(refused(pets, { ask: "count-in", in: [1] }, { sets: [5, 8] }), [
    "givens: no way of filling the unknown parts agrees with them",
  ]);
  const wide = {
    kind: "venn",
    sets: [{ label: "A" }, { label: "B" }, { label: "C" }],
    box: true,
    regions: [{ in: [1, 2, 3], ask: true }],
  };
  assert.deepEqual(
    refused(wide, { ask: "count-in", in: [1, 2, 3] }, { sets: [90, 90, 90], all: 100 }),
    ["givens: the parts unknown leave more than 1000000 ways to try"],
  );
  assert.deepEqual(refused(undefined, { ask: "count-in", in: [1] }), [
    "scene: count-in reads a scene of venn, and the task has none",
  ]);
  assert.deepEqual(refused(pets, { ask: "count-in", in: [1] }, 3), ["givens: must be an object"]);
});

const sorted = {
  kind: "venn",
  sets: [{ label: "more than 50" }, { label: "ends in 5" }],
  box: true,
  regions: [
    { in: [1], texts: ["62", "81"] },
    { in: [1, 2], texts: ["75"] },
    { in: [2], texts: ["15", "65"] },
    { in: [], texts: ["30"] },
  ],
};
const sortTests = { tests: [{ "more-than": 50 }, { "ends-in": 5 }] };

test("misplaced finds the one shape or number that stands in the wrong part", () => {
  assert.deepEqual(answer(sorted, { ask: "misplaced" }, sortTests), { text: "65" });
  const shapes = {
    kind: "venn",
    sets: [{ label: "red" }, { label: "circles" }],
    regions: [
      { in: [1], things: [{ shape: "square", color: "red" }] },
      { in: [1, 2], things: [{ shape: "circle", color: "red" }] },
      {
        in: [2],
        things: [
          { shape: "circle", color: "blue" },
          { shape: "star", color: "blue" },
        ],
      },
    ],
  };
  const tests = { tests: [{ color: "red" }, { shape: "circle" }] };
  assert.deepEqual(answer(shapes, { ask: "misplaced" }, tests), {
    thing: { shape: "star", color: "blue" },
  });
  const right = ask(
    { ...sorted, regions: sorted.regions.slice(0, 2) },
    { ask: "misplaced" },
    sortTests,
  );
  assert.deepEqual(right.proved, false);
  assert.match(!right.proved ? right.why : "", /every thing stands where its signs put it/);
  const two = ask(
    { ...sorted, regions: [...sorted.regions.slice(0, 3), { in: [], texts: ["30", "55"] }] },
    { ask: "misplaced" },
    sortTests,
  );
  assert.deepEqual(!two.proved && two.candidates, [{ text: "65" }, { text: "55" }]);
  const task = {
    solver: "venn",
    scene: sorted,
    question: { ask: "misplaced" },
    givens: sortTests,
    options: ["62", "75", "15", "65", "30"].map((text) => ({ text })),
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("misplaced refuses labels that are not their tests' words and what a test cannot read", () => {
  assert.deepEqual(
    refused(sorted, { ask: "misplaced" }, { tests: [{ "less-than": 50 }, { odd: true }] }),
    [
      'sets[0].label: must be the words of its test, "less than 50"',
      'givens.tests[1]: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}, {"parity"}',
    ],
  );
  const mixed = {
    kind: "venn",
    sets: [{ label: "red" }],
    regions: [
      { in: [1], things: ["fruit.apple", { shape: "circle", color: "red" }] },
      { in: [], count: 2 },
    ],
    box: true,
  };
  assert.deepEqual(refused(mixed, { ask: "misplaced" }, { tests: [{ color: "red" }] }), [
    "regions[0].things[0]: a test of the sets cannot read it",
    "regions[1]: misplaced reads the things or numbers a part holds",
  ]);
  assert.deepEqual(
    refused(
      { kind: "venn", sets: [{ label: "has a 4" }] },
      { ask: "misplaced" },
      { tests: [{ "has-digit": 4 }] },
    ),
    ["regions: the diagram holds nothing to sort"],
  );
  assert.deepEqual(
    refused(
      { kind: "venn", sets: [{ label: "red" }], regions: [{ in: [1], texts: ["4"] }] },
      { ask: "misplaced" },
      { tests: [{ color: "red" }] },
    ),
    ["regions[0].texts[0]: a test of the sets cannot read it"],
  );
  assert.deepEqual(refused(sorted, { ask: "misplaced" }, { sets: [1, 2] }), [
    "givens.sets: not a member of the givens of misplaced",
  ]);
});

test("the solver names its questions and proves nothing with no scene", () => {
  assert.deepEqual(vennSolver.questions, ["count-in", "misplaced"]);
  assert.equal(vennSolver.solve(undefined, { ask: "misplaced" }, {}).proved, false);
  assert.deepEqual(vennSolver.facts({ kind: "venn", sets: [{ label: "A" }] }), ["sets[0]"]);
});

test("count-in with exactly counts those in just so many of the sets, whichever they are", () => {
  const box = {
    kind: "venn",
    sets: [{ label: "swim" }, { label: "sing" }],
    box: true,
  };
  const told = { sets: [18, 15], all: 30, parts: [{ in: [], count: 4 }] };
  assert.deepEqual(answer(box, { ask: "count-in", in: [1, 2], exactly: 1 }, told), { number: 19 });
  assert.deepEqual(answer(box, { ask: "count-in", in: [1, 2], exactly: 2 }, told), { number: 7 });
  assert.deepEqual(answer(pets, { ask: "count-in", in: [1, 2], exactly: 1 }), { number: 11 });
  assert.deepEqual(answer(pets, { ask: "count-in", in: [2], exactly: 1 }), { number: 8 });
  // Three circles, every part shown: each count by hand over the parts.
  const parts: [number[], number][] = [
    [[1], 1],
    [[2], 2],
    [[3], 4],
    [[1, 2], 8],
    [[1, 3], 16],
    [[2, 3], 32],
    [[1, 2, 3], 64],
    [[], 3],
  ];
  const three = {
    kind: "venn",
    sets: [{ label: "cat" }, { label: "dog" }, { label: "fish" }],
    box: true,
    regions: parts.map(([sets, count]) => ({ in: sets, count })),
  };
  for (const inside of [[1], [3], [1, 2], [2, 3], [1, 2, 3]])
    for (let exactly = 1; exactly <= inside.length; exactly++)
      for (const out of [[], [1], [3]]) {
        if (out.some((s) => inside.includes(s))) continue;
        const sum = parts
          .filter(([sets]) => inside.filter((s) => sets.includes(s)).length === exactly)
          .filter(([sets]) => !out.some((s) => sets.includes(s)))
          .reduce((total, [, count]) => total + count, 0);
        assert.deepEqual(answer(three, { ask: "count-in", in: inside, exactly, out }), {
          number: sum,
        });
      }
  // Unknown parts leave it open, and a bound still answers.
  const open = { sets: [6, 5] };
  const loose = ask(box, { ask: "count-in", in: [1, 2], exactly: 1 }, open);
  assert.deepEqual(!loose.proved && loose.candidates, numbers(1, 11));
  assert.deepEqual(answer(box, { ask: "count-in", in: [1, 2], exactly: 1, bound: "least" }, open), {
    number: 1,
  });
  const bad = (question: object) => refused(box, { ask: "count-in", ...question }, told);
  assert.deepEqual(bad({ in: [1, 2], exactly: 3 }), ["question.exactly: must be from 1 to 2"]);
  assert.deepEqual(bad({ in: [1, 2], exactly: 0 }), ["question.exactly: must be from 1 to 2"]);
  assert.deepEqual(bad({ in: [1, 2], exactly: 1, either: true }), [
    "question.exactly: goes without either; leave one of them out",
  ]);
  assert.deepEqual(bad({ in: [], exactly: 1 }), [
    "question.exactly: counts the sets of question.in; name at least one",
  ]);
});
