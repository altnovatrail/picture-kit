import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  fits,
  holds,
  neighboursOf,
  placeOf,
  type SignsScene,
  signs,
  statementsOf,
  wordsOf,
  wordsRu,
  worlds,
} from "../src/kinds/signs.ts";
import { Tongue } from "../src/lang.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, render } from "../src/render.ts";
import { lettersWidth } from "../src/things.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  signs.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = signs.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const code = (id: string) => objects[id]!.code;
const item = (label: string, says?: unknown, more: Obj = {}): Obj => ({ label, says, ...more });
const gallery = examples("signs") as SignsScene[];

const boxes: Obj = {
  kind: "signs",
  rule: "all-false",
  prize: "thing.coin",
  items: [item("A", { prize: "here" }, { fill: "red" }), item("B", { prize: "in", at: "A" })],
};
const pair: Obj = {
  kind: "signs",
  look: "people",
  rule: "knights-liars",
  items: [
    item("A", { is: "liar", of: "B" }, { thing: "person.girl" }),
    item("B", { is: "liar", of: "A" }, { thing: "animal.cat" }),
  ],
};
const ring: Obj = {
  kind: "signs",
  look: "people",
  layout: "ring",
  rule: "knights-liars",
  all: { neighbours: "liars" },
  items: ["A", "B", "C", "D"].map((label) => ({ label })),
};

test("every item, sign, bubble and the rule are drawn once, and the prize only on the rule's card", () => {
  const a = drawn(boxes).svg;
  assert.equal(parts(a, "item"), 2);
  assert.equal(parts(a, "sign"), 2);
  assert.equal(parts(a, "rule"), 1);
  assert.equal(uses(a, code("thing.coin")), 1);
  for (const t of ["The coin is here.", "The coin is in box A.", "A", "B"])
    assert.equal(a.split(`>${t}</text>`).length - 1, 1, t);
  const b = drawn(pair).svg;
  assert.equal(parts(b, "item"), 2);
  assert.equal(parts(b, "sign"), 2);
  assert.equal(uses(b, code("person.girl")), 1);
  assert.equal(uses(b, code("animal.cat")), 1);
  const c = drawn(ring).svg;
  assert.equal(parts(c, "item"), 4);
  assert.equal(parts(c, "sign"), 1, "a ring has one card of what everyone says");
  assert.equal(uses(c, code("person.child")), 4);
  assert.equal(c.split(">Each one says:</text>").length - 1, 1);
  const grid = drawn(gallery[21] as unknown as Obj).svg;
  assert.equal(parts(grid, "item"), 9);
  assert.equal(parts(grid, "sign"), 9);
  for (const look of ["chests", "doors", "burrows"]) {
    const svg = drawn({ ...boxes, look }).svg;
    assert.equal(parts(svg, "item"), 2, look);
  }
  const everyone = drawn({ ...pair, all: { liars: 1 }, items: [item("A"), item("B")] }).svg;
  assert.equal(everyone.split(">us is a liar.</text>").length - 1, 2, everyone);
});

test("a statement is true or false by where the prize is and who tells the truth", () => {
  const row = gallery[11]!;
  assert.equal(placeOf(row, 0, "left"), undefined);
  assert.equal(placeOf(row, 1, "left"), 0);
  assert.equal(placeOf(row, 4, "right"), undefined);
  assert.equal(placeOf(row, 2, "me"), 2);
  assert.equal(placeOf(row, 2, "above"), undefined);
  const grid = gallery[21]!;
  assert.deepEqual(neighboursOf(grid, 4), [1, 3, 5, 7]);
  assert.deepEqual(neighboursOf(grid, 0), [1, 3]);
  assert.deepEqual(neighboursOf(grid, 8), [5, 7]);
  assert.equal(placeOf(grid, 4, "above"), 1);
  assert.equal(placeOf(grid, 4, "below"), 7);
  assert.equal(placeOf(grid, 2, "right"), undefined);
  assert.equal(placeOf(grid, 6, "below"), undefined);
  const circle = gallery[15]!;
  assert.deepEqual(neighboursOf(circle, 0), [7, 1]);
  assert.equal(placeOf(circle, 2, "opposite"), 6);
  assert.equal(placeOf(gallery[23]!, 2, "opposite"), undefined, "an odd ring has no one opposite");
  assert.equal(placeOf(circle, 2, "left"), undefined);
  // In the grid of nine, the trophy in I: the one true sign is C's, "The trophy is not here".
  const truth = grid.items.map((_, i) => i === 2);
  assert.ok(fits(grid, { prize: 8, truth }));
  assert.ok(!fits(grid, { prize: 7, truth }));
  assert.ok(holds(grid, 8, { prize: "above" }, { prize: 5, truth }));
  assert.ok(holds(grid, 5, { prize: "left" }, { prize: 3, truth }));
  assert.ok(!holds(grid, 5, { prize: "left" }, { prize: 0, truth }), "left keeps to the row");
  assert.ok(holds(grid, 0, { prize: "right" }, { prize: 2, truth }));
  assert.ok(holds(grid, 4, { prize: "next" }, { prize: 7, truth }));
  assert.ok(!holds(grid, 4, { prize: "next" }, { prize: 8, truth }), "a corner is no neighbour");
  const mixed = gallery[20]!;
  const none = mixed.items.map(() => false);
  assert.ok(!holds(mixed, 0, { neighbours: "mixed" }, { prize: undefined, truth: none }));
  assert.ok(
    holds(
      mixed,
      0,
      { neighbours: "a-knight" },
      { prize: undefined, truth: [false, true, ...none.slice(2)] },
    ),
  );
  assert.ok(holds(mixed, 0, { knights: 0 }, { prize: undefined, truth: none }));
  assert.equal(worlds(gallery[0]!).length, 1);
  assert.equal(worlds(pair as unknown as SignsScene).length, 2);
});

test("each limit refuses with its path", () => {
  const base = boxes;
  const kl = pair;
  const grid: Obj = {
    kind: "signs",
    layout: "grid",
    columns: 2,
    rule: "one-true",
    prize: "thing.coin",
    items: ["A", "B", "C", "D"].map((l) => item(l, { prize: "here" })),
  };
  const says = (s: unknown, scene: Obj = kl): Obj => ({
    ...scene,
    items: [
      item("A", s, scene.look === "people" ? { thing: "person.girl" } : {}),
      (scene.items as Obj[])[1]!,
    ],
  });
  const cases: [Obj, string][] = [
    [{ ...base, size: 1 }, "scene.size: not a member of this kind"],
    [{ ...base, look: "bags" }, "look: must be one of boxes, chests, doors, burrows, people"],
    [{ ...base, layout: "line" }, "layout: must be one of row, grid, ring"],
    [{ ...base, rule: "maybe" }, "rule: must be one of one-true, one-false, all-false"],
    [{ ...base, items: [item("A", { prize: "here" })] }, "items: must hold at least 2"],
    [
      { ...base, items: "ABCDEFG".split("").map((l) => item(l, { prize: "here" })) },
      "items: must hold at most 6",
    ],
    [{ ...base, items: [3, item("B", { prize: "here" })] }, "items[0]: must be an item"],
    [
      { ...base, items: [item("A", { prize: "here" }, { size: 2 }), item("B", { prize: "here" })] },
      "items[0].size: not a member of an item",
    ],
    [
      { ...base, items: [item("ABCD", { prize: "here" }), item("B", { prize: "here" })] },
      "items[0].label: at most 3 characters",
    ],
    [
      { ...base, items: [item("me", { prize: "here" }), item("B", { prize: "here" })] },
      "items[0].label: me is a word of place",
    ],
    [
      { ...base, items: [item("A", { prize: "here" }), item("A", { prize: "here" })] },
      "items[1].label: A labels another item too",
    ],
    [
      {
        ...base,
        items: [
          item("A", { prize: "here" }, { thing: "animal.cat" }),
          item("B", { prize: "here" }),
        ],
      },
      "items[0].thing: only people hold a thing",
    ],
    [
      {
        ...kl,
        items: [item("A", { is: "liar", of: "B" }, { thing: "x.y" }), (kl.items as Obj[])[1]!],
      },
      "items[0].thing",
    ],
    [
      {
        ...base,
        items: [item("A", { prize: "here" }, { fill: "teal" }), item("B", { prize: "here" })],
      },
      "items[0].fill: must be a colour",
    ],
    [{ ...grid, columns: undefined }, "columns: must be a whole number"],
    [{ ...grid, columns: 5 }, "columns: must be from 2 to 4"],
    [{ ...grid, columns: 3 }, "columns: 4 items do not make full rows of 3"],
    [{ ...grid, columns: 4 }, "columns: a grid has 2 or 3 rows"],
    [{ ...base, columns: 2 }, "columns: only a grid has columns"],
    [{ ...ring, look: "boxes" }, "layout: a ring is of people"],
    [{ ...ring, rule: "one-true" }, "rule: a ring is of knights and liars"],
    [{ ...ring, items: [{ label: "A" }, { label: "B" }] }, "items: a ring has at least 3"],
    [
      {
        ...ring,
        all: undefined,
        items: (ring.items as Obj[]).map((x) => ({ ...x, says: { neighbours: "liars" } })),
      },
      "all: everyone round a ring says the same",
    ],
    [
      { ...base, look: "doors", rule: "gold", prize: undefined },
      "rule: gold is in boxes or chests",
    ],
    [{ ...base, prize: "thing.cion" }, "prize:"],
    [{ ...base, look: "chests", rule: "gold" }, "prize: the rule gold has gold for its prize"],
    [{ ...base, rule: "knights-liars" }, "prize: knights and liars are people"],
    [{ ...base, all: { prize: "here" } }, "items[0].says: everyone says what all says"],
    [
      { ...base, items: [item("A"), item("B", { prize: "here" })] },
      "items[0].says: give what it says",
    ],
    [says(3, base), "items[0].says: must be a statement"],
    [says({ prize: "here", liars: 1 }, base), "items[0].says: must hold one of prize, is"],
    [says({ colour: "red" }, base), "items[0].says: must hold one of prize, is"],
    [says({ prize: "inside" }, base), "items[0].says.prize: must be one of here, not-here"],
    [says({ prize: "here", at: "B" }, base), "items[0].says.at: not a member"],
    [{ ...base, prize: undefined }, "items[0].says.prize: there is no prize"],
    [
      { ...base, look: "chests", rule: "gold", prize: undefined },
      "items[0].says.prize: under the rule gold, say what the chests hold",
    ],
    [says({ prize: "in", at: "Z" }, base), "items[0].says.at: must be the label of an item: A, B"],
    [{ ...ring, prize: "thing.coin", all: { prize: "next" } }, "all.prize: a ring has no next"],
    [says({ prize: "above" }, base), "items[0].says.prize: only a grid has above"],
    [says({ is: "fool", of: "B" }), "items[0].says.is: must be one of liar, knight"],
    [says({ is: "liar", of: "B", at: "C" }), "items[0].says.at: not a member"],
    [says({ is: "liar", of: 3 }), "items[0].says.of: must be a label or one of me, left"],
    [{ ...ring, all: { is: "liar", of: "left" } }, "all.of: a ring has no left"],
    [says({ is: "liar", of: "above" }), "items[0].says.of: only a grid has above"],
    [says({ is: "liar", of: "opposite" }), "items[0].says.of: only a ring of an even count"],
    [
      { ...ring, items: (ring.items as Obj[]).slice(0, 3), all: { is: "liar", of: "opposite" } },
      "all.of: only a ring of an even count",
    ],
    [says({ is: "liar", of: "left" }), "items[0].says.of: A has no one to the left"],
    [
      { ...kl, all: { is: "liar", of: "above" }, items: [item("A"), item("B")] },
      "all.of: only a grid",
    ],
    [
      { ...kl, all: { is: "liar", of: "A" }, items: [item("A"), item("B")] },
      "all.of: everyone says it",
    ],
    [says({ is: "liar", of: "Z" }), "items[0].says.of: must be the label of an item: A, B"],
    [says({ is: "liar", of: "A" }), 'items[0].says.of: is the speaker; use "me"'],
    [says({ neighbours: "some" }), "items[0].says.neighbours: must be one of liars, knights"],
    [says({ neighbours: "liars", of: "B" }), "items[0].says.of: not a member"],
    [says({ neighbours: "mixed" }), "items[0].says.neighbours: mixed needs two neighbours each"],
    [says({ liars: 3 }), "items[0].says.liars: must be from 0 to 2"],
    [says({ liars: 1, of: "B" }), "items[0].says.of: not a member of a statement of a count"],
    [
      {
        ...base,
        prize: "fruit.blueberries",
        items: "ABCDEF".split("").map((l) => item(l, { prize: "in", at: "B" })),
      },
      "items[0].says: its words do not fit a sign 102 px wide",
    ],
    [says({ is: "liar", of: "me" }), "items: no way of telling truth from lies fits"],
    [{ ...base, facts: 3 }, "facts: must hold prize, liars or both"],
    [{ ...base, facts: { prize: "B", who: 1 } }, "facts.who: not a member of the facts"],
    [{ ...kl, facts: { prize: "A" } }, "facts.prize: there is no prize"],
    [{ ...base, facts: { prize: "Z" } }, "facts.prize: must be the label of an item: A, B"],
    [{ ...base, facts: { liars: ["Z"] } }, "facts.liars[0]: must be the label of an item, once"],
    [
      { ...base, facts: { liars: ["A", "A"] } },
      "facts.liars[1]: must be the label of an item, once",
    ],
    [{ ...base, facts: { prize: "A" } }, "facts: the statements and the rule do not allow them"],
    [{ ...kl, facts: { liars: ["A"] } }, "facts: the statements and the rule also allow liars B"],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words say how far a left or a right reaches, for the words on the picture alone", () => {
  const row = (look: string, rule: string, ...says: unknown[]): Obj => ({
    kind: "signs",
    look,
    rule,
    ...(rule === "gold" || rule === "knights-liars" ? {} : { prize: "thing.key" }),
    items: says.map((s, i) => item("ABC"[i]!, s)),
  });
  const left = { prize: "left" };
  const right = { prize: "right" };
  const here = { prize: "here" };
  const signsLine =
    '"to the left" and "left of me" mean the next one in the same row, and "somewhere to the left" any one before it in the row.';
  const cases: [Obj, string][] = [
    // The prize to the left of C is with A as well as with B, so the words may not say "the next one".
    [
      row("people", "one-false", here, here, left),
      '"someone to the left of me" means any one on that side in the same row.',
    ],
    [
      row("people", "one-true", right, here, left),
      '"someone to the left of me" and "someone to the right of me" mean any one on that side in the same row.',
    ],
    [
      row("people", "knights-liars", { is: "liar", of: "right" }, { liars: 1 }, { liars: 1 }),
      '"the one right of me" means the next one on that side in the same row.',
    ],
    [
      row("people", "one-true", right, { is: "liar", of: "left" }, { is: "liar", of: "left" }),
      '"the one left of me" means the next one on that side in the same row, and "someone to the right of me" means any one on that side in the same row.',
    ],
    [
      row("doors", "one-true", right, { is: "liar", of: "left" }, { is: "liar", of: "left" }),
      '"the sign to the left" means the next one on that side in the same row, and "somewhere to the right" means any one on that side in the same row.',
    ],
    [
      row(
        "chests",
        "gold",
        { is: "knight", of: "right" },
        { is: "knight", of: "left" },
        { liars: 2 },
      ),
      '"the chest to the left" and "the chest to the right" mean the next one on that side in the same row.',
    ],
    // Signs that say only where the prize is: the words of released pictures.
    [row("boxes", "one-true", right, here, left), signsLine],
    [row("doors", "one-false", right, here, here), signsLine],
  ];
  for (const [scene, line] of cases) {
    assert.deepEqual(checked(scene), []);
    const words = signs.describe(scene);
    const head = "Left and right are as the picture shows them; ";
    assert.equal(words.slice(words.indexOf(head) + head.length), line);
  }
  const s = row("people", "one-false", here, here, left) as unknown as SignsScene;
  const truth = [false, false, true];
  assert.ok(
    holds(s, 2, { prize: "left" }, { prize: 0, truth }),
    "any one before, not the next alone",
  );
  assert.ok(holds(s, 2, { prize: "left" }, { prize: 1, truth }));
  assert.ok(!holds(s, 2, { is: "knight", of: "left" }, { prize: 0, truth: [true, false, true] }));
});

test("the words give every item, colour, rule and statement, and never who lies or where the prize is", () => {
  assert.equal(
    signs.describe(boxes),
    '2 boxes in a row, left to right: box A, red; box B. One box hides the coin. Every sign is false. The sign on box A says: "The coin is here." The sign on box B says: "The coin is in box A."',
  );
  assert.equal(
    signs.describe(pair),
    '2 speakers in a row, left to right: A, a girl; B, a cat. Each is a knight, who always tells the truth, or a liar, who always lies. A says: "B is a liar." B says: "A is a liar."',
  );
  assert.equal(
    signs.describe(ring),
    '4 people stand in a ring; clockwise from the top: A, a child; B, a child; C, a child; D, a child. Each is a knight, who always tells the truth, or a liar, who always lies. Each one says: "Both my neighbours are liars."',
  );
  assert.match(
    signs.describe(gallery[17] as unknown as Obj),
    /^4 people in 2 rows of 2\. Top row, left to right: Ida, a girl; Jon, a boy\. Bottom row, left to right: Kay, a girl; Lou, a boy\. One of them has the football\. Exactly one of them is lying\./,
  );
  assert.match(
    signs.describe(gallery[17] as unknown as Obj),
    /Left and right are as the picture shows them/,
  );
  assert.match(
    signs.describe(gallery[16] as unknown as Obj),
    /A box next to another shares a side with it\.$/,
  );
  assert.match(
    signs.describe(gallery[22] as unknown as Obj),
    /Neighbours are those who share a side\.$/,
  );
  for (const [i, s] of gallery.entries()) {
    const words = signs.describe(s as unknown as Obj);
    // Outside the quotes, a label is named only where it stands, never with what it is.
    const plain = words.replace(/"[^"]*"/g, '""');
    for (const it of s.items) {
      assert.ok(plain.includes(it.label), `example ${i + 1}: ${it.label}`);
      assert.doesNotMatch(
        plain,
        new RegExp(`\\b${it.label} (is|has|holds)\\b`),
        `example ${i + 1}`,
      );
    }
    if (s.all === undefined)
      s.items.forEach((_, j) => {
        const said = statementsOf(s, j).map((x) => wordsOf(s, x, j));
        assert.ok(words.includes(`"${said.join(" ")}"`), `example ${i + 1}`);
      });
  }
  // Each statement in each of its words, by the rule and the look.
  const say = (scene: Obj, s: unknown) => wordsOf(scene as unknown as SignsScene, s as never);
  const people = { ...pair, prize: "thing.key", rule: "one-true" };
  const chests = { kind: "signs", look: "chests", rule: "gold", items: [item("A"), item("B")] };
  const doors = { ...boxes, look: "doors" };
  const table: [Obj, unknown, string][] = [
    [people, { prize: "here" }, "I have the key."],
    [people, { prize: "not-here" }, "I do not have the key."],
    [people, { prize: "in", at: "B" }, "B has the key."],
    [people, { prize: "not-in", at: "B" }, "B does not have the key."],
    [people, { prize: "left" }, "Someone to the left of me has the key."],
    [people, { prize: "right" }, "Someone to the right of me has the key."],
    [people, { prize: "next" }, "A neighbour of mine has the key."],
    [people, { prize: "above" }, "The one above me has the key."],
    [people, { prize: "below" }, "The one below me has the key."],
    [people, { is: "knight", of: "B" }, "B tells the truth."],
    [people, { is: "liar", of: "me" }, "I am lying."],
    [people, { is: "knight", of: "me" }, "I am telling the truth."],
    [pair, { is: "knight", of: "me" }, "I am a knight."],
    [pair, { is: "liar", of: "opposite" }, "The one opposite me is a liar."],
    [pair, { is: "knight", of: "right" }, "The one right of me is a knight."],
    [pair, { neighbours: "knights" }, "All my neighbours are knights."],
    [pair, { neighbours: "mixed" }, "My neighbours are a knight and a liar."],
    [pair, { neighbours: "a-liar" }, "At least one of my neighbours is a liar."],
    [pair, { neighbours: "a-knight" }, "At least one of my neighbours is a knight."],
    [pair, { liars: 0 }, "None of us is a liar."],
    [pair, { knights: 0 }, "None of us is a knight."],
    [pair, { knights: 1 }, "Exactly 1 of us is a knight."],
    [pair, { knights: 2 }, "Exactly 2 of us are knights."],
    [chests, { is: "knight", of: "me" }, "This chest holds gold."],
    [chests, { is: "liar", of: "below" }, "The chest below is empty."],
    [chests, { is: "knight", of: "B" }, "Chest B holds gold."],
    [chests, { neighbours: "liars" }, "Every chest next to this one is empty."],
    [chests, { neighbours: "knights" }, "Every chest next to this one holds gold."],
    [chests, { neighbours: "a-liar" }, "At least one chest next to this one is empty."],
    [chests, { neighbours: "a-knight" }, "At least one chest next to this one holds gold."],
    [chests, { liars: 0 }, "No chest is empty."],
    [chests, { knights: 0 }, "No chest holds gold."],
    [chests, { liars: 2 }, "Exactly 2 chests are empty."],
    [chests, { knights: 1 }, "Exactly 1 chest holds gold."],
    [boxes, { is: "liar", of: "me" }, "This sign is false."],
    [boxes, { is: "knight", of: "left" }, "The sign to the left is true."],
    [boxes, { is: "knight", of: "A" }, "The sign on box A is true."],
    [boxes, { neighbours: "liars" }, "Every sign next to this one is false."],
    [boxes, { neighbours: "knights" }, "Every sign next to this one is true."],
    [boxes, { neighbours: "a-liar" }, "At least one sign next to this one is false."],
    [boxes, { neighbours: "a-knight" }, "At least one sign next to this one is true."],
    [boxes, { liars: 0 }, "None of these signs is false."],
    [boxes, { knights: 0 }, "None of these signs is true."],
    [boxes, { knights: 1 }, "Exactly 1 of these signs is true."],
    [boxes, { liars: 2 }, "Exactly 2 of these signs are false."],
    [doors, { prize: "in", at: "B" }, "The coin is behind door B."],
    [doors, { prize: "not-in", at: "B" }, "The coin is not behind door B."],
    [doors, { prize: "next" }, "The coin is behind a door next to this one."],
    [boxes, { prize: "below" }, "The coin is in the box below."],
    [boxes, { prize: "above" }, "The coin is in the box above."],
  ];
  for (const [scene, s, words] of table) assert.equal(say(scene, s), words);
  assert.equal(
    signs
      .describe({
        ...pair,
        rule: "one-false",
        items: [item("A", { liars: 1 }), item("B", { liars: 1 })],
      })
      .split(". ")[1],
    "Exactly one of them is lying",
  );
  assert.match(
    signs.describe({
      ...pair,
      rule: "all-false",
      items: [item("A", { liars: 1 }), item("B", { liars: 1 })],
    }),
    /Every one of them is lying\./,
  );
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = gallery as unknown as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/signs.json"), "utf8"),
  ) as { grade: number; why: string; skills?: string[] }[];
  assert.ok(scenes.length >= 24);
  assert.equal(grades.length, scenes.length);
  const least = { 2: 4, 3: 4, 4: 5, 5: 5, 6: 6 } as Record<number, number>;
  for (const [g, most] of Object.entries(least))
    assert.ok(grades.filter((x) => x.grade === Number(g)).length >= most, `grade ${g}`);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.equal(parts(a.svg, "item"), (scene.items as unknown[]).length, `example ${i + 1}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    // A scene with facts has them as the only world its statements allow.
    if (scene.facts !== undefined) assert.equal(worlds(scene as unknown as SignsScene).length, 1);
  }
});

test("the words of signs in Russian: every statement, said by people, boxes, chests, doors and burrows", () => {
  const ru = new Tongue("ru", { Zo: "Зоя" });
  const four = ["A", "B", "C", "D"].map((label) => ({ label }));
  const at = (more: Obj) => ({ kind: "signs", items: four, ...more }) as unknown as SignsScene;
  const grid = { layout: "grid", columns: 2 };
  const people = at({ look: "people", rule: "one-true", prize: "thing.coin" });
  const peopleGrid = at({ look: "people", ...grid, rule: "one-false" });
  const knights = at({ look: "people", rule: "knights-liars" });
  const roundRing = at({ look: "people", layout: "ring", rule: "knights-liars" });
  const look = (l: string, more: Obj = {}) =>
    at({ look: l, ...grid, rule: "one-true", prize: "toy.gift", ...more });
  const gold = (l: string) => at({ look: l, ...grid, rule: "gold" });
  const said: [SignsScene, unknown, string][] = [
    [people, { prize: "here" }, "Монета у меня."],
    [people, { prize: "not-here" }, "Монета не у меня."],
    [people, { prize: "left" }, "Монета у кого-то слева от меня."],
    [people, { prize: "right" }, "Монета у кого-то справа от меня."],
    [people, { prize: "next" }, "Монета у кого-то из моих соседей."],
    [peopleGrid, { prize: "above" }, "Приз у того, кто надо мной."],
    [peopleGrid, { prize: "below" }, "Приз у того, кто подо мной."],
    [people, { prize: "in", at: "Ben" }, "Монета у Бена."],
    [people, { prize: "not-in", at: "B" }, "Монета не у B."],
    [people, { prize: "in", at: "Zo" }, "Монета у того, кого зовут Зоя."],
    [look("boxes"), { prize: "here" }, "Подарок здесь."],
    [look("boxes"), { prize: "not-here" }, "Подарок не здесь."],
    [look("boxes"), { prize: "left" }, "Подарок где-то слева."],
    [look("boxes"), { prize: "right" }, "Подарок где-то справа."],
    [look("boxes"), { prize: "next" }, "Подарок в соседней коробке."],
    [look("boxes"), { prize: "above" }, "Подарок в коробке над этой."],
    [look("chests"), { prize: "below" }, "Подарок в сундуке под этим."],
    [look("chests"), { prize: "next" }, "Подарок в соседнем сундуке."],
    [look("doors"), { prize: "in", at: "B" }, "Подарок за дверью B."],
    [look("doors"), { prize: "not-in", at: "B" }, "Подарок не за дверью B."],
    [look("burrows", { prize: "animal.mouse" }), { prize: "next" }, "Мышка в соседней норе."],
    [people, { is: "knight", of: "me" }, "Я говорю правду."],
    [people, { is: "liar", of: "me" }, "Я лгу."],
    [people, { is: "liar", of: "left" }, "Мой сосед слева лжёт."],
    [peopleGrid, { is: "knight", of: "above" }, "Тот, кто надо мной, говорит правду."],
    [people, { is: "liar", of: "Ben" }, "Бен лжёт."],
    [knights, { is: "knight", of: "me" }, "Я — рыцарь."],
    [knights, { is: "liar", of: "right" }, "Мой сосед справа — лжец."],
    [roundRing, { is: "liar", of: "opposite" }, "Тот, кто напротив меня, — лжец."],
    [knights, { is: "knight", of: "Zo" }, "Зоя — рыцарь."],
    [gold("boxes"), { is: "knight", of: "me" }, "В этой коробке золото."],
    [gold("chests"), { is: "liar", of: "me" }, "Этот сундук пустой."],
    [gold("boxes"), { is: "knight", of: "left" }, "В коробке слева золото."],
    [gold("chests"), { is: "liar", of: "above" }, "Сундук над этим пустой."],
    [gold("boxes"), { is: "liar", of: "below" }, "Коробка под этой пустая."],
    [gold("boxes"), { is: "knight", of: "C" }, "В коробке C золото."],
    [look("doors"), { is: "knight", of: "me" }, "Эта надпись верна."],
    [look("doors"), { is: "liar", of: "right" }, "Надпись справа неверна."],
    [look("doors"), { is: "knight", of: "above" }, "Надпись над этой верна."],
    [look("doors"), { is: "liar", of: "below" }, "Надпись под этой неверна."],
    [look("burrows"), { is: "liar", of: "C" }, "Надпись у норы C неверна."],
    [roundRing, { neighbours: "liars" }, "Оба моих соседа — лжецы."],
    [knights, { neighbours: "knights" }, "Все мои соседи — рыцари."],
    [roundRing, { neighbours: "mixed" }, "Один мой сосед — рыцарь, а другой — лжец."],
    [roundRing, { neighbours: "a-liar" }, "Хотя бы один из моих соседей — лжец."],
    [roundRing, { neighbours: "a-knight" }, "Хотя бы один из моих соседей — рыцарь."],
    [gold("boxes"), { neighbours: "liars" }, "Все соседние коробки пустые."],
    [gold("chests"), { neighbours: "knights" }, "Во всех соседних сундуках золото."],
    [gold("chests"), { neighbours: "a-liar" }, "Хотя бы один соседний сундук пустой."],
    [gold("boxes"), { neighbours: "a-knight" }, "Хотя бы в одной соседней коробке золото."],
    [look("doors"), { neighbours: "liars" }, "Все соседние надписи неверны."],
    [look("doors"), { neighbours: "knights" }, "Все соседние надписи верны."],
    [look("doors"), { neighbours: "a-liar" }, "Хотя бы одна соседняя надпись неверна."],
    [look("doors"), { neighbours: "a-knight" }, "Хотя бы одна соседняя надпись верна."],
    [knights, { liars: 0 }, "Среди нас нет лжецов."],
    [knights, { knights: 0 }, "Среди нас нет рыцарей."],
    [knights, { liars: 3 }, "Среди нас ровно 3 лжеца."],
    [knights, { knights: 1 }, "Среди нас ровно 1 рыцарь."],
    [gold("boxes"), { liars: 0 }, "Пустых коробок нет."],
    [gold("chests"), { knights: 0 }, "Ни в одном сундуке нет золота."],
    [gold("boxes"), { liars: 1 }, "Ровно 1 коробка пустая."],
    [gold("chests"), { liars: 2 }, "Ровно 2 сундука пустые."],
    [gold("boxes"), { knights: 1 }, "Золото ровно в 1 коробке."],
    [gold("chests"), { knights: 5 }, "Золото ровно в 5 сундуках."],
    [look("doors"), { liars: 0 }, "Среди этих надписей нет неверных."],
    [look("doors"), { knights: 0 }, "Среди этих надписей нет верных."],
    [look("doors"), { knights: 1 }, "Ровно 1 из этих надписей верна."],
    [look("doors"), { liars: 2 }, "Ровно 2 из этих надписей неверны."],
  ];
  for (const [scene, says, words] of said)
    assert.equal(wordsRu(scene, says as never, ru), words, JSON.stringify(says));
});

test("a picture of signs in Russian: its alt, its banner, its signs and its labels", () => {
  const ru = { lang: "ru" as const };
  const coins = render(boxes, noto, ru);
  assert.equal(
    coins.alt,
    "2 коробки стоят в ряд, слева направо: коробка A, красная; коробка B. В одной из коробок спрятана монета. Все надписи неверны. На коробке A надпись: «Монета здесь». На коробке B надпись: «Монета в коробке A».",
  );
  assert.deepEqual(drawnWords(coins.svg), [
    "В одной из коробок спрятана",
    "монета. Все надписи неверны.",
    "Монета здесь.",
    "A",
    "Монета в коробке A.",
    "B",
  ]);
  // People in a grid, a girl on a coloured disc, a name by the table of names and in its genitive.
  const grid: Obj = {
    kind: "signs",
    look: "people",
    layout: "grid",
    columns: 2,
    rule: "one-false",
    prize: "toy.soccer-ball",
    items: [
      item("Ida", { prize: "below" }, { thing: "person.girl", fill: "pink" }),
      item("Jon", { prize: "not-here" }, { thing: "person.boy" }),
      item("Kim", { prize: "next" }, { thing: "animal.cat" }),
      item("Ben", { prize: "not-in", at: "Jon" }, { thing: "person.boy", fill: "blue" }),
    ],
  };
  assert.deepEqual(checked(grid), []);
  const balls = render(grid, noto, ru);
  assert.equal(
    balls.alt,
    "4 героя стоят в 2 ряда по 2. Верхний ряд, слева направо: Ида — девочка на розовом круге; Джон — мальчик. Нижний ряд, слева направо: Ким — кошка; Бен — мальчик на синем круге. У кого-то из них футбольный мяч. Ровно один из них лжёт. Ида говорит: «Футбольный мяч у того, кто подо мной». Джон говорит: «Футбольный мяч не у меня». Ким говорит: «Футбольный мяч у кого-то из моих соседей». Бен говорит: «Футбольный мяч не у Джона». Соседи — те, у кого общая сторона.",
  );
  assert.deepEqual(drawnWords(balls.svg).slice(-3), ["Футбольный мяч", "не у Джона.", "Бен"]);
  for (const name of ["Ида", "Джон", "Ким"]) assert.ok(drawnWords(balls.svg).includes(name));
  // A ring says its one statement on a card in the middle.
  const round = render(ring, noto, ru);
  assert.equal(
    round.alt,
    "4 человека стоят по кругу; по часовой стрелке, начиная сверху: A — ребёнок; B — ребёнок; C — ребёнок; D — ребёнок. Каждый из них — рыцарь, который всегда говорит правду, или лжец, который всегда лжёт. Каждый говорит: «Оба моих соседа — лжецы».",
  );
  assert.ok(drawnWords(round.svg).includes("Каждый говорит:"));
  // Animals in a row, with the words of left and right.
  const animals = render(
    {
      ...pair,
      rule: "one-true",
      prize: "food.pie",
      items: [
        item("A", { prize: "right" }, { thing: "animal.fox" }),
        item("B", { is: "liar", of: "left" }, { thing: "animal.cat" }),
      ],
    },
    noto,
    ru,
  ).alt;
  assert.match(animals, /^2 животных стоят в ряд, слева направо: A — лиса; B — кошка. /);
  assert.match(animals, /B говорит: «Мой сосед слева лжёт». Слева и справа — как на картинке. /);
  // Gold in chests in a grid, and the words of neighbours that share a side.
  const chests = render(
    {
      kind: "signs",
      look: "chests",
      layout: "grid",
      columns: 2,
      rule: "gold",
      items: [
        item("A", { neighbours: "knights" }),
        item("B", { is: "knight", of: "me" }),
        item("C", { liars: 1 }),
        item("D", { is: "knight", of: "above" }),
      ],
    },
    noto,
    ru,
  ).alt;
  assert.match(
    chests,
    /^4 сундука стоят в 2 ряда по 2. .* На сундуке с золотом надпись верна, на пустом — неверна. /,
  );
  assert.match(chests, / Соседние сундуки — те, у которых общая сторона.$/);
  // Doors and burrows hide their prize under each rule of signs.
  const hidden = (look: string, rule: string, prize: string) =>
    render(
      {
        kind: "signs",
        look,
        rule,
        prize,
        items: [item("A", { prize: "here" }), item("B", { prize: "here" })],
      },
      noto,
      ru,
    ).alt.split(". ")[1];
  assert.equal(hidden("doors", "one-true", "food.cookie"), "За одной из дверей спрятано печенье");
  assert.equal(hidden("burrows", "one-false", "animal.mouse"), "В одной из нор спрятана мышка");
  assert.equal(
    hidden("chests", "one-false", "thing.hourglass"),
    "В одном из сундуков спрятаны песочные часы",
  );
  // A label in words that is no name of the table needs its words in the language.
  const unnamed = {
    ...grid,
    items: [...(grid.items as Obj[]).slice(0, 3), item("Zz", { prize: "not-in", at: "Jon" })],
  };
  assert.deepEqual(checked(unnamed), []);
  assert.throws(() => render(unnamed, noto, ru), /"Zz": no words in ru/);
});

test("a sign whose Russian is too wide for its board is refused, as an English one would be", () => {
  const scene: Obj = {
    kind: "signs",
    look: "people",
    rule: "knights-liars",
    items: [item("Mo", { is: "liar", of: "Zo" }), item("Zo", { liars: 1 })],
  };
  assert.deepEqual(checked(scene), []);
  const texts = { Mo: "Мо", Zo: "Длиннющееимечкозаоблака" };
  assert.deepEqual(check(scene, { lang: "ru", texts }), [
    "items[0].says: its words do not fit a sign 180 px wide; use fewer in a row or a shorter label",
  ]);
  assert.match(
    render(scene, noto, { lang: "ru", texts: { Mo: "Мо", Zo: "Зоя" } }).alt,
    /«Зоя — лжец»/,
  );
});

test("every example of signs has its words in Russian, in the picture and in its text", () => {
  const texts = {
    Cat: "Кэт",
    Zed: "Зед",
    Xia: "Ся",
    Ari: "Ари",
    Al: "Ал",
    Dee: "Ди",
    Kay: "Кей",
    Bob: "Боб",
    Cid: "Сид",
    Dot: "Дот",
    Eve: "Ева",
    Lev: "Лев",
  };
  for (const [i, scene] of gallery.entries()) {
    const ru = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const ru = (i: number) => render(gallery[i], noto, { lang: "ru", texts }).alt;
  assert.match(ru(7), / Ян говорит: «Леденец у того, кого зовут Ся». /);
  assert.match(ru(9), / На сундуке A надпись: «Золото ровно в 2 сундуках». /);
  assert.match(ru(13), /«Драгоценный камень в сундуке под этим»/);
  assert.match(ru(16), / На коробке B надпись: «Во всех соседних коробках золото». /);
});

test("a wide name at a side of a ring keeps clear of the person's circle", () => {
  const ring = (label: string): Obj => {
    const scene = structuredClone(
      gallery.find((s) => s.layout === "ring" && s.items.length === 6)!,
    );
    scene.items[1]!.label = label;
    return scene as unknown as Obj;
  };
  const x = (label: string) =>
    Number(new RegExp(`<text x="([\\d.]+)"[^>]*>${label}</text>`).exec(drawn(ring(label)).svg)![1]);
  assert.ok(x("Mo") > x("Al"));
  assert.ok(x("Mei") > x("Mo"));
});

test("a ring of four with wide names widens until every name is whole in the picture", () => {
  const ring = structuredClone(
    gallery.find((s) => s.layout === "ring" && s.items.length === 6)!,
  ) as unknown as Obj & { items: Obj[] };
  const names = ["Ann", "Mom", "Bob", "Tom"];
  ring.items = ring.items.slice(0, 4).map((item, i) => ({ ...item, label: names[i] }));
  const { svg, width } = drawn(ring);
  for (const name of names) {
    const x = Number(new RegExp(`<text x="([\\d.]+)"[^>]*>${name}</text>`).exec(svg)![1]);
    const half = (lettersWidth(name) * 17) / 2;
    assert.ok(x - half >= 12 && x + half <= width - 12, `${name}: ${x} of ${width}`);
  }
});

test('a Russian "не" lets go of a run that is wider than its sign, and the sign is drawn', () => {
  const scene = {
    kind: "signs",
    look: "chests",
    layout: "row",
    rule: "one-false",
    prize: "thing.magnet",
    items: [
      { label: "1", says: { is: "liar", of: "3" } },
      { label: "2", says: { prize: "next" } },
      { label: "3", says: { prize: "not-here" } },
      { label: "4", says: { prize: "not-in", at: "1" } },
      { label: "5", says: { prize: "left" } },
    ],
  } as const;
  assert.deepEqual(check(scene, { lang: "ru" }), []);
  assert.match(render(scene, noto, { lang: "ru" }).svg, />в сундуке 1\.</);
});

test("a sign another sign speaks of says from which box it is above or below, in the words alone", () => {
  const four = (of: string): SignsScene => ({
    kind: "signs",
    look: "boxes",
    layout: "grid",
    columns: 2,
    rule: "one-true",
    prize: "thing.teapot",
    items: [
      { label: "1", says: { prize: "below" } },
      { label: "2", says: { or: [{ is: "liar", of }, { prize: "here" }] } },
      { label: "3", says: { and: [{ prize: "not-here" }, { prize: "not-in", at: "4" }] } },
      { label: "4", says: { prize: "in", at: "3" } },
    ],
  });
  const about = four("1") as unknown as Obj;
  assert.match(
    signs.describe(about),
    /The sign on box 1 says: "The teapot is in the box below this one\." The sign on box 2 says: "The sign on box 1 is false,/,
  );
  const drawnOn = drawnWords(drawn(about).svg).join(" ");
  assert.match(drawnOn, /below\./);
  assert.doesNotMatch(drawnOn, /this one/);
  assert.match(signs.describe(four("4") as unknown as Obj), /The teapot is in the box below\."/);
});
