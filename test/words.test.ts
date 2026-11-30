import assert from "node:assert/strict";
import { test } from "node:test";
import { figure } from "../src/kinds/figure.ts";
import { grid } from "../src/kinds/grid.ts";
import { groups } from "../src/kinds/groups.ts";
import { lanes } from "../src/kinds/lanes.ts";
import { colors } from "../src/style.ts";
import { wordOf } from "../src/things.ts";
import { article, capital, listOf } from "../src/words.ts";

test("the article follows the sound of the first word", () => {
  const cases: [string, string][] = [
    ["orange ball", "an orange ball"],
    ["red ball", "a red ball"],
    ["apple", "an apple"],
    ["Owl", "an Owl"],
    ["unicorn", "a unicorn"],
    ["useful box", "a useful box"],
    ["euro", "a euro"],
    ["one-way road", "a one-way road"],
    ["umbrella", "an umbrella"],
    ["hour hand", "an hour hand"],
    ["hat", "a hat"],
    ["8 by 3 rectangle", "an 8 by 3 rectangle"],
    ["80", "an 80"],
    ["11", "an 11"],
    ["18000", "an 18000"],
    ["110", "a 110"],
    ["3 by 4 square", "a 3 by 4 square"],
    ["F", "an F"],
    ["U", "a U"],
    ["B 2", "a B 2"],
    ["SUN", "a SUN"],
  ];
  for (const [words, want] of cases) assert.equal(article(words), want, words);
  assert.equal(capital("an orange line"), "An orange line");
  assert.equal(capital(""), "");
});

test("an orange mark, line or trace is said with an", () => {
  const card = {
    shape: "square",
    colors: ["orange"],
    marks: [
      { at: "top", dot: "orange" },
      { at: "bottom", arrow: "orange" },
      { at: "left", thing: "fruit.apple" },
    ],
  };
  const words = figure.describe({ kind: "figure", card });
  assert.match(
    words,
    /^An orange square card; on it an orange dot at the top, an orange arrow at the bottom pointing up, an apple/,
  );
  assert.doesNotMatch(words, /\ba orange\b/);
  assert.match(
    grid.describe({
      kind: "grid",
      cells: [["", ""]],
      path: {
        through: [
          [1, 1],
          [1, 2],
        ],
        color: "orange",
      },
    }),
    /An orange line with an arrow/,
  );
  assert.match(
    lanes.describe({
      kind: "lanes",
      tops: ["animal.cat", "animal.dog"],
      rungs: [{ between: [1, 2], at: 1 }],
      trace: { from: 1 },
    }),
    /An orange line traces the way down from the cat/,
  );
});

test("a list has commas, and and before the last; an item with an and of its own keeps a comma", () => {
  assert.equal(listOf([]), "");
  assert.equal(listOf(["apples"]), "apples");
  assert.equal(listOf(["apples", "pears"]), "apples and pears");
  assert.equal(listOf(["apples", "pears", "lemons"]), "apples, pears and lemons");
  assert.equal(listOf(["lanes 1 and 2", "lanes 3 and 4"]), "lanes 1 and 2, and lanes 3 and 4");
  assert.equal(
    listOf(["lanes 1 and 2", "lanes 3 and 4", "lanes 5 and 6"]),
    "lanes 1 and 2, lanes 3 and 4, and lanes 5 and 6",
  );
  assert.equal(
    groups.describe({
      kind: "groups",
      groups: [
        {
          holder: "box",
          items: [
            { thing: "toy.tennis-racket", count: 4 },
            { thing: "toy.basketball", count: 2 },
            { thing: "toy.volleyball", count: 3 },
          ],
        },
      ],
    }),
    "A box: 4 tennis rackets, 2 basketballs and 3 volleyballs.",
  );
});

test("the words are British: grey, and a football", () => {
  assert.equal(colors.gray.word, "grey");
  assert.equal(wordOf("toy.soccer-ball"), "football");
  assert.equal(wordOf("toy.soccer-ball", 2), "footballs");
});

test("an emoji of a pair is named by its plural noun alone, with no article and no pair of", () => {
  for (const id of [
    "thing.scissors",
    "thing.glasses",
    "thing.sock",
    "thing.gloves",
    "fruit.cherries",
  ]) {
    const one = wordOf(id);
    assert.equal(wordOf(id, 3), one, id);
    assert.doesNotMatch(one, /pair/, id);
    assert.equal(article(one), one, id);
    assert.equal(article(`${one} marked A`), `${one} marked A`, id);
  }
  assert.equal(wordOf("fruit.cherries"), "cherries");
  assert.equal(article("glass of milk"), "a glass of milk");
});
