import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { net } from "../src/kinds/net.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function check(scene: Obj): string[] {
  const problems: string[] = [];
  net.check(scene, problems);
  return problems;
}

function draw(scene: Obj): string {
  assert.deepEqual(check(scene), []);
  const pen = new Pen();
  const { width } = net.draw(scene, pen);
  assert.ok(width <= 640, `width ${width}`);
  return pen.markup();
}

const blank = Array.from({ length: 6 }, () => ({}));
const one = (rows: string[], faces: Obj[] = blank, more: Obj = {}): Obj => ({
  kind: "net",
  nets: [{ rows, faces, ...more }],
});

/** The 11 nets of a cube. */
const elevenNets = [
  ["#...", "####", "#..."],
  ["#...", "####", ".#.."],
  ["#...", "####", "..#."],
  ["#...", "####", "...#"],
  [".#..", "####", ".#.."],
  [".#..", "####", "..#."],
  ["##..", ".###", ".#.."],
  ["##..", ".###", "..#."],
  ["##..", ".###", "...#"],
  ["##..", ".##.", "..##"],
  ["###..", "..###"],
];

test("each of the 11 nets passes, turned and mirrored too, and draws six squares", () => {
  const turn = (rows: string[]) =>
    [...rows[0]!].map((_, c) =>
      rows
        .map((r) => r[c])
        .reverse()
        .join(""),
    );
  const mirror = (rows: string[]) => rows.map((r) => [...r].reverse().join(""));
  for (const rows of elevenNets) {
    let r = rows;
    for (let k = 0; k < 4; k++) {
      for (const shape of [r, mirror(r)]) {
        const svg = draw(one(shape));
        assert.equal(svg.split("<rect").length - 1, 6, shape.join("/"));
      }
      r = turn(r);
    }
  }
});

test("shapes that do not fold into a cube are refused", () => {
  for (const rows of [
    ["##..", "##..", "##.."],
    ["#####", "#...."],
    ["######"],
    ["###", "###"],
    ["#....", "#####"],
    ["##..", ".##.", ".##."],
  ])
    assert.deepEqual(
      check(one(rows)),
      ["nets[0].rows: these 6 squares do not fold into a cube; use one of the 11 nets of a cube"],
      rows.join("/"),
    );
  assert.deepEqual(check(one(["###", "...", "###"])), [
    "nets[0].rows: the squares must hold together edge to edge",
  ]);
  assert.deepEqual(check(one(["#...", "###.", "#..."])), [
    'nets[0].rows: must hold exactly 6 squares "#", not 5',
  ]);
  assert.deepEqual(check(one(["#...", "#x##", "#..."])), [
    'nets[0].rows[1]: must be 1 to 6 of "#" (a square) and "." (none)',
  ]);
});

test("faces show exactly their pips, things and question marks", () => {
  const scene = one(
    [".#..", "####", ".#.."],
    [{ pips: 1 }, { pips: 2 }, { pips: 3 }, { pips: 5 }, { pips: 4 }, { pips: 6 }],
    { standard: true },
  );
  assert.equal(draw(scene).split("<circle").length - 1, 21);
  assert.match(net.describe(scene), /1\) white with 1 dot; 2\) white with 2 dots/);
  const stickers = one(
    ["#...", "####", "#..."],
    [
      { thing: "animal.cat" },
      { thing: "animal.cat" },
      { thing: "fruit.pear" },
      { color: "red" },
      { ask: true },
      { text: "7", color: "blue" },
    ],
  );
  const svg = draw(stickers);
  assert.equal(svg.split('href="#e1f408"').length - 1, 2);
  assert.equal(svg.split('href="#e1f350"').length - 1, 1);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  assert.match(
    net.describe(stickers),
    /row 1: column 1; row 2: columns 1, 2, 3, 4; row 3: column 1/,
  );
  assert.match(
    net.describe(stickers),
    /4\) red, blank; 5\) white with a question mark; 6\) blue with "7"/,
  );
});

test("invalid faces and every limit refuse with their paths", () => {
  const cross = [".#..", "####", ".#.."];
  const cases: [Obj, string][] = [
    [one(cross, blank.slice(0, 5)), "nets[0].faces: must hold at least 6"],
    [one(cross, [...blank, {}]), "nets[0].faces: must hold at most 6"],
    [one(cross, [{ pips: 7 }, ...blank.slice(1)]), "nets[0].faces[0].pips: must be from 1 to 6"],
    [
      one(cross, [{ pips: 2, text: "2" }, ...blank.slice(1)]),
      "nets[0].faces[0]: carries at most one of pips, text, thing, ask, not pips and text",
    ],
    [
      one(cross, [{ text: "1234" }, ...blank.slice(1)]),
      "nets[0].faces[0].text: at most 3 characters",
    ],
    [
      one(cross, [{ color: "teal" }, ...blank.slice(1)]),
      "nets[0].faces[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      one(cross, [{ thing: "fruit.durian" }, ...blank.slice(1)]),
      'nets[0].faces[0].thing: "fruit.durian" is not an object of the list',
    ],
    [
      one(cross, [{ pips: 1 }, { pips: 2 }, { pips: 3 }, { pips: 4 }, { pips: 5 }, { pips: 6 }], {
        standard: true,
      }),
      "nets[0].faces[3].pips: it folds opposite faces[1], and 2 + 4 is not 7",
    ],
    [
      one(cross, [{ pips: 1 }, { pips: 2 }, {}, { pips: 5 }, { pips: 4 }, { pips: 6 }], {
        standard: true,
      }),
      "nets[0].faces[2]: with standard, every face has pips or ask",
    ],
    [one(cross, blank, { label: "far too long" }), "nets[0].label: at most 10 characters"],
    [one(["#", "#", "#", "#", "#", "#", "#"]), "nets[0].rows: must hold at most 6"],
    [
      { kind: "net", nets: Array.from({ length: 5 }, () => ({ rows: cross, faces: blank })) },
      "nets: must hold at most 4",
    ],
    [
      {
        kind: "net",
        nets: Array.from({ length: 4 }, () => ({ rows: ["###..", "..###"], faces: blank })),
      },
      "nets: too wide to draw side by side with squares of at least 34 pixels; use fewer nets, or nets of fewer columns",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(check(scene).includes(problem), `${problem}\n got ${check(scene).join("\n")}`);
});

test("the examples pass the check and draw", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/net.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const scene of scenes) draw(scene);
});
