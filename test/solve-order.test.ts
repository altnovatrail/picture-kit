import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { orderSolver } from "../src/solve/order.ts";
import { alone, examples, turns } from "./uses.ts";

const gallery = examples("line");
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("order", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** told answers a question with no scene, the order told in the givens alone. */
const told = (question: unknown, givens: unknown) => {
  assert.deepEqual(orderSolver.check(question, givens, undefined), []);
  return orderSolver.solve(undefined, question as never, givens as never);
};
const toldRefused = (question: unknown, givens: unknown) =>
  orderSolver.check(question, givens, undefined);
const undecided = { undecided: true };
const names = (...ns: string[]) => ns.map((text) => ({ text }));

const queue = {
  kind: "line",
  style: "row",
  things: ["food.ice-cream", "animal.hen", "animal.duck", "animal.cat", "animal.dog"],
};
const race = {
  kind: "line",
  style: "row",
  things: ["animal.rabbit", "animal.fox", "animal.dog", "animal.turtle"],
  labels: ["1st", "2nd", "3rd", "4th"],
};
const behindOla = {
  kind: "line",
  style: "row",
  things: ["food.ice-cream", "person.girl", { ask: true }, { ask: true }, { ask: true }],
  labels: ["", "Ola", "", "", ""],
};
const heights = [
  { who: "Ana", is: "ahead", of: "Mei" },
  { who: "Ali", is: "ahead", of: "Mei" },
  { who: "Mei", is: "ahead", of: "Raj" },
];

test("the topic's examples prove their keys under every order of the options", () => {
  const withScene = [
    {
      scene: queue,
      question: { ask: "first" },
      givens: { marker: true, events: [{ who: "animal.hen", does: "leaves" }] },
      options: [
        { thing: "animal.hen" },
        { thing: "animal.duck" },
        { thing: "animal.cat" },
        { thing: "animal.dog" },
        undecided,
      ],
      key: 1,
    },
    {
      scene: race,
      question: { ask: "place-of" },
      givens: {
        child: "animal.turtle",
        events: [{ who: "animal.turtle", does: "passes", whom: "animal.dog" }],
      },
      options: [{ number: 1 }, { number: 2 }, { number: 3 }, { number: 4 }, undecided],
      key: 2,
    },
    {
      scene: behindOla,
      question: { ask: "last" },
      givens: {
        marker: true,
        fill: ["Ali", "Mei", "Raj"],
        clues: [
          { who: "Raj", is: "right-behind", of: "Mei" },
          { who: "Ali", is: "not-at", place: "last" },
        ],
      },
      options: [...names("Ola", "Ali", "Mei", "Raj"), undecided],
      key: 3,
    },
  ];
  for (const task of withScene)
    for (const turned of turns({ solver: "order", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
  assert.deepEqual(
    alone(orderSolver, {
      question: { ask: "line-length" },
      givens: { fromFront: 2, fromBack: 4 },
      options: [{ number: 2 }, { number: 4 }, { number: 5 }, { number: 6 }, { number: 7 }],
      key: 2,
    }),
    [],
  );
  assert.deepEqual(
    alone(orderSolver, {
      question: { ask: "first" },
      givens: { children: ["Ana", "Mei", "Ali", "Raj"], clues: heights },
      options: [...names("Ana", "Ali", "Mei", "Raj"), undecided],
      key: 4,
    }),
    [],
  );
});

test("the row is read whole: every thing and every label", () => {
  const proof = prove("order", race, { ask: "first" });
  assert.deepEqual(proof, {
    proved: true,
    answer: { thing: "animal.rabbit" },
    reads: [
      "things[0]",
      "things[1]",
      "things[2]",
      "things[3]",
      "labels[0]",
      "labels[1]",
      "labels[2]",
      "labels[3]",
    ],
  });
  assert.deepEqual(orderSolver.facts(behindOla as never), [
    "things[0]",
    "things[1]",
    "things[2]",
    "things[3]",
    "things[4]",
    "labels[1]",
  ]);
  const last = prove("order", queue, { ask: "last" }, { marker: true });
  assert.deepEqual(last.proved && last.answer, { thing: "animal.dog" });
  const second = prove("order", queue, { ask: "at-place" }, { marker: true, place: 2 });
  assert.deepEqual(second.proved && second.answer, { thing: "animal.duck" });
  const withoutMarker = prove("order", queue, { ask: "first" });
  assert.deepEqual(withoutMarker.proved && withoutMarker.answer, { thing: "food.ice-cream" });
});

test("clues join through the one they share; a not rules a place out", () => {
  const tallest = told(
    { ask: "first" },
    {
      children: ["Ana", "Mei", "Raj"],
      clues: [
        { who: "Ana", is: "ahead", of: "Mei" },
        { who: "Raj", is: "behind", of: "Mei" },
      ],
    },
  );
  assert.deepEqual(tallest.proved && tallest.answer, { text: "Ana" });
  const shortest = told(
    { ask: "last" },
    {
      children: ["Ana", "Mei", "Raj"],
      clues: [
        { who: "Ana", is: "ahead", of: "Mei" },
        { who: "Raj", is: "behind", of: "Mei" },
      ],
    },
  );
  assert.deepEqual(shortest.proved && shortest.answer, { text: "Raj" });
  const queueOf = told(
    { ask: "at-place" },
    {
      children: ["Ben", "Kim", "Leo"],
      clues: [
        { who: "Kim", is: "at", place: 1 },
        { who: "Ben", is: "not-at", place: "last" },
      ],
      place: 2,
    },
  );
  assert.deepEqual(queueOf.proved && queueOf.answer, { text: "Ben" });
  const rightAhead = told(
    { ask: "place-of" },
    {
      children: ["Ben", "Kim", "Leo"],
      clues: [
        { who: "Kim", is: "right-ahead", of: "Leo" },
        { who: "Ben", is: "at", place: "last" },
      ],
      child: "Leo",
    },
  );
  assert.deepEqual(rightAhead.proved && rightAhead.answer, { number: 2 });
});

test("clues that leave the order open cannot tell, and clues that clash have no answer", () => {
  const open = told({ ask: "first" }, { children: ["Ana", "Mei", "Ali", "Raj"], clues: heights });
  assert.equal(open.proved, false);
  assert.deepEqual(!open.proved && open.candidates, names("Ana", "Ali"));
  assert.match(!open.proved ? open.why : "", /2 orders keep every clue/);
  const clash = told(
    { ask: "first" },
    {
      children: ["Ana", "Mei"],
      clues: [
        { who: "Ana", is: "ahead", of: "Mei" },
        { who: "Mei", is: "ahead", of: "Ana" },
      ],
    },
  );
  assert.deepEqual(clash, {
    proved: false,
    candidates: [],
    why: "no order keeps every clue and lets every pass happen",
    reads: [],
  });
});

test("events change the line: a pass takes a place, one leaves, one joins the end", () => {
  const passed = prove(
    "order",
    race,
    { ask: "at-place" },
    { place: 3, events: [{ who: "animal.turtle", does: "passes", whom: "animal.dog" }] },
  );
  assert.deepEqual(passed.proved && passed.answer, { thing: "animal.turtle" });
  const twoAhead = prove(
    "order",
    race,
    { ask: "place-of" },
    {
      child: "animal.dog",
      events: [{ who: "animal.turtle", does: "passes", whom: "animal.fox" }],
    },
  );
  assert.deepEqual(twoAhead.proved && twoAhead.answer, { number: 4 });
  const joined = prove(
    "order",
    race,
    { ask: "last" },
    {
      events: [
        { who: "animal.rabbit", does: "leaves" },
        { who: "Tom", does: "joins" },
      ],
    },
  );
  assert.deepEqual(joined.proved && joined.answer, { text: "Tom" });
  const backwards = told(
    { ask: "first" },
    { children: ["Ana", "Mei"], events: [{ who: "Ana", does: "passes", whom: "Mei" }] },
  );
  assert.deepEqual(backwards.proved && backwards.answer, { text: "Ana" });
  const cannot = told(
    { ask: "first" },
    {
      children: ["Ana", "Mei"],
      clues: [{ who: "Ana", is: "at", place: 1 }],
      events: [{ who: "Ana", does: "passes", whom: "Mei" }],
    },
  );
  assert.equal(cannot.proved, false);
});

test("a row that is not a start order, or givens that do not fit it, are refused", () => {
  assert.deepEqual(refused(gallery[13], { ask: "first" }), [
    "lengths: order reads the row's things and labels, not its lengths",
    "gaps: order reads the row's things and labels, not its gaps",
  ]);
  assert.deepEqual(refused(gallery[23], { ask: "first" }, { fill: ["animal.cat"] }), [
    "things[2]: oil lamp is in the line twice",
    "things[3]: light bulb is in the line twice",
    "things[4]: oil lamp is in the line twice",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "first" }), [
    "style: order reads a row of things, not fence",
    "count: order reads the row's things and labels, not its count",
    "gaps: order reads the row's things and labels, not its gaps",
    "total: order reads the row's things and labels, not its total",
  ]);
  const wrongPlaces = { ...race, labels: ["1st", "3rd", "2nd", ""] };
  assert.deepEqual(refused(wrongPlaces, { ask: "first" }), [
    "labels[1]: 3rd stands on the 2nd place",
    "labels[2]: 2nd stands on the 3rd place",
  ]);
  assert.deepEqual(refused(behindOla, { ask: "last" }, { marker: true }), [
    "givens.fill: name who stands in the row's 3 question marks",
  ]);
  assert.deepEqual(
    refused(behindOla, { ask: "last" }, { marker: true, fill: ["Ali", "Ola"], children: ["X"] }),
    [
      "givens.children: the row is the start order; name who fills it in fill",
      "givens.fill: must name exactly 3, one for each question mark",
      'givens.fill[1]: "Ola" is in the line twice',
    ],
  );
  assert.deepEqual(refused(race, { ask: "first" }, { fill: ["Ali"], marker: "yes" }), [
    "givens.marker: must be true or false",
  ]);
  assert.deepEqual(refused(race, { ask: "first" }, { fill: ["Ali"] }), [
    "givens.fill: the row has no question mark to fill",
  ]);
  const oddRow = {
    kind: "line",
    style: "row",
    things: [{ ask: true }, { empty: true }, { ask: true }, "person.boy"],
    labels: ["", "", "Max", ""],
  };
  assert.deepEqual(refused(oddRow, { ask: "first" }, { marker: true, fill: ["Ali"] }), [
    "things[0]: marks the front, so it must be a thing, not question mark",
    "things[1]: an empty place is no one in the line",
    "labels[2]: a question mark is a place to fill, and carries no name",
  ]);
  const one = {
    kind: "line",
    style: "row",
    things: ["thing.flag", "person.boy"],
    labels: ["A", ""],
  };
  assert.deepEqual(refused(one, { ask: "first" }, { marker: true }), [
    "labels[0]: the thing that marks the front stands in no place",
    "things: a line needs two or more in it",
  ]);
});

test("clues, events and the asked one must name who is in the line", () => {
  assert.deepEqual(
    refused(
      race,
      { ask: "place-of" },
      {
        child: "animal.cow",
        clues: [
          { who: "animal.fox", is: "near", of: "animal.dog" },
          { who: "animal.fox", is: "ahead", of: "animal.fox" },
          { who: "animal.fox", is: "at", place: 9, of: "animal.dog" },
          "fox",
        ],
        events: [
          { who: "animal.fox", does: "flies" },
          { who: "animal.fox", does: "joins" },
          { who: "animal.dog", does: "passes", whom: "animal.dog" },
          7,
        ],
      },
    ),
    [
      "givens.clues[0].is: must be one of ahead, behind, right-ahead, right-behind, at, not-at",
      "givens.clues[1].of: is the same as who",
      "givens.clues[2].of: not a member of a clue at",
      "givens.clues[2].place: must be from 1 to 4",
      'givens.clues[3]: must be a clue, as {"who": "Ana", "is": "ahead", "of": "Mei"}',
      "givens.events[0].does: must be one of passes, leaves, joins",
      "givens.events[1].who: fox is in the line already, or was",
      "givens.events[2].whom: is the same as who",
      'givens.events[3]: must be an event, as {"who": "Raj", "does": "leaves"}',
      "givens.child: cow is not in the line",
    ],
  );
  const twoGirls = {
    kind: "line",
    style: "row",
    things: ["person.girl", "person.girl", "person.boy"],
    labels: ["Ana", "Eva", ""],
  };
  assert.deepEqual(refused(twoGirls, { ask: "place-of" }, { child: "person.girl" }), [
    "givens.child: more than one in the line is girl; name one",
  ]);
  const eva = prove("order", twoGirls, { ask: "place-of" }, { child: "Eva" });
  assert.deepEqual(eva.proved && eva.answer, { number: 2 });
  const boy = prove("order", twoGirls, { ask: "last" });
  assert.deepEqual(boy.proved && boy.answer, { thing: "person.boy" });
  assert.deepEqual(
    refused(
      race,
      { ask: "place-of" },
      {
        child: "animal.rabbit",
        events: [
          { who: "animal.rabbit", does: "leaves" },
          { who: "animal.rabbit", does: "leaves" },
        ],
      },
    ),
    ["givens.events[1].who: rabbit is not in the line", "givens.child: rabbit is not in the line"],
  );
  assert.deepEqual(
    refused(
      { kind: "line", style: "row", things: ["animal.cat", "animal.dog"] },
      { ask: "at-place" },
      {
        place: 2,
        events: [
          { who: "animal.cat", does: "leaves" },
          { who: "animal.dog", does: "leaves" },
        ],
      },
    ),
    ["givens.place: must be from 1 to 1", "givens.events: no one is left in the line"],
  );
});

test("an order told with no scene names everyone, and line-length reads no scene", () => {
  assert.deepEqual(toldRefused({ ask: "first" }, {}), [
    "givens.children: name everyone in the order, as there is no scene",
  ]);
  assert.deepEqual(
    toldRefused({ ask: "first" }, { children: ["Ana", "Ana", { ask: true }, ""], marker: true }),
    [
      "givens.marker: is for a row the scene draws",
      'givens.children[1]: "Ana" is in the line twice',
      "givens.children[2]: must name a child or an animal, not question mark",
      "givens.children[3]: must be a text",
    ],
  );
  assert.deepEqual(toldRefused({ ask: "at-place" }, { children: ["Ana", "Mei"] }), [
    "givens.place: must be a whole number",
  ]);
  assert.deepEqual(toldRefused({ ask: "place-of" }, { children: ["Ana", "Mei"] }), [
    "givens.child: name the one whose place is asked",
  ]);
  assert.deepEqual(toldRefused({ ask: "first" }, "Ana"), ["givens: must be an object"]);
  assert.deepEqual(toldRefused({ ask: "line-length" }, { fromFront: 0, children: [] }), [
    "givens.children: not a member of the givens of line-length",
    "givens.fromFront: must be from 1 to 12",
    "givens.fromBack: must be a whole number",
  ]);
  assert.deepEqual(refused(race, { ask: "line-length" }, { fromFront: 1, fromBack: 1 }), [
    "scene: line-length reads no scene; the statement tells the places",
  ]);
  assert.deepEqual(refused(race, { ask: "who" }), [
    "question.ask: must be one of first, last, at-place, place-of, line-length",
  ]);
  assert.deepEqual(refused(race, { ask: "first", of: "Ana" }), [
    "question.of: not a member of a question first",
  ]);
  const length = told({ ask: "line-length" }, { fromFront: 3, fromBack: 3 });
  assert.deepEqual(length, { proved: true, answer: { number: 5 }, reads: [] });
  assert.equal(orderSolver.questions.length, 5);
});
