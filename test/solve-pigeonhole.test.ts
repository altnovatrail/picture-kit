import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { pigeonholeSolver } from "../src/solve/pigeonhole.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("groups");
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("pigeonhole", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("pigeonhole", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const balls = (holder: string, ...piles: [string, number][]) => ({
  kind: "groups",
  groups: [{ holder, items: piles.map(([ball, count]) => ({ thing: { ball }, count })) }],
});

test("the topic's examples prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: balls("jar", ["yellow", 3], ["green", 3]),
      question: { ask: "sure-k-of" },
      givens: { k: 2 },
      options: numbers(1, 2, 3, 4, 6),
      key: 2,
    },
    {
      scene: balls("jar", ["purple", 5], ["orange", 2]),
      question: { ask: "sure-k-of" },
      givens: { k: 1, of: { ball: "orange" } },
      options: numbers(1, 2, 5, 6, 7),
      key: 3,
    },
    {
      scene: balls("box", ["pink", 2], ["orange", 4], ["purple", 7]),
      question: { ask: "sure-k-of" },
      givens: { k: 2 },
      options: numbers(2, 3, 4, 6, 13),
      key: 2,
    },
    {
      scene: balls("basket", ["red", 5], ["blue", 2]),
      question: { ask: "sure-one-of-each" },
      options: numbers(2, 3, 5, 6, 7),
      key: 3,
    },
    {
      scene: balls("box", ["blue", 3], ["yellow", 4], ["green", 5]),
      question: { ask: "sure-k-of" },
      givens: { k: 2, of: { ball: "yellow" } },
      options: numbers(3, 8, 9, 10, 12),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "pigeonhole", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.givens ?? task.question));
});

test("the unluckiest handful of the gallery's containers, and one more", () => {
  const flowers = gallery[15]; // 4 tulips, 3 sunflowers, 2 roses
  assert.deepEqual(prove("pigeonhole", flowers, { ask: "sure-k-of" }, { k: 2 }), {
    proved: true,
    answer: { number: 4 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[0].items[2]"],
  });
  assert.deepEqual(answer(flowers, { ask: "sure-k-of" }, { k: 3 }), { number: 7 });
  assert.deepEqual(answer(flowers, { ask: "sure-one-of-each" }), { number: 8 });
  assert.deepEqual(
    answer(flowers, { ask: "sure-one-of-each" }, { of: ["nature.tulip", "nature.sunflower"] }),
    { number: 7 },
  );
  assert.deepEqual(answer(gallery[7], { ask: "sure-k-of" }, { k: 2, of: "toy.basketball" }), {
    number: 6,
  });
});

test("a sure that cannot happen is never sure, an option of its own", () => {
  const jar = balls("jar", ["green", 1], ["red", 4]);
  const two = prove("pigeonhole", jar, { ask: "sure-k-of" }, { k: 2, of: { ball: "green" } });
  assert.deepEqual(two, {
    proved: true,
    answer: { text: "never" },
    reads: ["groups[0].items[0]", "groups[0].items[1]"],
  });
  const five = prove("pigeonhole", jar, { ask: "sure-k-of" }, { k: 5 });
  assert.deepEqual(five.proved && five.answer, { text: "never" });
  const task = {
    solver: "pigeonhole",
    scene: jar,
    question: { ask: "sure-k-of" },
    givens: { k: 2, of: { ball: "green" } },
    options: [{ number: 2 }, { number: 3 }, { number: 5 }, { text: "never" }],
    key: 3,
  };
  assert.deepEqual(checkTask(task), []);
});

test("a question that does not fit the container is refused with its path", () => {
  assert.deepEqual(refused(gallery[0], { ask: "sure-k-of" }, { k: 2 }), [
    "groups: the things are taken from one container, one group",
  ]);
  assert.deepEqual(refused(gallery[16], { ask: "sure-k-of" }, { k: 2 }), [
    "groups[0]: holds one thing only, so every handful is alike",
  ]);
  const twice = balls("jar", ["red", 2], ["red", 3]);
  assert.deepEqual(refused(twice, { ask: "sure-one-of-each" }), [
    "groups[0].items[1]: red balls stand in two items",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-k-of" }, { k: 0, of: "fruit.apple", n: 1 }), [
    "givens.n: not a member of the givens of sure-k-of",
    "givens.k: must be from 1 to 24",
    "givens.of: the container holds no apples",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-one-of-each" }, { k: 2, of: [] }), [
    "givens.k: not a member of the givens of sure-one-of-each",
    "givens.of: must hold at least 1",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-one-of-each" }, { of: ["nature.oak"] }), [
    'givens.of[0]: "nature.oak" is not an object of the list',
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure-k-of" }, "two"), [
    "givens: must be an object",
  ]);
  assert.deepEqual(refused(gallery[15], { ask: "sure" }), [
    "question.ask: must be one of sure-k-of, sure-one-of-each, sure-set, sure-pair, sure-kinds, sure-in-one, things-for, boxes-for, count-from-sure, from-promises, most-apart, sure-votes, pieces-of-row",
  ]);
});

test("the facts are the container's items, and no scene proves nothing", () => {
  assert.deepEqual(pigeonholeSolver.facts(gallery[0] as never), [
    "groups[0].items[0]",
    "groups[0].items[1]",
    "groups[1].items[0]",
    "groups[1].items[1]",
  ]);
  assert.equal(pigeonholeSolver.solve(undefined, { ask: "sure-k-of" }, { k: 2 }).proved, false);
  assert.equal(pigeonholeSolver.questions.length, 13);
});

test("a fence hides its things, so nothing is taken from it", () => {
  const fenced = { kind: "groups", groups: [{ holder: "fence", items: [] }] };
  assert.deepEqual(refused(fenced, { ask: "sure-one-of-each" }), [
    "groups[0].holder: a fence hides what stands behind it; the things are taken from a container",
  ]);
});

const gloves = (...piles: [string, string, number][]) => ({
  kind: "groups",
  groups: [
    {
      holder: "box",
      items: piles.map(([ball, label, count]) => ({ thing: { ball, label }, count })),
    },
  ],
});
const box = gloves(["black", "L", 4], ["black", "R", 4], ["brown", "L", 6], ["brown", "R", 6]);
const want = (...wanted: [string, number][]) => ({
  want: wanted.map(([ball, count]) => ({ thing: { ball }, count })),
});

test("sure-set: every wanted count at once, the wish that fails last", () => {
  const bag = balls("box", ["red", 7], ["blue", 5], ["green", 4]);
  assert.deepEqual(prove("pigeonhole", bag, { ask: "sure-set" }, want(["red", 2], ["blue", 3])), {
    proved: true,
    answer: { number: 14 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[0].items[2]"],
  });
  assert.deepEqual(answer(bag, { ask: "sure-set" }, want(["green", 4])), { number: 16 });
  assert.deepEqual(answer(bag, { ask: "sure-set" }, want(["red", 1], ["green", 5])), {
    text: "never",
  });
  assert.deepEqual(answer(balls("jar", ["red", 7]), { ask: "sure-set" }, want(["red", 2])), {
    number: 2,
  });
});

test("sure-set: a wrong list of what is wanted is refused with its path", () => {
  const bag = balls("box", ["red", 7], ["blue", 5]);
  const ask = { ask: "sure-set" };
  assert.deepEqual(refused(bag, ask), ["givens.want: must be a list"]);
  assert.deepEqual(refused(bag, ask, { want: [], k: 2 }), [
    "givens.k: not a member of the givens of sure-set",
    "givens.want: must hold at least 1",
  ]);
  assert.deepEqual(refused(bag, ask, want(["red", 2], ["blue", 1], ["red", 1])), [
    "givens.want[2].thing: is the same as that of givens.want[0]",
  ]);
  assert.deepEqual(
    refused(bag, ask, {
      want: ["red", { thing: { ball: "green" }, count: 25, of: 1 }, { count: 1 }],
    }),
    [
      "givens.want[0]: must be a thing and a count",
      "givens.want[1].of: not a member of a thing wanted",
      "givens.want[1].thing: the container holds no green balls",
      "givens.want[1].count: must be from 1 to 24",
      "givens.want[2].thing: must be an object id or a thing",
    ],
  );
});

test("sure-pair: a left and a right one of one colour, of any or of the colour named", () => {
  const ask = { ask: "sure-pair" };
  assert.deepEqual(prove("pigeonhole", box, ask), {
    proved: true,
    answer: { number: 11 },
    reads: [0, 1, 2, 3].map((j) => `groups[0].items[${j}]`),
  });
  assert.deepEqual(answer(box, ask, { of: { ball: "black" } }), { number: 17 });
  const one = gloves(["red", "R", 5], ["red", "L", 2]);
  assert.deepEqual(answer(one, ask), { number: 6 });
  assert.deepEqual(answer(one, ask, { of: { ball: "red" } }), { number: 6 });
});

test("sure-pair: what is no left or right ball, or makes no pair, is refused", () => {
  const ask = { ask: "sure-pair" };
  const none = "sure-pair takes balls labelled L or R alone";
  assert.deepEqual(refused(gloves(["red", "L", 2], ["red", "X", 2]), ask), [
    `groups[0].items[1].thing: ${none}`,
  ]);
  assert.deepEqual(refused(gallery[15], ask), [
    `groups[0].items[0].thing: ${none}`,
    `groups[0].items[1].thing: ${none}`,
    `groups[0].items[2].thing: ${none}`,
  ]);
  assert.deepEqual(refused(balls("jar", ["red", 2], ["blue", 2]), ask, { of: { ball: "red" } }), [
    `groups[0].items[0].thing: ${none}`,
    `groups[0].items[1].thing: ${none}`,
  ]);
  assert.deepEqual(refused(gloves(["red", "L", 2]), ask), [
    "groups[0]: the red balls all have the label L, so none make a pair",
  ]);
  assert.deepEqual(refused(gloves(["red", "L", 1], ["red", "R", 1], ["blue", "R", 2]), ask), [
    "groups[0]: the blue balls all have the label R, so none make a pair",
  ]);
  const three = gloves(["red", "L", 1], ["red", "R", 1], ["blue", "R", 2], ["pink", "L", 2]);
  assert.equal(refused(three, ask)[0], "groups[0]: sure-pair takes balls of at most two colours");
  // The same ball written with its members in another order is still the same ball.
  const again = gloves(["red", "L", 1], ["red", "R", 1]);
  again.groups[0]!.items.push({ thing: { label: "L", ball: "red" }, count: 3 });
  assert.deepEqual(refused(again, ask), ["groups[0].items[2]: red balls L stand in two items"]);
  assert.deepEqual(refused(box, ask, { of: "black" }), [
    'givens.of: must be a ball of a colour, as {"ball": "black"}',
  ]);
  assert.deepEqual(refused(box, ask, { of: { ball: "black", label: "L" } }), [
    "givens.of.label: not a member of the colour of a pair",
  ]);
  assert.deepEqual(refused(box, ask, { of: { ball: "green" } }), [
    "givens.of: the container holds no green balls",
  ]);
  assert.match(
    refused(box, ask, { of: { ball: "mud" } })[0]!,
    /^givens\.of\.ball: must be a colour/,
  );
});

test("sure-kinds: so many different things, the largest piles first", () => {
  const ask = { ask: "sure-kinds" };
  const jar = balls("jar", ["red", 8], ["blue", 3], ["green", 2]);
  assert.deepEqual(prove("pigeonhole", jar, ask, { kinds: 2 }), {
    proved: true,
    answer: { number: 9 },
    reads: ["groups[0].items[0]", "groups[0].items[1]", "groups[0].items[2]"],
  });
  assert.deepEqual(answer(jar, ask, { kinds: 3 }), answer(jar, { ask: "sure-one-of-each" }));
  const four = balls("jar", ["red", 2], ["blue", 5], ["green", 6], ["pink", 4]);
  assert.deepEqual(answer(four, ask, { kinds: 3 }), { number: 12 });
  assert.deepEqual(refused(jar, ask, { kinds: 4 }), ["givens.kinds: must be from 2 to 3"]);
  assert.deepEqual(refused(jar, ask, { kinds: 1 }), ["givens.kinds: must be from 2 to 3"]);
  assert.deepEqual(refused(jar, ask), ["givens.kinds: must be a whole number"]);
  assert.deepEqual(refused(balls("jar", ["red", 8]), ask, { kinds: 2 }), [
    "groups[0]: holds one thing only, so every handful is alike",
  ]);
});

/** surely is the fewest things after which every handful of the counts has the wish, tried one by one. */
function surely(counts: readonly number[], wish: (hand: number[]) => boolean): number | "never" {
  let hands: number[][] = [[]];
  for (const c of counts)
    hands = hands.flatMap((h) => Array.from({ length: c + 1 }, (_, k) => [...h, k]));
  const unlucky = hands.filter((h) => !wish(h)).map((h) => h.reduce((s, k) => s + k, 0));
  const all = counts.reduce((s, k) => s + k, 0);
  const most = Math.max(...unlucky);
  return most === all ? "never" : most + 1;
}

test("sure-set, sure-pair and sure-kinds agree with every handful there is", () => {
  const colours = ["red", "blue", "green", "pink"];
  const told = (scene: unknown, ask: string, givens?: unknown) => {
    const a = answer(scene, { ask }, givens);
    return "number" in a ? a.number : "text" in a && a.text;
  };
  const small = [1, 2, 4];
  for (const a of small)
    for (const b of small)
      for (const c of small) {
        const jar = balls("jar", ["red", a], ["blue", b], ["green", c]);
        for (const i of [1, 2, 3])
          for (const j of [1, 2, 3])
            assert.equal(
              told(jar, "sure-set", want(["red", i], ["green", j])),
              surely([a, b, c], (h) => h[0]! >= i && h[2]! >= j),
            );
        for (const d of small) {
          const counts = [a, b, c, d];
          const four = balls("jar", ...counts.map((k, i) => [colours[i]!, k] as [string, number]));
          for (const kinds of [2, 3, 4])
            assert.equal(
              told(four, "sure-kinds", { kinds }),
              surely(counts, (h) => h.filter((k) => k > 0).length >= kinds),
            );
          const pairs = gloves(
            ["red", "L", a],
            ["red", "R", b],
            ["blue", "L", c],
            ["blue", "R", d],
          );
          const red = (h: number[]) => h[0]! > 0 && h[1]! > 0;
          const blue = (h: number[]) => h[2]! > 0 && h[3]! > 0;
          assert.equal(
            told(pairs, "sure-pair"),
            surely(counts, (h) => red(h) || blue(h)),
          );
          assert.equal(told(pairs, "sure-pair", { of: { ball: "red" } }), surely(counts, red));
        }
      }
});

test("the tasks of sets, pairs and kinds prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: balls("box", ["red", 7], ["blue", 5], ["green", 4]),
      question: { ask: "sure-set" },
      givens: want(["red", 2], ["blue", 3]),
      options: numbers(5, 11, 12, 13, 14),
      key: 4,
    },
    { scene: box, question: { ask: "sure-pair" }, options: numbers(2, 3, 7, 10, 11), key: 4 },
    {
      scene: balls("jar", ["red", 8], ["blue", 3], ["green", 2]),
      question: { ask: "sure-kinds" },
      givens: { kinds: 2 },
      options: numbers(2, 3, 8, 9, 12),
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "pigeonhole", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

const empty = (count: number, holder = "box") =>
  Array.from({ length: count }, () => ({ holder, items: [] as unknown[] }));
const loose = (count: number) => ({ items: [{ thing: { ball: "blue" }, count }] });
const scene = (...groups: unknown[]) => ({ kind: "groups", groups });

test("sure-in-one and things-for count the boxes and the things, told or drawn", () => {
  const most = { ask: "sure-in-one" };
  for (const [things, boxes, number] of [
    [37, 6, 7],
    [36, 9, 4],
    [370, 12, 31],
    [3, 2, 2],
  ] as const)
    assert.deepEqual(answer(undefined, most, { things, boxes }), { number });
  assert.deepEqual(prove("pigeonhole", scene(loose(17), ...empty(5)), most), {
    proved: true,
    answer: { number: 4 },
    reads: ["groups[0]", "groups[1]", "groups[2]", "groups[3]", "groups[4]", "groups[5]"],
  });
  const packs = { items: [{ thing: "fruit.apple", count: 37, packs: true }] };
  assert.deepEqual(answer(scene(...empty(12, "jar"), packs), most), { number: 4 });
  const fewest = { ask: "things-for" };
  for (const [boxes, together, number] of [
    [12, 3, 25],
    [4, 5, 17],
    [3, 4, 10],
    [366, 3, 733],
    [9999, 2, 10000],
  ] as const)
    assert.deepEqual(answer(undefined, fewest, { boxes, together }), { number });
  assert.deepEqual(answer(scene(...empty(4)), fewest, { together: 5 }), { number: 17 });
  assert.deepEqual(
    checkTask({
      solver: "pigeonhole",
      scene: scene(loose(17), ...empty(5)),
      question: most,
      options: numbers(2, 3, 4, 5, 17),
      key: 2,
    }),
    [],
  );
});

test("boxes-for and count-from-sure read the statement alone", () => {
  const boxes = { ask: "boxes-for" };
  assert.deepEqual(answer(undefined, boxes, { things: 40, together: 6 }), { number: 7 });
  assert.deepEqual(answer(undefined, boxes, { things: 30, together: 4 }), { number: 9 });
  assert.deepEqual(answer(undefined, boxes, { things: 3, together: 2 }), { number: 2 });
  const back = { ask: "count-from-sure" };
  assert.deepEqual(answer(undefined, back, { things: 30, take: 12, k: 1 }), { number: 19 });
  assert.deepEqual(answer(undefined, back, { things: 30, take: 30, k: 3 }), { number: 3 });
  // The way back agrees with sure-k-of on the container it tells of.
  const jar = balls("jar", ["red", 7], ["blue", 9]);
  assert.deepEqual(answer(jar, { ask: "sure-k-of" }, { k: 2, of: { ball: "red" } }), {
    number: 11,
  });
  assert.deepEqual(answer(undefined, back, { things: 16, take: 11, k: 2 }), { number: 7 });
});

/** fullest gives the fullest box of every way to share things out among boxes. */
function fullest(things: number, boxes: number): number[] {
  if (boxes === 1) return [things];
  return Array.from({ length: things + 1 }, (_, here) =>
    fullest(things - here, boxes - 1).map((most) => Math.max(most, here)),
  ).flat();
}

test("what is sure of some box is what every way to share the things out keeps", () => {
  const sure = (things: number, boxes: number) => Math.min(...fullest(things, boxes));
  for (let boxes = 2; boxes <= 4; boxes++) {
    for (let things = boxes + 1; things <= 11; things++)
      assert.deepEqual(answer(undefined, { ask: "sure-in-one" }, { things, boxes }), {
        number: sure(things, boxes),
      });
    for (let together = 2; together <= 4; together++) {
      let things = 1;
      while (sure(things, boxes) < together) things++;
      assert.deepEqual(answer(undefined, { ask: "things-for" }, { boxes, together }), {
        number: things,
      });
    }
  }
  for (let things = 3; things <= 9; things++)
    for (let together = 2; together <= 4; together++) {
      let boxes = 1;
      while (sure(things, boxes + 1) >= together) boxes++;
      if (boxes < 2) continue;
      assert.deepEqual(answer(undefined, { ask: "boxes-for" }, { things, together }), {
        number: boxes,
      });
    }
});

test("a sharing question refuses numbers that make nothing sure, and any other scene", () => {
  const most = { ask: "sure-in-one" };
  const fewest = { ask: "things-for" };
  const boxes = "2 to 12 empty holders of one sort";
  assert.deepEqual(refused(undefined, most), [
    "givens.things: must be a whole number",
    "givens.boxes: must be a whole number",
  ]);
  assert.deepEqual(refused(undefined, most, { things: 6, boxes: 6 }), [
    "givens.things: must be more than givens.boxes, or no box is sure to hold two",
  ]);
  assert.deepEqual(refused(scene(loose(5), ...empty(5)), most), [
    "groups: there are no more things than boxes, so no box is sure to hold two",
  ]);
  assert.deepEqual(refused(scene(loose(9), ...empty(5)), most, { things: 9, boxes: 5 }), [
    "givens.things: the scene shows the things; leave the number out",
    "givens.boxes: the scene shows the boxes; leave the number out",
  ]);
  assert.deepEqual(refused(scene(...empty(5)), most), [
    "groups: sure-in-one reads the things too, a group with no holder",
  ]);
  assert.deepEqual(refused(scene(loose(9)), most), [
    `groups: sure-in-one reads the boxes, ${boxes}, and the scene has none`,
  ]);
  const mixed = [
    { thing: { ball: "blue" }, count: 5 },
    { thing: { ball: "red" }, count: 5 },
  ];
  assert.deepEqual(refused(scene({ holder: "basket", items: mixed }, ...empty(5)), most), [
    "groups[0].holder: the things to share stand with no holder",
    "groups[0].items[1].thing: the things to share are of one kind",
  ]);
  assert.deepEqual(refused(scene(loose(9), ...empty(5)), fewest, { together: 1, boxes: 5 }), [
    `groups[0]: things-for reads ${boxes} and nothing else`,
    "givens.boxes: the scene shows the boxes; leave the number out",
    "givens.together: must be from 2 to 100",
  ]);
  assert.deepEqual(refused(undefined, fewest, { boxes: 5000, together: 3 }), [
    "givens.together: it takes 10001 things, more than 10000",
  ]);
  assert.deepEqual(refused(scene(...empty(3)), { ask: "boxes-for" }, { things: 9, together: 2 }), [
    "scene: boxes-for reads no scene; the statement tells the numbers",
  ]);
  assert.deepEqual(refused(undefined, { ask: "boxes-for" }, { things: 10, together: 6 }), [
    "givens.together: even in two boxes 10 things may lie with fewer than 6 in each",
  ]);
  const back = { ask: "count-from-sure" };
  assert.deepEqual(refused(undefined, back, { things: 9, take: 2, k: 3 }), [
    "givens.take: 2 things never hold 3 alike",
  ]);
  assert.deepEqual(refused(undefined, back, { things: 9, take: 10, k: 3 }), [
    "givens.take: the container holds 9, fewer than 10",
  ]);
  assert.deepEqual(refused(undefined, back, { things: 1, take: 1.5, k: 0, boxes: 2 }), [
    "givens.boxes: not a member of the givens of count-from-sure",
    "givens.things: must be from 2 to 10000",
    "givens.k: must be from 1 to 24",
    "givens.take: must be a whole number",
  ]);
  assert.deepEqual(refused(scene(...empty(3)), { ask: "sure-k-of" }, { k: 2 }), [
    "groups: the things are taken from one container, one group",
  ]);
  assert.deepEqual(pigeonholeSolver.facts(scene(loose(9), ...empty(2)) as never), [
    "groups[0].items[0]",
    "groups[1]",
    "groups[2]",
  ]);
});

test("the boxes of a question are two or more, with one group of things", () => {
  const things = { items: [{ thing: "fruit.apple", count: 5 }] };
  const box = { holder: "box", items: [] };
  const scene = (...groups: object[]) => ({ kind: "groups", groups });
  const one = refused(scene(things, box), { ask: "sure-in-one" });
  assert.match(one[0]!, /^groups: sure-in-one reads .*, and the scene has 1$/);
  const two = refused(scene(things, box, things, box), { ask: "sure-in-one" });
  assert.ok(
    two.includes("groups[2]: sure-in-one reads one group of things beside the boxes"),
    two.join("\n"),
  );
});
