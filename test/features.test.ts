import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  boxOf,
  conditionWords,
  type FeaturesScene,
  features,
  hasWords,
  keeps,
  lookOf,
  questionWords,
  type TreeNode,
} from "../src/kinds/features.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, render, SceneError } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  features.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = features.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: cards, creatures and their parts, rules, groups, a tree. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const ruled: Obj = {
  kind: "features",
  rules: [
    { feature: "eyes", is: 3 },
    { feature: "hat", is: true, not: true },
  ],
  cards: [
    {
      label: "A",
      color: "green",
      eyes: 3,
      horns: 2,
      legs: 4,
      pattern: "spots",
      hat: true,
      tail: true,
    },
    { label: "B", color: "blue", eyes: 1, legs: 0, pattern: "stripes" },
    { ask: true, label: "C" },
  ],
};

const zogs: Obj = {
  kind: "features",
  groups: [
    {
      title: "These are Zogs",
      cards: [
        { color: "red", horns: 2 },
        { color: "blue", body: "square", horns: 2, legs: 3 },
      ],
    },
    {
      title: "These are not Zogs",
      cards: [
        { color: "red", horns: 1 },
        { color: "yellow", body: "triangle" },
      ],
    },
  ],
};

const tree: TreeNode = {
  feature: "eyes",
  is: 3,
  yes: { feature: "hat", is: true, yes: { box: "1" }, no: { box: "2" } },
  no: { box: "3" },
};

const sorted: Obj = {
  kind: "features",
  cards: [
    { label: "A", color: "green", eyes: 3, hat: true },
    { label: "B", color: "blue", eyes: 3 },
    { label: "C", color: "red" },
  ],
  tree,
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("features") as Obj[];
  assert.ok(scenes.length >= 24);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every card, creature, eye, horn, leg, spot, stripe, hat, tail and rule is drawn once", () => {
  const svg = paint(ruled).svg;
  assert.equal(drawn(svg, "card"), 3);
  assert.equal(drawn(svg, "creature"), 2);
  assert.equal(drawn(svg, "body"), 2);
  assert.equal(drawn(svg, "eye"), 3 + 1);
  assert.equal(drawn(svg, "horn"), 2);
  assert.equal(drawn(svg, "leg"), 4);
  assert.equal(drawn(svg, "mouth"), 2);
  assert.equal(drawn(svg, "spot"), 5);
  assert.equal(drawn(svg, "stripe"), 3);
  assert.equal(drawn(svg, "hat"), 1);
  assert.equal(drawn(svg, "tail"), 1);
  assert.equal(drawn(svg, "rule"), 2);
  assert.ok(svg.includes(">?</text>"));
  for (const label of ["A", "B", "C", "3 eyes", "a hat"])
    assert.ok(svg.includes(`>${label}</text>`));
  // Each body has its own spots and stripes, all clear of the face.
  const parts = (body: string, pattern: string, what: string) =>
    drawn(paint({ kind: "features", cards: [{ color: "red", body, pattern }] }).svg, what);
  assert.deepEqual(
    ["round", "oval", "square", "triangle"].map((b) => [
      parts(b, "spots", "spot"),
      parts(b, "stripes", "stripe"),
    ]),
    [
      [5, 3],
      [5, 3],
      [6, 3],
      [3, 3],
    ],
  );
  for (const k of [0, 1, 2, 3, 4, 5, 6]) {
    const legs = paint({ kind: "features", cards: [{ color: "pink", legs: k }] }).svg;
    assert.equal(drawn(legs, "leg"), k);
  }
  for (const k of [0, 1, 2, 3]) {
    const horns = paint({ kind: "features", cards: [{ color: "pink", horns: k }] }).svg;
    assert.equal(drawn(horns, "horn"), k);
  }
  // The tail curls out of the body and ends in a tuft of its colour; it closes no shape.
  const tail = paint({ kind: "features", cards: [{ color: "pink", tail: true }] }).svg;
  assert.match(tail, /fill="none"[^>]*class="tail"/);
  assert.equal(drawn(tail, "tuft"), 1);
  // A black creature's mouth is white, so that it shows.
  const black = paint({ kind: "features", cards: [{ color: "black" }] }).svg;
  assert.match(black, /stroke="#ffffff"[^>]*class="mouth"/);
});

test("groups stand in frames side by side, or on a new line when they do not fit", () => {
  const two = paint(zogs);
  assert.equal(drawn(two.svg, "group"), 2);
  assert.equal(drawn(two.svg, "card"), 4);
  assert.ok(two.svg.includes(">These are not Zogs</text>"));
  const wide = variant(zogs, (s) => {
    for (const g of s.groups as Obj[])
      (g.cards as Obj[]).push({ color: "green" }, { color: "pink" });
  });
  const stacked = paint(wide);
  assert.ok(stacked.height > two.height + 100);
  assert.ok(stacked.width < two.width + 100);
});

test("cards stand in rows of perRow, and a tree of questions stands under them", () => {
  const cards = Array.from({ length: 6 }, () => ({ color: "orange" }));
  const row = paint({ kind: "features", cards });
  const rows = paint({ kind: "features", cards, perRow: 3 });
  assert.ok(rows.height > row.height + 80);
  assert.ok(rows.width < row.width);
  const svg = paint(sorted).svg;
  assert.equal(drawn(svg, "question"), 2);
  assert.equal(drawn(svg, "box"), 3);
  assert.equal(drawn(svg, "way"), 4);
  assert.equal(svg.split(">yes</text>").length - 1, 2);
  for (const words of ["3 eyes?", "A hat?", "1", "2", "3"])
    assert.ok(svg.includes(`>${words}</text>`));
});

test("a creature keeps a condition, and goes down a tree to one box", () => {
  const look = lookOf({ color: "green", eyes: 3, hat: true });
  assert.ok(keeps(look, { feature: "eyes", is: 3 }));
  assert.ok(!keeps(look, { feature: "eyes", is: 3, not: true }));
  assert.ok(keeps(look, { feature: "legs", is: 2 }));
  assert.equal(boxOf(tree, look), "1");
  assert.equal(boxOf(tree, lookOf({ color: "blue", eyes: 3 })), "2");
  assert.equal(boxOf(tree, lookOf({ color: "red" })), "3");
});

test("conditions and questions are named in the words of the cards", () => {
  assert.deepEqual(
    [
      hasWords("body", "triangle"),
      hasWords("color", "gray"),
      hasWords("eyes", 1),
      hasWords("legs", 0),
      hasWords("horns", 2),
      hasWords("mouth", "open"),
      hasWords("pattern", "plain"),
      hasWords("hat", false),
      hasWords("tail", true),
    ],
    [
      "triangular body",
      "grey",
      "1 eye",
      "no legs",
      "2 horns",
      "an open mouth",
      "no pattern",
      "no hat",
      "a tail",
    ],
  );
  const not = (feature: string, is: unknown) =>
    conditionWords({ feature, is, not: true } as Parameters<typeof conditionWords>[0]);
  assert.deepEqual(
    [
      not("color", "red"),
      not("eyes", 2),
      not("legs", 0),
      not("horns", 0),
      not("pattern", "plain"),
      not("pattern", "spots"),
      not("mouth", "smile"),
      not("hat", true),
      not("tail", false),
      conditionWords({ feature: "eyes", is: 3 }),
    ],
    [
      "not red",
      "not 2 eyes",
      "legs",
      "horns",
      "a pattern",
      "no spots",
      "no smile",
      "no hat",
      "a tail",
      "3 eyes",
    ],
  );
  assert.equal(questionWords({ feature: "pattern", is: "spots", yes: tree, no: tree }), "Spots?");
});

test("the words say every card, rule, group and question, and never where a creature goes", () => {
  assert.equal(
    features.describe(ruled),
    "3 cards of creatures in a row. 2 rules above them, a tick for a feature to have and a cross for one not to have: a tick by 3 eyes; a cross by a hat. Every creature is round; each has a smile. From left to right: A: a green creature with 3 eyes, 2 horns, 4 legs, spots, a hat and a tail; B: a blue creature with 1 eye, no horns, no legs, stripes, no hat and no tail; C: a card with a question mark.",
  );
  assert.equal(
    features.describe(zogs),
    '4 cards of creatures in 2 groups, each in a frame with its title. Every creature has 2 eyes, a smile, no pattern, no hat and no tail. The group "These are Zogs", from the left: card 1: a red round creature with 2 horns and 2 legs; card 2: a blue square creature with 2 horns and 3 legs. The group "These are not Zogs", from the left: card 3: a red round creature with 1 horn and 2 legs; card 4: a yellow triangular creature with no horns and 2 legs.',
  );
  assert.equal(
    features.describe(sorted),
    '3 cards of creatures in a row. Every creature is round; each has a smile, no horns, 2 legs, no pattern and no tail. From left to right: A: a green creature with 3 eyes and a hat; B: a blue creature with 3 eyes and no hat; C: a red creature with 2 eyes and no hat. Under the cards, a tree of questions sorts the creatures into boxes: a creature starts at the question at the top and follows "yes" or "no" by its answer to each question, down to a box. "3 eyes?": yes leads to "A hat?", no to box 3. "A hat?": yes leads to box 1, no to box 2.',
  );
  assert.equal(
    features.describe({ kind: "features", cards: [{ color: "white", pattern: "stripes" }] }),
    "A card with a creature. From left to right: card 1: a white round creature with 2 eyes, a smile, no horns, 2 legs, stripes, no hat and no tail.",
  );
  assert.match(
    features.describe({
      kind: "features",
      perRow: 3,
      cards: Array.from({ length: 7 }, () => ({ color: "red" })),
    }),
    /^7 cards of creatures in 3 rows of 3, the last row shorter\. Every creature is red and round; each has .*Row 3 from the top, from the left: card 7: a creature\.$/,
  );
  assert.match(
    features.describe({ kind: "features", groups: [{ cards: [{ color: "red" }] }] }),
    /^A card with a creature in a group, in a frame\. Group 1, from the left: card 1: a red round creature with/,
  );
  // The words of a tree never say which box a creature reaches, nor which card keeps a rule.
  for (const scene of examples("features") as Obj[]) {
    const words = features.describe(scene);
    assert.doesNotMatch(words, /goes to|ends in|keeps|fits|odd|belongs/, words);
  }
});

test("every limit refuses with its path", () => {
  const card = (more: Obj = {}) => ({ color: "red", ...more });
  const cases: [Obj, string][] = [
    [{ ...ruled, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ kind: "features" }, "cards: a scene of features has either cards or groups of cards"],
    [
      { ...zogs, cards: [card()] },
      "cards: a scene of features has either cards or groups of cards",
    ],
    [{ kind: "features", cards: [] }, "cards: must hold at least 1"],
    [
      { kind: "features", cards: Array.from({ length: 13 }, () => card()), perRow: 5 },
      "cards: must hold at most 12",
    ],
    [
      { kind: "features", cards: Array.from({ length: 7 }, () => card()) },
      "perRow: 7 cards stand in rows; say how many in each, up to 6",
    ],
    [{ kind: "features", cards: [card()], perRow: 7 }, "perRow: must be from 1 to 6"],
    [{ ...zogs, perRow: 2 }, "perRow: only loose cards stand in rows"],
    [{ kind: "features", groups: [] }, "groups: must hold at least 1"],
    [
      { kind: "features", groups: Array.from({ length: 5 }, () => ({ cards: [card()] })) },
      "groups: must hold at most 4",
    ],
    [{ kind: "features", groups: ["Zogs"] }, "groups[0]: must be a group with cards"],
    [
      { kind: "features", groups: [{ cards: [card()], name: "Zogs" }] },
      "groups[0].name: not a member of a group",
    ],
    [
      { kind: "features", groups: [{ title: "These are all of the Zogs", cards: [card()] }] },
      "groups[0].title: at most 22 characters",
    ],
    [
      { kind: "features", groups: [{ cards: Array.from({ length: 6 }, () => card()) }] },
      "groups[0].cards: must hold at most 5",
    ],
    [
      {
        kind: "features",
        groups: Array.from({ length: 4 }, () => ({
          cards: Array.from({ length: 5 }, () => card()),
        })),
      },
      "groups: 20 cards in all, more than 16",
    ],
    [
      { kind: "features", cards: ["red"] },
      'cards[0]: must be a card, as {"color": "red", "eyes": 3}',
    ],
    [{ kind: "features", cards: [{ eyes: 2 }] }, "cards[0].color: a creature has a colour"],
    [
      { kind: "features", cards: [card({ colour: "red" })] },
      "cards[0].colour: not a member of a card",
    ],
    [
      { kind: "features", cards: [card({ label: "A" }), card({ label: "A" })] },
      'cards[1].label: "A" names another card too',
    ],
    [
      { kind: "features", cards: [card({ label: "Zoggles" })] },
      "cards[0].label: at most 6 characters",
    ],
    [
      { kind: "features", cards: [card({ color: "teal" })] },
      "cards[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [{ kind: "features", cards: [card({ eyes: 4 })] }, "cards[0].eyes: must be from 1 to 3"],
    [{ kind: "features", cards: [card({ horns: 4 })] }, "cards[0].horns: must be from 0 to 3"],
    [{ kind: "features", cards: [card({ legs: 7 })] }, "cards[0].legs: must be from 0 to 6"],
    [{ kind: "features", cards: [card({ hat: "yes" })] }, "cards[0].hat: must be true or false"],
    [
      { kind: "features", cards: [card({ body: "star" })] },
      "cards[0].body: must be one of round, oval, square, triangle",
    ],
    [
      { kind: "features", cards: [card({ mouth: "grin" })] },
      "cards[0].mouth: must be one of smile, sad, open",
    ],
    [
      { kind: "features", cards: [card({ color: "black", pattern: "spots" })] },
      "cards[0].pattern: a black creature shows no spots; take another colour",
    ],
    [
      { kind: "features", cards: [card({ hat: true, horns: 3 })] },
      "cards[0].horns: a hat leaves room for 2 horns at most",
    ],
    [{ kind: "features", cards: [{ ask: false }] }, "cards[0].ask: must be true"],
    [
      { kind: "features", cards: [{ ask: true, color: "red" }] },
      "cards[0].color: not a member of a card with a question mark",
    ],
    [
      { kind: "features", cards: [{ ask: true }, { ask: true }] },
      "cards: 2 cards show a question mark; one at most",
    ],
    [{ ...ruled, rules: [] }, "rules: must hold at least 1"],
    [
      { ...ruled, rules: Array.from({ length: 5 }, () => ({ feature: "eyes", is: 3 })) },
      "rules: must hold at most 4",
    ],
    [
      { ...ruled, rules: ["3 eyes"] },
      'rules[0]: must be a condition, as {"feature": "eyes", "is": 3}',
    ],
    [
      { ...ruled, rules: [{ feature: "nose", is: 1 }] },
      "rules[0].feature: must be one of body, color, eyes, mouth, horns, legs, pattern, hat, tail",
    ],
    [{ ...ruled, rules: [{ feature: "eyes", is: 5 }] }, "rules[0].is: must be from 1 to 3"],
    [
      { ...ruled, rules: [{ feature: "eyes", is: 2, not: "yes" }] },
      "rules[0].not: must be true or false",
    ],
    [
      { ...ruled, rules: [{ feature: "eyes", is: 2, also: 1 }] },
      "rules[0].also: not a member of a condition",
    ],
    [
      {
        ...ruled,
        rules: [
          { feature: "mouth", is: "open" },
          { feature: "pattern", is: "stripes", not: true },
          { feature: "body", is: "triangle" },
          { feature: "mouth", is: "sad", not: true },
        ],
      },
      "rules: the rules are 621 px across, more than 616; give fewer",
    ],
    [{ ...zogs, tree }, "tree: a tree sorts loose cards, not groups"],
    [{ ...ruled, tree }, "rules: a tree asks its own questions; leave out the rules"],
    [
      { ...sorted, cards: [card(), { ask: true }] },
      "tree: a tree sorts creatures, and a card shows a question mark",
    ],
    [{ ...sorted, tree: { box: "1" } }, "tree: a tree starts with a question"],
    [
      { ...sorted, tree: "3 eyes?" },
      'tree: must be a question, as {"feature": "eyes", "is": 3, "yes": …, "no": …}, or a box, as {"box": "A"}',
    ],
    [
      variant(sorted, (s) => ((s.tree as Obj).no = { box: "Box 3 here" })),
      "tree.no.box: at most 6 characters",
    ],
    [
      variant(sorted, (s) => ((s.tree as Obj).no = { box: "3", color: "red" })),
      "tree.no.color: not a member of a box",
    ],
    [
      variant(sorted, (s) => ((s.tree as Obj).maybe = { box: "4" })),
      "tree.maybe: not a member of a question of a tree",
    ],
    [
      variant(sorted, (s) => ((s.tree as Obj).feature = "nose")),
      "tree.feature: must be one of body, color, eyes, mouth, horns, legs, pattern, hat, tail",
    ],
    [variant(sorted, (s) => ((s.tree as Obj).is = 0)), "tree.is: must be from 1 to 3"],
    [
      variant(
        sorted,
        (s) =>
          ((s.tree as Obj).no = { feature: "eyes", is: 3, yes: { box: "4" }, no: { box: "5" } }),
      ),
      'tree.no: another question of the tree asks "3 eyes?" too; ask each once',
    ],
    [
      {
        ...sorted,
        tree: {
          feature: "eyes",
          is: 1,
          yes: { box: "1" },
          no: {
            feature: "eyes",
            is: 2,
            yes: { box: "2" },
            no: {
              feature: "eyes",
              is: 3,
              yes: { box: "3" },
              no: { feature: "hat", is: true, yes: { box: "4" }, no: { box: "5" } },
            },
          },
        },
      },
      "tree.no.no.no: a way down the tree asks 3 questions at most; put a box here",
    ],
    [
      {
        ...sorted,
        tree: (() => {
          const q = (feature: string, is: unknown, yes: unknown, no: unknown) => ({
            feature,
            is,
            yes,
            no,
          });
          const leaf = (box: string) => ({ box });
          return q(
            "eyes",
            1,
            q(
              "legs",
              2,
              q("hat", true, leaf("1"), leaf("2")),
              q("tail", true, leaf("3"), leaf("4")),
            ),
            q("legs", 4, q("horns", 1, leaf("5"), leaf("6")), leaf("7")),
          );
        })(),
      },
      "tree: 6 questions, more than 5",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
});

test("a scene's type is what its examples hold", () => {
  const scene: FeaturesScene = { kind: "features", cards: [{ color: "red" }] };
  assert.deepEqual(refuse(scene as unknown as Obj), []);
});

const featuresRu: Obj[] = [
  {
    kind: "features",
    perRow: 3,
    rules: [
      { feature: "eyes", is: 3 },
      { feature: "hat", is: true, not: true },
    ],
    cards: [
      { color: "red", eyes: 3, label: "Zog" },
      { color: "blue", body: "oval", hat: true, mouth: "sad", label: "B" },
      { color: "red", pattern: "spots", legs: 0, label: "C" },
      { color: "green", body: "triangle", tail: true, horns: 1, label: "D" },
      { ask: true, label: "E" },
    ],
  },
  {
    kind: "features",
    groups: [
      {
        title: "Pibs",
        cards: [
          { color: "red", pattern: "stripes" },
          { color: "red", mouth: "open" },
        ],
      },
      { cards: [{ color: "red", body: "square" }] },
    ],
  },
  {
    kind: "features",
    cards: [
      { color: "yellow", horns: 2 },
      { color: "pink", legs: 4 },
    ],
    tree: {
      feature: "horns",
      is: 2,
      yes: { box: "A" },
      no: { feature: "color", is: "pink", yes: { box: "B" }, no: { box: "C" } },
    },
  },
  { kind: "features", cards: [{ color: "gray" }] },
];

test("the words of features in Russian say every card, rule, group and question", () => {
  const said = [
    "5 карточек с существами в 2 рядах по 3, последний ряд короче. Над карточками 2 правила: галочка — признак, который должен быть, крестик — признак, которого быть не должно; галочка у слов «3 глаза»; крестик у слов «есть шляпа». Ряд 1 сверху, слева направо: Зог: красное круглое существо, у него 3 глаза, улыбка, нет рогов, 2 ноги, нет узора, нет шляпы и нет хвоста; B: синее овальное существо, у него 2 глаза, грустный рот, нет рогов, 2 ноги, нет узора, есть шляпа и нет хвоста; C: красное круглое существо, у него 2 глаза, улыбка, нет рогов, нет ног, пятна, нет шляпы и нет хвоста. Ряд 2 сверху, слева направо: D: зелёное треугольное существо, у него 2 глаза, улыбка, 1 рог, 2 ноги, нет узора, нет шляпы и есть хвост; E: карточка со знаком вопроса.",
    "3 карточки с существами в 2 группах, каждая в рамке со своим названием. Все существа красные; у каждого 2 глаза, нет рогов, 2 ноги, нет шляпы и нет хвоста. Группа «Пибы», слева направо: карточка 1: круглое существо, у него улыбка и полоски; карточка 2: круглое существо, у него открытый рот и нет узора. Группа 2, слева направо: карточка 3: квадратное существо, у него улыбка и нет узора.",
    "2 карточки с существами в ряд. Все существа круглые; у каждого 2 глаза, улыбка, нет узора, нет шляпы и нет хвоста. Слева направо: карточка 1: жёлтое существо, у него 2 рога и 2 ноги; карточка 2: розовое существо, у него нет рогов и 4 ноги. Под карточками дерево вопросов раскладывает существ по коробкам: существо начинает с верхнего вопроса и по своему ответу на каждый вопрос идёт по «да» или по «нет» вниз, до коробки. «2 рога?»: «да» ведёт к коробке A, «нет» — к «Розовый цвет?». «Розовый цвет?»: «да» ведёт к коробке B, «нет» — к коробке C.",
    "Карточка с существом. Слева направо: карточка 1: серое круглое существо, у него 2 глаза, улыбка, нет рогов, 2 ноги, нет узора, нет шляпы и нет хвоста.",
  ];
  featuresRu.forEach((scene, i) => {
    assert.deepEqual(refuse(scene), [], `scene ${i + 1}`);
    assert.equal(features.describe(scene, new Tongue("ru")), said[i], `scene ${i + 1}`);
  });
  assert.equal(
    features.describe(
      { kind: "features", groups: [{ title: "Pibs", cards: [{ color: "red" }] }] },
      new Tongue("ru"),
    ),
    "Карточка с существом в одной группе, в рамке со своим названием. Группа «Пибы», слева направо: карточка 1: красное круглое существо, у него 2 глаза, улыбка, нет рогов, 2 ноги, нет узора, нет шляпы и нет хвоста.",
  );
});

test("a picture of features draws its rules, questions, ways, titles and labels in Russian", () => {
  const ru = (scene: Obj) => drawnWords(render(scene, noto, { lang: "ru" }).svg);
  assert.deepEqual(ru(featuresRu[0]!), ["3 глаза", "есть шляпа", "Зог", "B", "C", "D", "?", "E"]);
  assert.deepEqual(ru(featuresRu[1]!), ["Пибы"]);
  assert.deepEqual(ru(featuresRu[2]!), [
    "да",
    "нет",
    "да",
    "нет",
    "A",
    "B",
    "C",
    "Розовый цвет?",
    "2 рога?",
  ]);
});

test("rules that fit in English but not in Russian are drawn in English and refused in Russian", () => {
  const rules = (["purple", "orange", "brown"] as const).map((is) => ({ feature: "color", is }));
  const scene = {
    kind: "features",
    cards: [{ color: "red" }],
    rules: [...rules, { feature: "body", is: "triangle" }],
  };
  assert.deepEqual(refuse(scene), []);
  assert.match(
    check(scene, { lang: "ru" })[0] ?? "",
    /^rules: the rules are \d+ px across in Russian, more than 616; give fewer$/,
  );
  assert.throws(() => render(scene, noto, { lang: "ru" }), SceneError);
  assert.deepEqual(check({ ...scene, rules }, { lang: "ru" }), []);
});

test("every example of features has its words in Russian, in the picture and in its text", () => {
  const texts = {
    "These are Zogs": "Это зоги",
    "These are not Zogs": "Это не зоги",
    "Which is a Zog?": "Кто из них зог?",
    "These are Blibs": "Это блибы",
    "These are not Blibs": "Это не блибы",
    "These are Wugs": "Это вуги",
    "These are not Wugs": "Это не вуги",
    "These are Quibs": "Это квибы",
    "These are not Quibs": "Это не квибы",
    "These are Nebs": "Это небы",
    "These are not Nebs": "Это не небы",
    "Which is a Neb?": "Кто из них неб?",
    "Not Bips": "Не бипы",
  };
  for (const [i, scene] of examples("features").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
    assert.ok(ru.width <= 640, `example ${i + 1}: ${ru.width} px wide`);
  }
});
