import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { orderSolver } from "../src/solve/order.ts";
import { examples, turns } from "./uses.ts";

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
const told = (question: unknown, givens: unknown) => prove("order", undefined, question, givens);
const toldRefused = (question: unknown, givens: unknown) => refused(undefined, question, givens);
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
  const told = [
    {
      question: { ask: "line-length" },
      givens: { fromFront: 2, fromBack: 4 },
      options: [{ number: 2 }, { number: 4 }, { number: 5 }, { number: 6 }, { number: 7 }],
      key: 2,
    },
    {
      question: { ask: "first" },
      givens: { children: ["Ana", "Mei", "Ali", "Raj"], clues: heights },
      options: [...names("Ana", "Ali", "Mei", "Raj"), undecided],
      key: 4,
    },
  ];
  for (const task of told)
    assert.deepEqual(checkTask({ solver: "order", ...task }), [], JSON.stringify(task.question));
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
      "givens.clues[0].is: must be one of ahead, behind, right-ahead, right-behind, at, not-at, next-to, not-next-to, apart",
      "givens.clues[1].of: is the same as who",
      "givens.clues[2].of: not a member of a clue at",
      "givens.clues[2].place: must be from 1 to 4",
      'givens.clues[3]: must be a clue, as {"who": "Ana", "is": "ahead", "of": "Mei"}',
      "givens.events[0].does: must be one of passes, swaps, leaves, joins",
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
    "givens.fromFront: must be from 1 to 5000",
    "givens.fromBack: must be a whole number",
  ]);
  assert.deepEqual(refused(race, { ask: "line-length" }, { fromFront: 1, fromBack: 1 }), [
    "scene: line-length reads no scene; the statement tells the places",
  ]);
  assert.deepEqual(refused(race, { ask: "who" }), [
    "question.ask: must be one of first, last, at-place, place-of, line-length, from-other-end, between-places, fewest-swaps, next-to, two-steps, between, how-many-beside, their-side",
  ]);
  assert.deepEqual(refused(race, { ask: "first", of: "Ana" }), [
    "question.of: not a member of a question first",
  ]);
  const length = told({ ask: "line-length" }, { fromFront: 3, fromBack: 3 });
  assert.deepEqual(length, { proved: true, answer: { number: 5 }, reads: [] });
  assert.equal(orderSolver.questions.length, 13);
});

const animals = {
  kind: "line",
  style: "row",
  things: ["animal.dog", "animal.cat", "animal.rabbit", "animal.hen", "animal.duck"],
};
const toys = {
  kind: "line",
  style: "row",
  things: ["toy.teddy", "toy.soccer-ball", "transport.car", "toy.doll", "toy.kite", "toy.drum"],
};
const seven = {
  kind: "line",
  style: "row",
  things: [
    "toy.drum",
    "toy.soccer-ball",
    "toy.kite",
    "transport.car",
    "toy.teddy",
    "toy.doll",
    "toy.yo-yo",
  ],
};
const facing = {
  kind: "line",
  style: "row",
  things: ["person.boy", "person.boy", "person.girl", "person.girl", "person.boy"],
  labels: ["Leo", "Raj", "Ana", "Mei", "Tom"],
};
const houses = {
  kind: "line",
  style: "row",
  things: ["place.house", "place.house", "place.house"],
  labels: ["?", "?", "?"],
};
const things = (...ts: string[]) => ts.map((thing) => ({ thing }));

test("the topics' examples of places in a row pass the gate under every turn", () => {
  const tasks = [
    {
      scene: animals,
      question: { ask: "next-to", of: "animal.cat", side: "right" },
      options: things("animal.dog", "animal.rabbit", "animal.hen", "animal.duck", "animal.cat"),
      key: 1,
    },
    {
      scene: toys,
      question: { ask: "at-place", from: "right" },
      givens: { place: 2 },
      options: things("toy.soccer-ball", "toy.doll", "toy.kite", "toy.drum", "transport.car"),
      key: 2,
    },
    {
      scene: seven,
      question: { ask: "between", of: ["toy.soccer-ball", "toy.doll"], count: true },
      options: [2, 3, 4, 5, 7].map((number) => ({ number })),
      key: 1,
    },
    {
      scene: facing,
      question: { ask: "their-side", of: "Ana", side: "left" },
      options: names("Leo", "Raj", "Ana", "Mei", "Tom"),
      key: 3,
    },
    {
      scene: houses,
      question: { ask: "at-place" },
      givens: {
        fill: ["Mia", "Leo", "Sam"],
        place: 2,
        clues: [
          { who: "Sam", is: "at", place: 1 },
          { who: "Mia", is: "not-next-to", of: "Sam" },
        ],
      },
      options: [...names("Leo", "Mia", "Sam"), undecided, { text: "Nobody" }],
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "order", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("places in a row: beside, two steps, between, how many, from the right, their side", () => {
  const answer = (scene: unknown, question: unknown, givens?: unknown) => {
    const proof = prove("order", scene, question, givens);
    assert.ok(proof.proved, JSON.stringify(proof));
    return proof.answer;
  };
  assert.deepEqual(answer(animals, { ask: "next-to", of: "animal.hen", side: "left" }), {
    thing: "animal.rabbit",
  });
  assert.deepEqual(
    answer(animals, { ask: "two-steps", of: "animal.dog", steps: ["right", "right", "left"] }),
    { thing: "animal.cat" },
  );
  assert.deepEqual(answer(animals, { ask: "between", of: ["animal.duck", "animal.rabbit"] }), {
    thing: "animal.hen",
  });
  assert.deepEqual(
    answer(animals, { ask: "between", of: ["animal.dog", "animal.cat"], count: true }),
    { number: 0 },
  );
  assert.deepEqual(answer(animals, { ask: "how-many-beside", of: "animal.cat", side: "right" }), {
    number: 3,
  });
  assert.deepEqual(answer(animals, { ask: "how-many-beside", of: "animal.cat", side: "left" }), {
    number: 1,
  });
  assert.deepEqual(answer(toys, { ask: "place-of", from: "right" }, { child: "toy.doll" }), {
    number: 3,
  });
  assert.deepEqual(answer(toys, { ask: "place-of", from: "left" }, { child: "toy.doll" }), {
    number: 4,
  });
  assert.deepEqual(answer(toys, { ask: "at-place" }, { place: 2 }), { thing: "toy.soccer-ball" });
  assert.deepEqual(answer(facing, { ask: "their-side", of: "Ana", side: "right" }), {
    text: "Raj",
  });
  assert.deepEqual(answer(facing, { ask: "next-to", of: "Ana", side: "left" }), { text: "Raj" });
  const proof = prove("order", facing, { ask: "next-to", of: "Mei", side: "right" });
  assert.deepEqual(proof.reads, [
    "things[0]",
    "things[1]",
    "things[2]",
    "things[3]",
    "things[4]",
    "labels[0]",
    "labels[1]",
    "labels[2]",
    "labels[3]",
    "labels[4]",
  ]);
});

test("houses with a question mark are filled by clues of next to and not next to", () => {
  const four = {
    ...houses,
    things: [...houses.things, "place.house"],
    labels: ["?", "?", "?", "?"],
  };
  const fill = ["Ana", "Ben", "Kim", "Leo"];
  const proof = prove(
    "order",
    four,
    { ask: "place-of" },
    {
      fill,
      child: "Kim",
      clues: [
        { who: "Ana", is: "at", place: 1 },
        { who: "Ben", is: "next-to", of: "Ana" },
        { who: "Leo", is: "not-next-to", of: "Ben" },
      ],
    },
  );
  assert.deepEqual(proof, {
    proved: true,
    answer: { number: 3 },
    reads: [
      ...four.things.map((_, i) => `things[${i}]`),
      ...four.labels.map((_, i) => `labels[${i}]`),
    ],
  });
  const open = prove(
    "order",
    houses,
    { ask: "at-place" },
    { fill: ["Mia", "Leo", "Sam"], place: 2, clues: [{ who: "Sam", is: "at", place: 1 }] },
  );
  assert.equal(open.proved, false);
  assert.ok(!open.proved && open.candidates.length === 2);
  // A clue the houses cannot keep leaves no order at all.
  const none = prove(
    "order",
    houses,
    { ask: "at-place" },
    {
      fill: ["Mia", "Leo", "Sam"],
      place: 2,
      clues: [
        { who: "Sam", is: "at", place: 2 },
        { who: "Mia", is: "not-next-to", of: "Sam" },
      ],
    },
  );
  assert.deepEqual(none.proved ? [] : none.candidates, []);
});

test("a place off the row, or one between where there are more, has no answer", () => {
  assert.deepEqual(refused(animals, { ask: "next-to", of: "animal.dog", side: "left" }), [
    "question.ask: the dog stands at the left end; no one stands on its left",
  ]);
  assert.deepEqual(
    refused(animals, { ask: "two-steps", of: "animal.hen", steps: ["right", "right"] }),
    ["question.ask: the steps from the hen leave the row"],
  );
  assert.deepEqual(refused(animals, { ask: "between", of: ["animal.dog", "animal.duck"] }), [
    "question.ask: 3 stand between them; ask how many, with count",
  ]);
  assert.deepEqual(refused(animals, { ask: "between", of: ["animal.dog", "animal.cat"] }), [
    "question.ask: no one stands between them",
  ]);
  assert.deepEqual(
    refused(animals, { ask: "two-steps", of: "animal.cat", steps: ["left", "right"] }),
    ["question.steps: come back to where they start, which names the answer"],
  );
  assert.deepEqual(refused(facing, { ask: "their-side", of: "Tom", side: "left" }), [
    'question.ask: "Tom" has no one on their left',
  ]);
  // With places to fill, an order that leaves the row answers nothing.
  const open = prove(
    "order",
    houses,
    { ask: "next-to", of: "Sam", side: "left" },
    { fill: ["Mia", "Leo", "Sam"], clues: [{ who: "Sam", is: "at", place: 1 }] },
  );
  assert.deepEqual(open, {
    proved: false,
    candidates: [],
    why: '"Sam" stands at the left end; no one stands on its left',
    reads: orderSolver.facts(houses as never),
  });
});

test("the questions of places refuse what they cannot read", () => {
  assert.deepEqual(refused(animals, { ask: "next-to", of: "animal.cat", side: "up" }), [
    "question.side: must be one of left, right",
  ]);
  assert.deepEqual(refused(animals, { ask: "next-to", side: "left" }), [
    "question.of: name the one next-to starts from",
  ]);
  assert.deepEqual(
    refused(animals, { ask: "two-steps", of: "animal.cat", steps: ["up", "left"] }),
    ["question.steps[0]: a row has no up; a step goes left or right"],
  );
  assert.deepEqual(
    refused(animals, { ask: "two-steps", of: "animal.cat", steps: ["left", "sideways"] }),
    ["question.steps[1]: must be one of left, right"],
  );
  assert.equal(refused(animals, { ask: "two-steps", of: "animal.cat", steps: ["left"] }).length, 1);
  assert.deepEqual(refused(animals, { ask: "between", of: ["animal.cat", "animal.cat"] }), [
    "question.of[1]: is the same as question.of[0]",
  ]);
  assert.equal(refused(animals, { ask: "between", of: "animal.cat" }).length, 1);
  assert.deepEqual(
    refused(animals, { ask: "between", of: ["animal.cat", "animal.dog"], count: "yes" }),
    ["question.count: must be true or false"],
  );
  assert.deepEqual(refused(animals, { ask: "how-many-beside", of: "animal.fox", side: "left" }), [
    "question.of: fox is not in the line",
  ]);
  assert.deepEqual(refused(animals, { ask: "their-side", of: "animal.cat", side: "left" }), [
    "question.of: their-side asks of a child who faces us, not a cat",
  ]);
  assert.deepEqual(refused(toys, { ask: "at-place", from: "top" }, { place: 1 }), [
    "question.from: must be one of left, right",
  ]);
  assert.deepEqual(
    toldRefused({ ask: "at-place", from: "right" }, { children: ["Ana", "Ben"], place: 1 }),
    ["question.from: counts along a row the scene draws"],
  );
  assert.deepEqual(
    toldRefused({ ask: "next-to", of: "Ana", side: "left" }, { children: ["Ana", "Ben"] }),
    ["scene: next-to reads a row of a line, and the task has none"],
  );
  assert.deepEqual(refused(animals, { ask: "first", side: "left" }), [
    "question.side: not a member of a question first",
  ]);
});

test("grade 2 counts along a long line from the other end and between two places", () => {
  const n = (number: number) => ({ proved: true, answer: { number }, reads: [] });
  assert.deepEqual(told({ ask: "from-other-end" }, { length: 14, fromFront: 5 }), n(10));
  assert.deepEqual(told({ ask: "from-other-end" }, { length: 14, fromBack: 3 }), n(12));
  assert.deepEqual(told({ ask: "line-length" }, { fromFront: 40, fromBack: 50 }), n(89));
  const between = (places: object[], length?: number) =>
    told({ ask: "between-places" }, length === undefined ? { places } : { length, places });
  assert.deepEqual(between([{ fromFront: 4 }, { fromBack: 5 }], 16), n(7));
  assert.deepEqual(between([{ fromFront: 9 }, { fromFront: 2 }]), n(6));
  const task = {
    solver: "order",
    question: { ask: "from-other-end" },
    givens: { length: 30, fromFront: 12 },
    options: [12, 18, 19, 20, 42].map((number) => ({ number })),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("from-other-end and between-places refuse a scene and places off the line", () => {
  assert.deepEqual(refused(race, { ask: "from-other-end" }, { length: 4, fromFront: 1 }), [
    "scene: from-other-end reads no scene; the statement tells the places",
  ]);
  assert.deepEqual(toldRefused({ ask: "from-other-end" }, { length: 14 }), [
    "givens: give exactly one place, fromFront or fromBack",
  ]);
  assert.deepEqual(
    toldRefused({ ask: "from-other-end" }, { length: 14, fromFront: 15, fromBack: 2 }),
    ["givens: give exactly one place, fromFront or fromBack"],
  );
  assert.deepEqual(toldRefused({ ask: "from-other-end" }, { length: 14, fromFront: 15 }), [
    "givens.fromFront: must be from 1 to 14",
  ]);
  assert.deepEqual(toldRefused({ ask: "between-places" }, { places: [{ fromBack: 2 }, 3] }), [
    "givens.places[0].fromBack: a place from the back needs the line's length",
    'givens.places[1]: must be a place, as {"fromFront": 4} or {"fromBack": 5}',
  ]);
  assert.deepEqual(
    toldRefused(
      { ask: "between-places" },
      { length: 10, places: [{ fromFront: 3 }, { fromBack: 8 }] },
    ),
    ["givens.places: the two are the same place"],
  );
  assert.deepEqual(
    toldRefused(
      { ask: "between-places" },
      { length: 10, places: [{ fromFront: 11 }], children: [] },
    ),
    [
      "givens.children: not a member of the givens of between-places",
      "givens.places: must hold at least 2",
      "givens.places[0].fromFront: must be from 1 to 10",
    ],
  );
});

test("fewest-swaps puts a row in order by swaps of neighbours or of any two, and swaps happen", () => {
  const row = {
    kind: "line",
    style: "row",
    things: ["person.girl", "person.boy", "person.girl", "person.boy"],
    labels: ["Dee", "Bo", "Ana", "Cy"],
  };
  const target = ["Ana", "Bo", "Cy", "Dee"];
  const swaps = (swap?: string) =>
    prove("order", row, swap ? { ask: "fewest-swaps", swap } : { ask: "fewest-swaps" }, { target });
  assert.deepEqual(swaps(), {
    proved: true,
    answer: { number: 4 },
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
  const neighbours = swaps("neighbours");
  assert.deepEqual(neighbours.proved && neighbours.answer, { number: 4 });
  const any = swaps("any");
  assert.deepEqual(any.proved && any.answer, { number: 2 });
  const animals = {
    kind: "line",
    style: "row",
    things: ["animal.dog", "animal.cat", "animal.hen"],
  };
  const sorted = prove(
    "order",
    animals,
    { ask: "fewest-swaps", swap: "any" },
    {
      target: ["animal.hen", "animal.dog", "animal.cat"],
    },
  );
  assert.deepEqual(sorted.proved && sorted.answer, { number: 2 });
  const after = prove(
    "order",
    animals,
    { ask: "first" },
    {
      events: [{ who: "animal.hen", does: "swaps", whom: "animal.dog" }],
    },
  );
  assert.deepEqual(after.proved && after.answer, { thing: "animal.hen" });
  assert.deepEqual(
    refused(
      animals,
      { ask: "first" },
      { events: [{ who: "animal.hen", does: "swaps", whom: "animal.hen" }] },
    ),
    ["givens.events[0].whom: is the same as who"],
  );
  assert.deepEqual(
    refused(animals, { ask: "fewest-swaps", swap: "far" }, { target: ["animal.dog"], fill: [] }),
    [
      "givens.fill: not a member of the givens of fewest-swaps",
      "question.swap: must be one of neighbours, any",
      "givens.target: must hold at least 3",
    ],
  );
  assert.deepEqual(
    refused(
      animals,
      { ask: "fewest-swaps" },
      { target: ["animal.dog", "animal.dog", "animal.cow"] },
    ),
    ["givens.target[1]: dog is named twice", "givens.target[2]: cow is not in the line"],
  );
  assert.deepEqual(refused(animals, { ask: "fewest-swaps" }), [
    "givens.target: name the order the row is put in, front first",
  ]);
  assert.deepEqual(
    refused(
      { ...animals, things: ["animal.dog", { ask: true }] },
      { ask: "fewest-swaps" },
      { target: [] },
    ),
    ["things[1]: fewest-swaps reads a row with no question mark"],
  );
  assert.deepEqual(toldRefused({ ask: "fewest-swaps" }, { target: [] }), [
    "scene: fewest-swaps reads a row of a line, and the task has none",
  ]);
  const seven = {
    kind: "line",
    style: "row",
    things: Array.from(
      { length: 7 },
      (_, i) => `animal.${["dog", "cat", "hen", "duck", "cow", "pig", "fox"][i]}`,
    ),
  };
  assert.deepEqual(refused(seven, { ask: "fewest-swaps" }, { target: seven.things }), [
    "things: fewest-swaps reads a row of at most 6",
  ]);
});

test("line-length of two children counts those between them, whoever stands nearer the front", () => {
  const ask = { ask: "line-length" };
  const two = { fromFront: 6, fromBack: 8, between: 2 };
  assert.deepEqual(told(ask, { ...two, ahead: "fromFront" }), {
    proved: true,
    answer: { number: 16 },
    reads: [],
  });
  const passed = told(ask, { ...two, ahead: "fromBack" });
  assert.deepEqual(passed.proved && passed.answer, { number: 10 });
  // Against every line and every two places in it: each story has its one length, or is refused.
  for (let front = 1; front <= 7; front++)
    for (let back = 1; back <= 7; back++)
      for (let between = 0; between <= 6; between++)
        for (const ahead of ["fromFront", "fromBack"]) {
          const fits: number[] = [];
          for (let length = 2; length <= 24; length++) {
            const a = front;
            const b = length - back + 1;
            const [near, far] = ahead === "fromFront" ? [a, b] : [b, a];
            if (near >= 1 && far <= length && far - near - 1 === between) fits.push(length);
          }
          const givens = { fromFront: front, fromBack: back, between, ahead };
          if (fits.length === 0) assert.ok(toldRefused(ask, givens).length > 0);
          else {
            assert.equal(fits.length, 1);
            const proof = told(ask, givens);
            assert.deepEqual(
              proof.proved && proof.answer,
              { number: fits[0] },
              JSON.stringify(givens),
            );
          }
        }
  const places = { fromFront: 6, fromBack: 8 };
  assert.deepEqual(toldRefused(ask, { ...places, between: 2 }), [
    "givens.between: two children need ahead too; give both or neither",
  ]);
  assert.deepEqual(toldRefused(ask, { ...places, ahead: "fromBack" }), [
    "givens.ahead: two children need between too; give both or neither",
  ]);
  assert.deepEqual(toldRefused(ask, { ...places, between: 21, ahead: "front" }), [
    "givens.between: must be from 0 to 20",
    "givens.ahead: must be one of fromFront, fromBack",
  ]);
  assert.deepEqual(toldRefused(ask, { ...places, between: 5, ahead: "fromBack" }), [
    "givens.fromFront: with the one counted from the back nearer the front and 5 between them, must be 7 or more",
  ]);
});

test("the clue apart puts exactly so many between two, on either side", () => {
  const children = ["Ada", "Ben", "Cleo", "Dov", "Ema"];
  const apart = { who: "Ada", is: "apart", of: "Ben", between: 2 };
  const clues = [
    { who: "Cleo", is: "at", place: 1 },
    apart,
    { who: "Dov", is: "right-behind", of: "Ema" },
    { who: "Ada", is: "ahead", of: "Ben" },
  ];
  const third = told({ ask: "at-place" }, { children, clues, place: 3 });
  assert.deepEqual(third.proved && third.answer, { text: "Ema" });
  // With no word on who is ahead, either may be: three between them put them at the two ends.
  const ends = told({ ask: "first" }, { children, clues: [{ ...apart, between: 3 }] });
  assert.ok(!ends.proved);
  assert.deepEqual(ends.candidates, names("Ada", "Ben"));
  const refuse = (kids: string[], clue: unknown) =>
    toldRefused({ ask: "first" }, { children: kids, clues: [clue] });
  assert.deepEqual(refuse(children, { ...apart, between: 4 }), [
    "givens.clues[0].between: must be from 1 to 3",
  ]);
  assert.deepEqual(refuse([...children, "Flo"], { ...apart, between: 0 }), [
    "givens.clues[0].between: must be from 1 to 4",
  ]);
  assert.deepEqual(refuse(["Ada", "Ben"], { ...apart, between: 1 }), [
    "givens.clues[0]: no one stands between two in a line of 2",
  ]);
  assert.deepEqual(refuse(children, { who: "Ada", is: "apart", of: "Ada", between: 1, place: 1 }), [
    "givens.clues[0].place: not a member of a clue apart",
    "givens.clues[0].of: is the same as who",
  ]);
  assert.deepEqual(refuse(children, { who: "Ada", is: "next-to", of: "Ben", between: 1 }), [
    "givens.clues[0].between: not a member of a clue next-to",
  ]);
});
