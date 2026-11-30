import assert from "node:assert/strict";
import { test } from "node:test";
import { play, type TubesScene, tubes } from "../src/kinds/tubes.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  tubes.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = tubes.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: stacks, items, cards, the goal. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const b = (ball: string) => ({ ball });
const tube = (label: string, items: unknown[], capacity = 4) => ({ label, items, capacity });

const balls: Obj = {
  kind: "tubes",
  stacks: [tube("A", [b("red"), b("blue"), b("red")]), tube("B", [b("blue")]), tube("C", [])],
  ops: [
    { do: "put", item: b("green"), on: "C" },
    { do: "take", from: "A", who: "Ann" },
    { do: "move", from: "B", to: "C" },
    { do: "undo" },
  ],
  goal: [{ items: [b("red"), b("red")] }, { items: [b("blue"), b("blue")] }, { items: [] }],
};

const tower: Obj = {
  kind: "tubes",
  style: "pegs",
  stacks: [
    { label: "A", items: [{ disc: 3 }, { disc: 2, color: "blue" }, { disc: 1 }] },
    { label: "B", items: [] },
    { label: "C", items: [] },
  ],
};

const books: Obj = {
  kind: "tubes",
  style: "piles",
  stacks: [
    { label: "A", items: [{ card: "M", color: "red" }, "toy.gift", { card: "S", color: "blue" }] },
    { label: "B", items: [] },
  ],
  ops: [{ do: "put", item: { card: "T", color: "green" }, on: "B" }],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("tubes") as Obj[];
  assert.ok(scenes.length >= 24);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every stack, item, card and goal is drawn once", () => {
  const svg = paint(balls).svg;
  assert.equal(drawn(svg, "stack"), 6);
  assert.equal(drawn(svg, "item"), 4 + 4);
  assert.equal(drawn(svg, "card"), 4);
  assert.equal(drawn(svg, "goal"), 1);
  const pegs = paint(tower).svg;
  assert.equal(drawn(pegs, "stack"), 3);
  assert.equal(drawn(pegs, "item"), 3);
  assert.equal(drawn(pegs, "card"), 0);
  for (const size of ["1", "2", "3"]) assert.ok(pegs.includes(`>${size}</text>`), size);
  const piles = paint(books).svg;
  assert.equal(drawn(piles, "item"), 3);
  assert.equal(uses(piles, "1f381"), 1);
  for (const k of [1, 5, 8]) {
    const scene: { kind: string; stacks: Obj[]; ops: Obj[] } = {
      kind: "tubes",
      stacks: [{ items: Array.from({ length: k }, () => "fruit.apple"), capacity: 8 }],
      ops: Array.from({ length: 8 - k }, () => ({ do: "put", item: "fruit.pear" })),
    };
    if (k === 8) scene.ops = [{ do: "take" }];
    const svg = paint(scene).svg;
    assert.equal(uses(svg, "1f34e"), k);
    assert.equal(drawn(svg, "card"), scene.ops.length);
  }
});

test("a goal goes beside the stacks, smaller, or under them, and a goal of texts keeps its size", () => {
  const beside = paint(tower);
  const withGoal = paint({
    ...tower,
    goal: [
      { items: [] },
      { items: [] },
      { items: [{ disc: 3 }, { disc: 2, color: "blue" }, { disc: 1 }] },
    ],
  });
  assert.ok(withGoal.width > beside.width);
  // The goal's discs show no sizes: they are drawn small, and the words give them.
  assert.equal(withGoal.svg.split(">1</text>").length - 1, 1);
  const wide = {
    kind: "tubes",
    style: "pegs",
    stacks: [
      { label: "A", items: [{ disc: 6 }, { disc: 5 }, { disc: 1 }] },
      { label: "B", items: [] },
      { label: "C", items: [] },
    ],
    goal: [{ items: [] }, { items: [] }, { items: [{ disc: 6 }, { disc: 5 }, { disc: 1 }] }],
  };
  const under = paint(wide);
  assert.ok(under.height > paint({ ...wide, goal: undefined }).height + 100);
  const texts = paint({
    ...books,
    ops: undefined,
    goal: [
      { items: [{ card: "S", color: "blue" }, "toy.gift", { card: "M", color: "red" }] },
      { items: [] },
    ],
  });
  assert.equal(texts.svg.split(">S</text>").length - 1, 2);
});

test("the words say every stack, item, card and goal, and never what the cards leave", () => {
  assert.equal(
    tubes.describe(balls),
    "3 tubes, A, B and C, from left to right, each with room for 4. Tube A holds, from the bottom up, a red ball, a blue ball and a red ball. Tube B holds a blue ball. Tube C is empty. The goal: tube A holds, from the bottom up, a red ball and a red ball; tube B holds, from the bottom up, a blue ball and a blue ball; tube C is empty. Under them, 4 numbered cards, done in turn: card 1: put a green ball into tube C; card 2: Ann takes the top ball out of tube A; card 3: move the top ball of tube B into tube C; card 4: undo the last card not undone yet.",
  );
  assert.equal(
    tubes.describe(tower),
    "3 pegs of a tower, A, B and C, from left to right. Peg A holds, from the bottom up, 3 discs of sizes 3, 2 (blue) and 1. Peg B is empty. Peg C is empty. Size 1 is the smallest disc; the discs on the pegs show their sizes.",
  );
  assert.equal(
    tubes.describe(books),
    '2 piles of books and things on a shelf, A and B, from left to right. Pile A holds, from the bottom up, a red book with "M" on it, a gift and a blue book with "S" on it. Pile B is empty. Under them, 1 card: card 1: put a green book with "T" on it on pile B.',
  );
  const lone = {
    kind: "tubes",
    stacks: [{ items: ["fruit.apple"], capacity: 2 }],
    ops: [{ do: "take" }],
  };
  assert.equal(
    tubes.describe(lone),
    "A tube with room for 2. The tube holds an apple. Under them, 1 card: card 1: take the top thing out of the tube.",
  );
  assert.match(
    tubes.describe({
      kind: "tubes",
      stacks: [tube("A", [b("red")], 2), tube("B", [], 3)],
    }),
    /Tube A, with room for 2, holds a red ball\. Tube B, with room for 3, is empty\./,
  );
  assert.match(
    tubes.describe({
      kind: "tubes",
      style: "piles",
      slab: "box",
      stacks: [{ items: [{ card: "1" }] }],
    }),
    /^A pile of boxes on a shelf\. The pile holds a white box with "1" on it\.$/,
  );
  // The words of the cards never say what they leave: no "after", no "on top".
  for (const scene of examples("tubes") as Obj[]) {
    const words = tubes.describe(scene);
    assert.doesNotMatch(words, /after|on top|is left|ends with/, words);
  }
});

test("play does the cards in turn, and undo takes back a card and its take", () => {
  const done = play(balls as unknown as TubesScene);
  assert.ok(!("why" in done));
  assert.deepEqual(done.stacks, [[b("red"), b("blue")], [b("blue")], [b("green")]]);
  assert.deepEqual(done.takes, [{ card: 2, item: b("red"), from: 0, who: "Ann" }]);
  const undone = play({
    ...(balls as unknown as TubesScene),
    ops: [{ do: "take", from: "A" }, { do: "undo" }],
  });
  assert.ok(!("why" in undone));
  assert.deepEqual(undone.takes, []);
  assert.deepEqual(undone.stacks[0], [b("red"), b("blue"), b("red")]);
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [{ ...balls, style: "jars" }, "style: must be one of tubes, pegs, piles"],
    [{ ...balls, slab: "book" }, "slab: only piles hold books or boxes"],
    [{ ...books, slab: "crate" }, "slab: must be one of book, box"],
    [{ ...balls, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...balls, stacks: [] }, "stacks: must hold at least 1"],
    [{ ...tower, stacks: [(tower.stacks as Obj[])[0]] }, "stacks: must hold at least 2"],
    [
      variant(balls, (s) => ((s.stacks as Obj[])[1]!.label = "A")),
      'stacks[1].label: "A" names another stack too',
    ],
    [
      variant(balls, (s) => delete (s.stacks as Obj[])[2]!.label),
      'stacks[2].label: each of two stacks or more has a label, as "A"',
    ],
    [
      variant(balls, (s) => ((s.stacks as Obj[])[0]!.capacity = 2)),
      "stacks[0].items: 3 things do not fit in a tube with room for 2",
    ],
    [
      variant(balls, (s) => delete (s.stacks as Obj[])[0]!.capacity),
      "stacks[0].capacity: must be a whole number",
    ],
    [
      variant(balls, (s) => ((s.stacks as Obj[])[0]!.capacity = 9)),
      "stacks[0].capacity: must be from 1 to 8",
    ],
    [
      variant(tower, (s) => ((s.stacks as Obj[])[1]!.capacity = 3)),
      "stacks[1].capacity: only a tube has room for so many; a peg has none",
    ],
    [
      variant(balls, (s) => ((s.stacks as Obj[])[1]!.items = [{ disc: 2 }])),
      "stacks[1].items[0]: a disc stands only on a peg, in style pegs",
    ],
    [
      variant(balls, (s) => ((s.stacks as Obj[])[1]!.items = [{ empty: true }])),
      "stacks[1].items[0]: a stack has no empty places between its things; leave it out",
    ],
    [
      variant(balls, (s) => ((s.stacks as Obj[])[1]!.items = ["fruit.plum"])),
      'stacks[1].items[0]: "fruit.plum" is not an object of the list',
    ],
    [
      variant(tower, (s) => ((s.stacks as Obj[])[1]!.items = ["fruit.apple"])),
      'stacks[1].items[0]: a peg holds discs, as {"disc": 3}',
    ],
    [
      variant(tower, (s) => ((s.stacks as Obj[])[1]!.items = [{ disc: 2 }])),
      "stacks[1].items[0].disc: stacks[0].items[1] is of size 2 too; every disc has a size of its own",
    ],
    [
      variant(tower, (s) => ((s.stacks as Obj[])[1]!.items = [{ disc: 9 }])),
      "stacks[1].items[0].disc: must be from 1 to 8",
    ],
    [
      variant(tower, (s) => ((s.stacks as Obj[])[1]!.items = [{ disc: 5, color: "teal" }])),
      "stacks[1].items[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      variant(tower, (s) => ((s.stacks as Obj[])[1]!.items = [{ disc: 5, size: 1 }])),
      "stacks[1].items[0].size: not a member of a disc",
    ],
    [
      variant(tower, (s) => ((s.stacks as Obj[])[0]!.items = [{ disc: 1 }, { disc: 3 }])),
      "stacks[0].items[1]: a disc of size 3 cannot lie on a smaller one, 1",
    ],
    [
      {
        ...tower,
        stacks: [
          { label: "A", items: [] },
          { label: "B", items: [] },
        ],
      },
      "stacks: the pegs hold no disc",
    ],
    [
      variant(balls, (s) => ((s.stacks as unknown[])[0] = "tube")),
      "stacks[0]: must be a stack with items",
    ],
    [
      variant(balls, (s) => ((s.stacks as Obj[])[0]!.lid = true)),
      "stacks[0].lid: not a member of a stack",
    ],
    [{ ...balls, ops: [] }, "ops: must hold at least 1"],
    [
      { ...balls, ops: Array.from({ length: 15 }, () => ({ do: "undo" })) },
      "ops: must hold at most 14",
    ],
    [{ ...balls, ops: ["take"] }, 'ops[0]: must be a card, as {"do": "take", "from": "A"}'],
    [{ ...balls, ops: [{ do: "pop" }] }, "ops[0].do: must be one of put, take, move, undo"],
    [
      { ...balls, ops: [{ do: "take", from: "Z" }] },
      "ops[0].from: must name a stack by its label: A, B, C",
    ],
    [{ ...balls, ops: [{ do: "take" }] }, "ops[0].from: must name a stack by its label: A, B, C"],
    [
      { ...balls, ops: [{ do: "move", from: "A" }] },
      "ops[0].to: must name a stack by its label: A, B, C",
    ],
    [
      { ...balls, ops: [{ do: "move", from: "A", to: "A" }] },
      "ops[0].to: a move goes to another stack",
    ],
    [
      { ...balls, ops: [{ do: "put", item: { ask: true }, on: "C" }] },
      "ops[0].item: a card puts a thing, not a question mark",
    ],
    [
      { ...balls, ops: [{ do: "take", from: "A", who: "Bartholomew" }] },
      "ops[0].who: at most 8 characters",
    ],
    [{ ...balls, ops: [{ do: "undo", from: "A" }] }, "ops[0].from: not a member of a card undo"],
    [
      { ...tower, ops: [{ do: "take", from: "A" }] },
      "ops[0].do: a disc only moves from peg to peg; pegs take move and undo",
    ],
    [
      { ...balls, ops: [{ do: "take", from: "C" }] },
      "ops[0]: card 1 cannot be done: tube C is empty",
    ],
    [
      { ...balls, ops: [{ do: "move", from: "C", to: "A" }] },
      "ops[0]: card 1 cannot be done: tube C is empty",
    ],
    [
      {
        ...balls,
        ops: [
          { do: "put", item: b("red"), on: "A" },
          { do: "put", item: b("red"), on: "A" },
        ],
      },
      "ops[1]: card 2 cannot be done: tube A is full",
    ],
    [
      {
        ...balls,
        ops: [
          { do: "move", from: "B", to: "A" },
          { do: "move", from: "C", to: "A" },
        ],
      },
      "ops[1]: card 2 cannot be done: tube C is empty",
    ],
    [
      variant(balls, (s) => {
        (s.stacks as Obj[])[1]!.items = [b("blue"), b("blue"), b("red"), b("red")];
        s.ops = [
          { do: "move", from: "B", to: "A" },
          { do: "move", from: "B", to: "A" },
        ];
      }),
      "ops[1]: card 2 cannot be done: tube A is full",
    ],
    [
      {
        ...tower,
        ops: [
          { do: "move", from: "A", to: "B" },
          { do: "move", from: "A", to: "B" },
        ],
      },
      "ops[1]: card 2 cannot be done: the top disc of peg A is larger than the top disc of peg B",
    ],
    [
      { ...balls, ops: [{ do: "undo" }] },
      "ops[0]: card 1 cannot be done: there is no card left to undo",
    ],
    [{ ...balls, goal: [{ items: [] }] }, "goal: must hold at least 3"],
    [
      variant(balls, (s) => ((s.goal as Obj[])[0]!.label = "B")),
      "goal[0].label: the goal keeps the stacks in their order; this is A",
    ],
    [
      variant(
        balls,
        (s) => ((s.goal as Obj[])[0]!.items = [b("red"), b("red"), b("red"), b("red"), b("red")]),
      ),
      "goal[0].items: 5 things do not fit in a tube with room for 4",
    ],
    [variant(balls, (s) => ((s.goal as unknown[])[0] = 3)), "goal[0]: must be a stack with items"],
    [
      variant(balls, (s) => ((s.goal as Obj[])[0]!.capacity = 3)),
      "goal[0].capacity: not a member of a stack of the goal",
    ],
    [
      { ...tower, goal: [{ items: [{ disc: 1 }, { disc: 2 }] }, { items: [] }, { items: [] }] },
      "goal[0].items[1]: a disc of size 2 cannot lie on a smaller one, 1",
    ],
    [
      { ...tower, goal: [{ items: [{ disc: 2 }] }, { items: [{ disc: 2 }] }, { items: [] }] },
      "goal[1].items[0].disc: goal[0].items[0] is of size 2 too; every disc has a size of its own",
    ],
    [
      {
        kind: "tubes",
        style: "pegs",
        stacks: ["A", "B", "C", "D"].map((label) => ({
          label,
          items: label === "A" ? [{ disc: 8 }] : [],
        })),
      },
      "stacks: 4 pegs of this width are 698 px across, more than 616; use fewer, or smaller discs",
    ],
    [
      {
        kind: "tubes",
        style: "piles",
        stacks: [{ items: Array.from({ length: 8 }, () => "toy.gift") }],
        goal: [{ items: Array.from({ length: 8 }, () => "toy.gift") }],
        ops: [{ do: "take", who: "WWWWWWWW" }],
      },
      'ops: the name "WWWWWWWW" is too wide to stand under its card',
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
});
