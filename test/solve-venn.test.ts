import assert from "node:assert/strict";
import { test } from "node:test";
import { check, SceneError } from "../src/render.ts";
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
  assert.deepEqual(refused(undefined, { ask: "count-in", in: [1] }), [
    "scene: count-in reads a scene of venn, and the task has none",
  ]);
  assert.deepEqual(refused(pets, { ask: "count-in", in: [1] }, 3), ["givens: must be an object"]);
});

const three = (more: object = {}) => ({
  kind: "venn",
  sets: [{ label: "swim" }, { label: "row" }, { label: "climb" }],
  ...more,
});

test("count-in reads totals told over several parts", () => {
  const middle = three({ regions: [{ in: [1, 2, 3], count: 4 }] });
  const givens = {
    sets: [31, null, null],
    totals: [
      { in: [1, 2], count: 12 },
      { in: [1, 3], count: 10 },
    ],
  };
  const only = { ask: "count-in", in: [1], out: [2, 3] };
  assert.deepEqual(answer(middle, only, givens), { number: 13 });
  const boxed = three({ box: true });
  const outside = { ask: "count-in", in: [], out: [1, 2, 3] };
  const some = { sets: [21, 18, 16], all: 45, parts: [{ in: [1, 2, 3], count: 4 }] };
  const two = { in: [1, 2, 3], exactly: 2, count: 9 };
  assert.deepEqual(answer(boxed, outside, { ...some, totals: [two] }), { number: 7 });
  // "15 do not swim" and "38 did at least one", of 45.
  const more = [
    { in: [], out: [1], count: 24 },
    { in: [1, 2, 3], either: true, count: 38 },
  ];
  assert.deepEqual(answer(boxed, outside, { all: 45, totals: more }), { number: 7 });
  assert.deepEqual(answer(boxed, { ask: "count-in", in: [1] }, { all: 45, totals: more }), {
    number: 21,
  });
  for (const t of turns({
    solver: "venn",
    scene: middle,
    question: only,
    givens,
    options: numbers(9, 13, 17, 19, 31),
    key: 1,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("count-in solves three circles of any total, by the least and the most", () => {
  const boxed = three({ box: true });
  const all3 = { ask: "count-in", in: [1, 2, 3] };
  const least = (sets: number[], all: number) =>
    answer(boxed, { ...all3, bound: "least" }, { sets, all });
  assert.deepEqual(least([45, 44, 42], 50), { number: 31 });
  assert.deepEqual(least([170, 150, 160], 200), { number: 80 });
  assert.deepEqual(least([2600, 2400, 2500], 3000), { number: 1500 });
  assert.deepEqual(least([10000, 9999, 9998], 10000), { number: 9997 });
  const loose = ask(boxed, all3, { sets: [90, 90, 90], all: 100 });
  assert.deepEqual(!loose.proved && loose.candidates, numbers(70, 90));
  const told = { sets: [160, 140, 120], all: 300, parts: [{ in: [1, 2, 3], count: 20 }] };
  const none = { ask: "count-in", in: [], out: [1, 2, 3] };
  assert.deepEqual(answer(boxed, { ...none, bound: "most" }, told), { number: 100 });
  assert.deepEqual(answer(boxed, { ...none, bound: "least" }, told), { number: 0 });
});

test("the most of a part that no total holds is refused, and its least is none", () => {
  const boxed = three({ box: true });
  const q = (more: object) => ({ ask: "count-in", ...more });
  const why = (place: string) => [
    `question.bound: no total holds the part ${place}, so nothing tells the most that stand there`,
  ];
  const sets = [9, 8, null];
  const most = (more: object, givens: object = { sets }) =>
    refused(boxed, q({ ...more, bound: "most" }), givens);
  assert.deepEqual(most({ in: [], out: [1, 2, 3] }), why("outside every circle"));
  assert.deepEqual(most({ in: [3], out: [1, 2] }), why("inside set 3 alone"));
  assert.deepEqual(most({ in: [] }), why("inside set 3 alone"));
  assert.deepEqual(
    most({ in: [1, 2], out: [3] }, { sets: [null, null, 5] }),
    why("inside sets 1 and 2 alone"),
  );
  // The least is still told, the most of parts that totals hold too, and all in the box holds each.
  assert.deepEqual(answer(boxed, q({ in: [3], out: [1, 2], bound: "least" }), { sets }), {
    number: 0,
  });
  assert.deepEqual(answer(boxed, q({ in: [1, 2, 3], bound: "most" }), { sets }), { number: 8 });
  assert.deepEqual(answer(boxed, q({ in: [3], out: [1, 2], bound: "most" }), { sets, all: 20 }), {
    number: 11,
  });
});

test("a total that tells nothing new, or fits no whole numbers, is refused", () => {
  const boxed = three({ box: true });
  const q = { ask: "count-in", in: [1] };
  const why = (scene: unknown, totals: unknown, more: object = {}) =>
    refused(scene, q, { ...more, totals });
  assert.deepEqual(
    why(
      boxed,
      [
        { in: [1], count: 5 },
        { in: [], count: 9 },
        { in: [1, 2, 3], exactly: 3, count: 2 },
        { in: [1, 2, 3], count: 2 },
      ],
      { sets: [5, null, null], all: 9 },
    ),
    [
      "givens.totals[0]: adds the very parts of givens.sets[0]",
      "givens.totals[1]: adds the very parts of givens.all",
      "givens.totals[3]: adds the very parts of givens.totals[2]",
    ],
  );
  // With no box nothing stands outside, so "at least one" is the whole picture.
  assert.deepEqual(
    why(three(), [
      { in: [1, 2, 3], either: true, count: 8 },
      { in: [], count: 8 },
      { in: [], out: [1, 2, 3], count: 0 },
    ]),
    [
      "givens.totals[1]: adds the very parts of givens.totals[0]",
      "givens.totals[2]: names no part of the picture",
    ],
  );
  assert.deepEqual(why(three({ layout: "apart" }), [{ in: [1, 2], count: 1 }]), [
    "givens.totals[0]: names no part of the picture",
  ]);
  const both = {
    parts: [
      { in: [1, 2], count: 3 },
      { in: [1, 2, 3], count: 2 },
    ],
  };
  assert.deepEqual(why(boxed, [{ in: [1, 2], count: 5 }], both), [
    "givens.totals[0]: adds parts told already, one by one",
  ]);
  // Twice those in two circles, 9, is no even number.
  assert.deepEqual(
    why(
      three(),
      [
        { in: [1, 2, 3], exactly: 1, count: 10 },
        { in: [1, 2, 3], exactly: 3, count: 0 },
      ],
      { sets: [7, 6, 6] },
    ),
    ["givens: no way of filling the unknown parts agrees with them"],
  );
  assert.deepEqual(
    why(boxed, [
      4,
      { in: [1, 4], out: [1], either: true, exactly: 1, count: 10001 },
      { in: [], exactly: 1, count: 1, x: 1 },
      { in: [1, 2], exactly: 3, count: 1 },
    ]),
    [
      'givens.totals[0]: must be a total, as {"in": [1, 2], "count": 12}',
      "givens.totals[1].in[1]: must be from 1 to 3",
      "givens.totals[1].out: set 1 is in givens.totals[1].in too",
      "givens.totals[1].exactly: goes without either; leave one of them out",
      "givens.totals[1].count: must be from 0 to 10000",
      "givens.totals[2].x: not a member of a total",
      "givens.totals[2].exactly: counts the sets of givens.totals[2].in; name at least one",
      "givens.totals[3].exactly: must be from 1 to 2",
    ],
  );
  assert.deepEqual(why(boxed, []), ["givens.totals: must hold at least 1"]);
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
      'givens.tests[1]: must be a test, one of {"color"}, {"shape"}, {"more-than"}, {"less-than"}, {"ends-in"}, {"has-digit"}, {"parity"}, {"leaves"}',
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

test("misplaced sorts numbers by who can share them, and a leftover has no words", () => {
  const scene = {
    kind: "venn",
    sets: [{ label: "shared by 3" }, { label: "shared by 100" }],
    box: true,
    regions: [
      { in: [1], texts: ["27", "111"] },
      { in: [1, 2], texts: ["900"] },
      { in: [2], texts: ["1000", "2700"] },
      { in: [], texts: ["35"] },
    ],
  };
  const by = (n: number, left = 0) => ({ leaves: { by: n, left } });
  assert.deepEqual(check(scene, { sheet: "narrow" }), []);
  assert.deepEqual(answer(scene, { ask: "misplaced" }, { tests: [by(3), by(100)] }), {
    text: "2700",
  });
  assert.deepEqual(refused(scene, { ask: "misplaced" }, { tests: [by(3, 1), by(10)] }), [
    'givens.tests[0].leaves.left: must be 0, for "shared by" says that nothing is left',
    'sets[1].label: must be the words of its test, "shared by 10"',
  ]);
});

test("count-in with at-least counts those in so many of the sets or more, whichever they are", () => {
  const three = {
    kind: "venn",
    sets: [{ label: "tail" }, { label: "bell" }, { label: "ribbon" }],
    box: true,
  };
  const two = { ask: "count-in", in: [1, 2, 3], "at-least": 2 };
  // 93 in the three lists for 40 kites: 26 in all three, 1 in just two and 13 in one.
  const kites = { all: 40, sets: [33, 31, 29] };
  assert.deepEqual(answer(three, { ...two, bound: "least" }, kites), { number: 27 });
  const open = ask(three, two, kites);
  assert.deepEqual(!open.proved && open.candidates, numbers(27, 40));
  // A total told by at-least, and the same of one circle or more as either.
  const told = { all: 30, totals: [{ in: [1, 2, 3], "at-least": 2, count: 12 }] };
  assert.deepEqual(answer(three, two, told), { number: 12 });
  assert.deepEqual(
    answer(three, { ask: "count-in", in: [1, 2, 3], exactly: 2, bound: "most" }, told),
    { number: 12 },
  );
  assert.deepEqual(
    answer(pets, { ask: "count-in", in: [1, 2], "at-least": 1 }),
    answer(pets, { ask: "count-in", in: [1, 2], either: true }),
  );
  assert.deepEqual(answer(pets, { ask: "count-in", in: [1], "at-least": 1 }), { number: 9 });
  assert.deepEqual(answer(pets, { ask: "count-in", in: [1], out: [2], "at-least": 1 }), {
    number: 6,
  });
  const bad = (question: object, givens: object = kites) =>
    refused(three, { ask: "count-in", ...question }, givens);
  for (const least of [0, 4, 1.5])
    assert.match(bad({ ...two, "at-least": least })[0]!, /^question\.at-least: must be /);
  const one = "goes without either and exactly; give one of the three";
  assert.deepEqual(bad({ ...two, either: true }), [`question.at-least: ${one}`]);
  assert.deepEqual(bad({ ...two, exactly: 2 }), [`question.at-least: ${one}`]);
  assert.deepEqual(bad({ ...two, in: [] }), [
    "question.at-least: counts the sets of question.in; name at least one",
  ]);
  assert.deepEqual(bad(two, { totals: [{ in: [1, 2], "at-least": 2, exactly: 2, count: 3 }] }), [
    `givens.totals[0].at-least: ${one}`,
  ]);
  assert.deepEqual(
    bad(two, {
      totals: [
        { in: [1, 2], count: 3 },
        { in: [1, 2], "at-least": 2, count: 3 },
      ],
    }),
    ["givens.totals[1]: adds the very parts of givens.totals[0]"],
  );
});

test("at-least agrees with every way of filling three circles, tried one by one", () => {
  const three = {
    kind: "venn",
    sets: [{ label: "cat" }, { label: "dog" }, { label: "fish" }],
    box: true,
  };
  const inside = (mask: number) => [1, 2, 4].filter((s) => (mask & s) !== 0).length;
  // Every way to put so many children into the eight parts.
  const ways = (left: number, parts: number): number[][] =>
    parts === 1
      ? [[left]]
      : Array.from({ length: left + 1 }, (_, k) => k).flatMap((k) =>
          ways(left - k, parts - 1).map((rest) => [k, ...rest]),
        );
  for (const all of [3, 5, 6]) {
    const every = ways(all, 8);
    for (const sets of [
      [all - 1, all - 1, all - 1],
      [all, 2, 1],
      [3, 2, 2],
    ])
      for (const least of [1, 2, 3]) {
        const counts = every
          .filter((way) =>
            sets.every(
              (n, i) => n === way.reduce((sum, c, mask) => sum + (mask & (1 << i) ? c : 0), 0),
            ),
          )
          .map((way) => way.reduce((sum, c, mask) => sum + (inside(mask) >= least ? c : 0), 0));
        for (const [bound, number] of [
          ["least", Math.min(...counts)],
          ["most", Math.max(...counts)],
        ] as const)
          assert.deepEqual(
            answer(
              three,
              { ask: "count-in", in: [1, 2, 3], "at-least": least, bound },
              { all, sets },
            ),
            { number },
            `${all} ${sets} ${least} ${bound}`,
          );
      }
  }
});
