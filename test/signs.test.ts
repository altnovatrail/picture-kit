import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  fits,
  holds,
  neighboursOf,
  placeOf,
  type SignsScene,
  signs,
  wordsOf,
  worlds,
} from "../src/kinds/signs.ts";
import { objects } from "../src/objects.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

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
      for (const it of s.items)
        assert.ok(words.includes(`"${wordsOf(s, it.says!)}"`), `example ${i + 1}`);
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
    assert.equal(grades[i]!.skills, undefined, `example ${i + 1}`);
    // A scene with facts has them as the only world its statements allow.
    if (scene.facts !== undefined) assert.equal(worlds(scene as unknown as SignsScene).length, 1);
  }
});
