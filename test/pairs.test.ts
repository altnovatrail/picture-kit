import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cardAt,
  fitsCounts,
  missingCount,
  nameOf,
  type PairsScene,
  pairs,
  pairsOf,
} from "../src/kinds/pairs.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  pairs.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = pairs.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: cards, lines, bold pairs, ranks, counts. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const ranked: Obj = {
  kind: "pairs",
  titles: ["children", "gifts"],
  left: [
    { label: "Ann", thing: "person.girl" },
    { label: "Ben", thing: "person.boy" },
    { label: "Cat" },
  ],
  right: [{ thing: "toy.kite" }, { thing: "toy.drum" }, { label: "box" }],
  links: [
    ["Ann", "toy.kite", 1],
    ["Ann", "toy.drum", 2],
    ["Ben", "toy.kite", 1],
    [2, 2],
    ["Cat", "toy.drum"],
  ],
  chosen: [["Ann", "toy.drum"]],
};

const counts: Obj = {
  kind: "pairs",
  left: [
    { label: "A", count: 2 },
    { label: "B", count: "?" },
  ],
  right: [
    { label: "C", count: 1 },
    { label: "D", count: 2 },
    { label: "E", count: 0 },
  ],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("pairs") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every card, line, bold pair, rank and count is drawn once", () => {
  const svg = paint(ranked).svg;
  assert.equal(drawn(svg, "card"), 6);
  assert.equal(drawn(svg, "link"), 5);
  assert.equal(drawn(svg, "chosen"), 1);
  assert.equal(drawn(svg, "rank"), 3);
  assert.equal(drawn(svg, "count"), 0);
  // A second choice is dashed; a first choice and a line with no rank are not.
  assert.equal(svg.split('stroke-dasharray="8 6"').length - 1, 1);
  for (const words of ["children", "gifts", "Ann", "Ben", "Cat", "box"])
    assert.ok(svg.includes(`>${words}</text>`), words);
  const numbers = paint(counts).svg;
  assert.equal(drawn(numbers, "count"), 5);
  assert.equal(drawn(numbers, "link"), 0);
  assert.ok(numbers.includes(">?</text>"));
  // Without lines the columns stand closer together.
  assert.ok(
    paint(counts).width <
      paint({
        ...counts,
        left: [
          { label: "A", count: 1 },
          { label: "B", count: 2 },
        ],
      }).width +
        1,
  );
});

test("the two ranked lines of a card leave it apart, the upper one to the upper card", () => {
  const svg = paint(ranked).svg;
  const lines = [
    ...svg.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g),
  ].map((m) => m.slice(1).map((v) => Number(v)));
  // Ann's first choice, the kite, is the upper card: its line leaves above the one to the drum.
  const [kite, drum] = lines;
  assert.ok(kite![1]! < drum![1]!);
  assert.ok(kite![3]! < drum![3]!);
  // A card with one ranked line, Ben's, sends it from its middle, like a line with no rank.
  assert.equal(lines[2]![1], lines[3]![1]! - 64);
});

test("the words say every card, line, choice, bold pair and count, and never more", () => {
  assert.equal(
    pairs.describe(ranked),
    "Two columns of cards, on the left, children: a girl labelled Ann, a boy labelled Ben and a card labelled Cat; on the right, gifts: a kite, a drum and a card labelled box. Lines join the pairs allowed, a mark 1 on a solid line for a first choice, a mark 2 on a dashed line for a second: Ann chose the kite first and the drum second; Ben chose the kite first; Cat is joined to box and the drum. Bold lines show the pairs already made: Ann with the drum.",
  );
  assert.equal(
    pairs.describe(counts),
    "Two columns of cards, on the left, 2 cards: a card labelled A and a card labelled B; on the right, 3 cards: a card labelled C, a card labelled D and a card labelled E. No lines are drawn: the number by each card says how many cards of the other column it is joined to: A 2, B a question mark; C 1, D 2, E 0.",
  );
  const bare = { kind: "pairs", left: [{ label: "A" }], right: [{ thing: "toy.kite" }] };
  assert.equal(
    pairs.describe(bare),
    "Two columns of cards, on the left, one card: a card labelled A; on the right, one card: a kite.",
  );
  const lonely = { ...bare, left: [{ label: "A" }, { label: "B" }], links: [["A", 0]] };
  assert.match(pairs.describe(lonely), /A is joined to the kite; no line leaves B\.$/);
});

test("cards are found by label, object or index, and counts fit lines or not", () => {
  const s = ranked as unknown as PairsScene;
  assert.equal(cardAt(s.right, "toy.kite"), 0);
  assert.equal(cardAt(s.right, "box"), 2);
  assert.equal(cardAt(s.right, 1), 1);
  assert.equal(cardAt(s.right, 3), -1);
  assert.equal(cardAt(s.right, 1.5), -1);
  assert.equal(cardAt(s.right, "toy.ball"), -1);
  assert.equal(nameOf(s.right[0]!), "kite");
  assert.equal(nameOf(s.left[2]!), "Cat");
  assert.deepEqual(pairsOf(s), {
    left: 3,
    right: 3,
    links: [
      { l: 0, r: 0, rank: 1 },
      { l: 0, r: 1, rank: 2 },
      { l: 1, r: 0, rank: 1 },
      { l: 2, r: 2 },
      { l: 2, r: 1 },
    ],
    chosen: [{ l: 0, r: 1 }],
  });
  assert.equal(missingCount(counts as unknown as PairsScene), 1);
  assert.equal(missingCount(ranked as unknown as PairsScene), undefined);
  const right = {
    ...counts,
    left: [
      { label: "A", count: 2 },
      { label: "B", count: 1 },
    ],
    right: [{ label: "C", count: "?" }],
  };
  assert.equal(missingCount(right as unknown as PairsScene), 3);
  assert.ok(fitsCounts([2, 1], [1, 2, 0]));
  assert.ok(fitsCounts([3, 3, 2, 1], [4, 3, 2]));
  assert.ok(!fitsCounts([2, 1], [1, 1]));
  // The sums agree, yet the card of 3 lines has only two cards to join.
  assert.ok(!fitsCounts([2, 2], [3, 1]));
});

test("every limit refuses with its path", () => {
  const two = { kind: "pairs", left: [{ label: "A" }], right: [{ label: "B" }] };
  const cases: [Obj, string][] = [
    [{ ...ranked, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...ranked, titles: ["children"] }, "titles: must hold at least 2"],
    [{ ...ranked, titles: ["children", "a very long title"] }, "titles[1]: at most 14 characters"],
    [{ ...two, left: [] }, "left: must hold at least 1"],
    [
      { ...two, right: Array.from({ length: 7 }, (_, i) => ({ label: `R${i}` })) },
      "right: must hold at most 6",
    ],
    [
      { ...two, left: ["A"] },
      'left[0]: must be a card, as {"label": "Ann", "thing": "person.girl"}',
    ],
    [{ ...two, left: [{ label: "A", size: 2 }] }, "left[0].size: not a member of a card"],
    [{ ...two, left: [{ label: "Alexandra" }] }, "left[0].label: at most 8 characters"],
    [
      { ...two, left: [{ thing: "toy.ball" }] },
      'left[0].thing: "toy.ball" is not an object of the list',
    ],
    [{ ...two, left: [{}] }, 'left[0]: must have a label, a thing or both, as {"label": "Ann"}'],
    [
      { ...two, left: [{ label: "A", count: -1 }] },
      'left[0].count: must be a whole number from 0, or "?"',
    ],
    [
      { ...two, right: [{ label: "A" }] },
      'right[0]: "A" names another card already; give each card a name of its own',
    ],
    [
      { ...two, left: [{ thing: "toy.kite" }], right: [{ thing: "toy.kite" }] },
      'right[0]: "kite" names another card already; give each card a name of its own',
    ],
    [
      variant(counts, (s) => delete (s.right as Obj[])[2]!.count),
      "right[2].count: every card shows a count, or none does",
    ],
    [
      variant(counts, (s) => ((s.right as Obj[])[0]!.count = "?")),
      "right[0].count: only one card may show a question mark",
    ],
    [
      variant(counts, (s) => ((s.left as Obj[])[0]!.count = 4)),
      "left[0].count: at most 3, the cards of the other column",
    ],
    [
      { ...counts, links: [["A", "C"]] },
      "links: the counts stand for the lines; leave the lines out",
    ],
    [
      { ...counts, chosen: [["A", "C"]] },
      "chosen: the counts stand for the lines; draw no bold pairs",
    ],
    [
      variant(counts, (s) => ((s.right as Obj[])[1]!.count = 0)),
      "left[1].count: the question mark would stand for -1, and a card has from 0 to 3 lines",
    ],
    [
      variant(counts, (s) => ((s.left as Obj[])[1]!.count = 2)),
      "left: the counts on the left add up to 4 and those on the right to 3; each line counts once on each side",
    ],
    [
      {
        kind: "pairs",
        left: [
          { label: "A", count: 2 },
          { label: "B", count: 2 },
        ],
        right: [
          { label: "C", count: 3 },
          { label: "D", count: 1 },
        ],
      },
      "right[0].count: at most 2, the cards of the other column",
    ],
    [
      {
        kind: "pairs",
        left: [
          { label: "A", count: 3 },
          { label: "B", count: 1 },
        ],
        right: [
          { label: "C", count: 2 },
          { label: "D", count: 2 },
          { label: "E", count: 0 },
        ],
      },
      "right: no lines between the cards, none joining two cards twice, give these counts",
    ],
    [{ ...ranked, links: [] }, "links: must hold at least 1"],
    [
      { ...ranked, links: ["Ann"], chosen: undefined },
      'links[0]: must be a pair of cards, as ["Ann", "toy.kite"], or with the rank of the choice, as ["Ann", "toy.kite", 1]',
    ],
    [
      { ...ranked, links: [["Zed", 0]], chosen: undefined },
      "links[0][0]: no card of left is named Zed",
    ],
    [{ ...ranked, links: [[0, 5]], chosen: undefined }, "links[0][1]: no card of right is at 5"],
    [
      { ...ranked, links: [[0, true]], chosen: undefined },
      "links[0][1]: must name a card of right, by its label or its index",
    ],
    [
      { ...ranked, links: [["Ann", 0, 3]], chosen: undefined },
      "links[0][2]: the rank of a choice is 1, the first, or 2, the second",
    ],
    [
      {
        ...ranked,
        links: [
          ["Ann", 0],
          [0, "toy.kite"],
        ],
        chosen: undefined,
      },
      "links[1]: Ann and the kite are joined already",
    ],
    [
      {
        ...ranked,
        links: [
          ["Ann", 0, 1],
          ["Ann", 1],
        ],
        chosen: undefined,
      },
      "links[0]: Ann ranks a choice, so each of its lines needs a rank",
    ],
    [
      {
        ...ranked,
        links: [
          ["Ann", 0, 1],
          ["Ann", 1, 1],
        ],
        chosen: undefined,
      },
      "links[0][2]: Ann has more than one choice ranked 1",
    ],
    [
      { ...ranked, links: [["Ann", 0, 2]], chosen: undefined },
      "links[0][2]: Ann has a second choice but no first",
    ],
    [
      { ...ranked, links: undefined },
      "chosen: bold pairs are drawn over the lines of links; give the lines too",
    ],
    [{ ...ranked, chosen: [] }, "chosen: must hold at least 1"],
    [
      { ...ranked, chosen: [["Ann"]] },
      'chosen[0]: must be a pair of cards, as ["Ann", "toy.kite"]',
    ],
    [{ ...ranked, chosen: [["Ann", "Bo"]] }, "chosen[0][1]: no card of right is named Bo"],
    [
      { ...ranked, chosen: [["Ben", "box"]] },
      "chosen[0]: no line joins Ben and box; a bold pair is one of the pairs allowed",
    ],
    [
      {
        ...ranked,
        chosen: [
          ["Ann", "toy.kite"],
          ["Ann", "toy.drum"],
        ],
      },
      "chosen[1][0]: Ann is in a bold pair already",
    ],
    [
      {
        ...ranked,
        chosen: [
          ["Ann", "toy.kite"],
          ["Ben", "toy.kite"],
        ],
      },
      "chosen[1][1]: The kite is in a bold pair already",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  // The widest cards there may be, an object and a label of 8 capitals, still fit in 640.
  const widest = (side: string) =>
    Array.from({ length: 6 }, (_, i) => ({ label: `${side}WWWWWW${i}`, thing: "person.boy" }));
  assert.ok(
    paint({ kind: "pairs", left: widest("L"), right: widest("R"), links: [[0, 0]] }).width <= 640,
  );
});
