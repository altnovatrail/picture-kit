import assert from "node:assert/strict";
import { test } from "node:test";
import { countOf, growth, ruleNames, ruleOf, stagesOf } from "../src/kinds/growth.ts";
import { buildOf } from "../src/kinds/growth-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  growth.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = growth.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: dots, matches, tiles, white tiles, cards, guides, the "?". */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("growth") as Obj[];
  assert.ok(scenes.length >= 9);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("each stage is built by its rule, as many as the rule counts, and the tiles as long round", () => {
  for (const name of ruleNames) {
    const rule = ruleOf(name);
    for (let k = 1; k <= 10; k++) {
      const built = buildOf(name, k);
      const all = built.dots.length + built.sticks.length + built.tiles.length + built.cards.length;
      assert.equal(all, countOf(name, k), `${name} ${k}`);
      if (rule.parts) {
        const white = built.tiles.filter((t) => t.white).length;
        assert.equal(white, countOf(name, k, "white"), `${name} ${k} white`);
        assert.equal(all - white, countOf(name, k, "coloured"), `${name} ${k} coloured`);
      }
      if (rule.perimeter) {
        // Each side two tiles share is no part of the length round them.
        const at = new Set(built.tiles.map((t) => `${t.at[0]},${t.at[1]}`));
        const shared =
          built.tiles.filter((t) => at.has(`${t.at[0] + 1},${t.at[1]}`)).length +
          built.tiles.filter((t) => at.has(`${t.at[0]},${t.at[1] + 1}`)).length;
        assert.equal(4 * all - 2 * shared, rule.perimeter(k), `${name} ${k} perimeter`);
      }
      // No two dots, matches or cards lie on one another.
      const keys = [
        ...built.dots.map((p) => p.join()),
        ...built.sticks.map((s) => s.flat().join()),
        ...built.tiles.map((t) => t.at.join()),
        ...built.cards.map((c) => c.flat().join()),
      ];
      assert.equal(new Set(keys).size, keys.length, `${name} ${k} places`);
    }
  }
  assert.deepEqual(
    [1, 2, 3, 4].map((k) => countOf("card-houses", k)),
    [2, 7, 15, 26],
  );
  assert.deepEqual(
    [1, 2, 3, 4].map((k) => countOf("dot-pentagons", k)),
    [1, 5, 12, 22],
  );
  // Each pentagon of dots is drawn round with faint lines, which are not counted.
  assert.equal(buildOf("dot-pentagons", 3).lines.length, 10);
  assert.deepEqual(stagesOf({ kind: "growth", rule: "dot-squares" }), [1, 2, 3]);
});

test("every dot, match, tile, card and label is drawn once, and the stage asked of as a question mark", () => {
  const matches = paint({ kind: "growth", rule: "stick-squares", ask: 10 }).svg;
  assert.equal(drawn(matches, "match"), 4 + 7 + 10);
  assert.equal(drawn(matches, "ask"), 1);
  assert.equal(drawn(matches, "skip"), 3);
  for (const label of ["Stage 1", "Stage 2", "Stage 3", "Stage 10", "?"])
    assert.ok(matches.includes(`>${label}</text>`), label);
  const next = paint({ kind: "growth", rule: "dot-pentagons", stages: [2, 3], ask: 4 }).svg;
  assert.equal(drawn(next, "dot"), 5 + 12);
  assert.equal(drawn(next, "guide"), 5 + 10);
  assert.equal(drawn(next, "skip"), 0);
  assert.ok(next.includes('fill="#f28c38"'));
  const border = paint({ kind: "growth", rule: "tile-borders", color: "green" }).svg;
  assert.equal(drawn(border, "tile"), 8 + 12 + 16);
  assert.equal(drawn(border, "tile white"), 1 + 4 + 9);
  assert.equal(drawn(border, "ask"), 0);
  assert.ok(border.includes('fill="#3cae5c"'));
  const cards = paint({ kind: "growth", rule: "card-houses", stages: [1, 2, 3, 4] }).svg;
  assert.equal(drawn(cards, "card"), 2 + 7 + 15 + 26);
  // Stages left out between two drawn ones are marked by three dots too.
  assert.equal(
    drawn(paint({ kind: "growth", rule: "dot-squares", stages: [1, 3, 4, 6] }).svg, "skip"),
    6,
  );
});

test("the stages shrink to fit, all on one row", () => {
  const small = paint({ kind: "growth", rule: "tile-squares", stages: [1, 2] });
  const big = paint({ kind: "growth", rule: "tile-squares", stages: [1, 2, 7, 8], ask: 20 });
  assert.ok(small.width < big.width);
  assert.ok(big.width <= 640 && big.height <= 300, `${big.width} by ${big.height}`);
  for (const name of ruleNames) {
    const { width, height } = paint({ kind: "growth", rule: name, ask: 100 });
    assert.ok(width <= 640 && height <= 300, `${name}: ${width} by ${height}`);
  }
});

test("the words name what the figures are made of, each stage drawn and its count, and the stage asked of", () => {
  assert.equal(
    growth.describe({ kind: "growth", rule: "stick-squares", ask: 10 }),
    "Growing figures of matches, side by side, each stage built from the one before by the same rule. Stage 1: 4 matches, 1 square. Stage 2: 7 matches, a row of 2 squares. Stage 3: 10 matches, a row of 3 squares. Stages 4 to 9 are left out. Stage 10 is not drawn: a question mark in a dashed box stands for it.",
  );
  assert.equal(
    growth.describe({
      kind: "growth",
      rule: "tile-borders",
      color: "green",
      stages: [1, 3],
      ask: 5,
    }),
    "Growing figures of green tiles and white tiles, side by side, each stage built from the one before by the same rule. Stage 1: 9 tiles, a square of 3 rows of 3 tiles, 1 white tile in the middle and a border of 8 green tiles round it. Stage 3: 25 tiles, a square of 5 rows of 5 tiles, a square of 3 rows of 3 white tiles in the middle and a border of 16 green tiles round it. Stage 2 is left out. Stage 4 is left out. Stage 5 is not drawn: a question mark in a dashed box stands for it.",
  );
  assert.equal(
    growth.describe({ kind: "growth", rule: "dot-squares", stages: [1, 2], ask: 3 }),
    "Growing figures of orange dots, side by side, each stage built from the one before by the same rule. Stage 1: 1 dot. Stage 2: 4 dots, a square of 2 rows of 2 dots. Stage 3 is not drawn: a question mark in a dashed box stands for it.",
  );
  assert.match(
    growth.describe({ kind: "growth", rule: "card-houses", color: "blue" }),
    /^Growing figures of blue playing cards, .* Stage 1: 2 cards, a house of cards 1 storey tall, 2 cards leaning together\. /,
  );
  for (const name of ruleNames)
    assert.match(
      growth.describe({ kind: "growth", rule: name, stages: [1, 2, 3, 4] }),
      / Stage 4: \d+ (dots|matches|tiles|cards), [a-z0-9]/,
      name,
    );
});

test("every limit refuses with its path", () => {
  const g = { kind: "growth", rule: "stick-squares" };
  const cases: [Obj, string][] = [
    [{ ...g, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ kind: "growth", rule: "stick-lines" }, `rule: must be one of ${ruleNames.join(", ")}`],
    [{ ...g, stages: 3 }, "stages: must be a list"],
    [{ ...g, stages: [1] }, "stages: must hold at least 2"],
    [{ ...g, stages: [1, 2, 3, 4, 5] }, "stages: must hold at most 4"],
    [{ ...g, stages: [1, 2.5] }, "stages[1]: must be a whole number"],
    [{ ...g, stages: [0, 1] }, "stages[0]: must be from 1 to 8"],
    [{ ...g, stages: [1, 9] }, "stages[1]: must be from 1 to 8"],
    [{ ...g, stages: [2, 2] }, "stages[1]: must come after stages[0], 2"],
    [{ ...g, stages: [3, 1] }, "stages[1]: must come after stages[0], 3"],
    [{ ...g, ask: 1 }, "ask: must be from 2 to 1000"],
    [{ ...g, ask: 1001 }, "ask: must be from 2 to 1000"],
    [{ ...g, ask: "10" }, "ask: must be a whole number"],
    [{ ...g, ask: 3 }, "ask: must come after the last stage drawn, 3"],
    [{ ...g, stages: [1, 4], ask: 4 }, "ask: must come after the last stage drawn, 4"],
    [{ ...g, color: "red" }, "color: matches are drawn as wood, in no colour"],
    [
      { kind: "growth", rule: "tile-squares", color: "white" },
      "color: must be a colour other than white",
    ],
    [
      { kind: "growth", rule: "dot-squares", color: "teal" },
      "color: must be a colour other than white",
    ],
    [
      { kind: "growth", rule: "stick-grids", stages: [6, 7, 8] },
      "stages: drawn side by side, these stages would not fit; draw fewer or earlier ones",
    ],
    [
      { kind: "growth", rule: "tile-crosses", stages: [6, 7, 8] },
      "stages: drawn side by side, these stages would not fit; draw fewer or earlier ones",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.deepEqual(refuse(scene), [problem], `${problem}\n${refuse(scene).join("\n")}`);
});
