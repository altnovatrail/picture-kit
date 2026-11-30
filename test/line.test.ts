import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import type { Kind } from "../src/kind.ts";
import { line } from "../src/kinds/line.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { uses } from "./uses.ts";

/** checked lists the problems a kind finds in a scene. */
function checked(kind: Kind, scene: Obj): string[] {
  const problems: string[] = [];
  kind.check(scene, problems);
  return problems;
}

/** drawn checks a scene, asserts it passes, and gives its markup and size. */
function drawn(kind: Kind, scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(kind, scene), []);
  const pen = new Pen();
  const size = kind.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** parts counts the elements of a class in a picture. */
function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

const scene = (style: string, more: Obj): Obj => ({ kind: "line", style, ...more });

test("every style draws exactly as many posts, things, cuts, ticks, steps and holes as the scene says", () => {
  for (const k of [2, 3, 7, 12, 16]) {
    const fence = drawn(line, scene("fence", { count: k })).svg;
    assert.equal(parts(fence, "post"), k, `fence ${k}: posts`);
    assert.equal(parts(fence, "rail"), 2 * (k - 1), `fence ${k}: rails`);
  }
  for (const k of [1, 2, 5, 12]) {
    assert.equal(parts(drawn(line, scene("log", { count: k })).svg, "cut"), k, `log ${k}: cuts`);
  }
  for (const k of [2, 11, 21]) {
    assert.equal(parts(drawn(line, scene("numbers", { count: k })).svg, "tick"), k, `ticks ${k}`);
  }
  for (const k of [2, 6, 10]) {
    assert.equal(parts(drawn(line, scene("stairs", { count: k })).svg, "step"), k, `steps ${k}`);
  }
  for (const k of [2, 9, 14]) {
    assert.equal(parts(drawn(line, scene("belt", { count: k })).svg, "hole"), k, `holes ${k}`);
  }
  for (const k of [2, 5, 12]) {
    const things = Array.from({ length: k }, (_, i) => (i % 2 ? "thing.flag" : "nature.tree"));
    const svg = drawn(line, scene("row", { things })).svg;
    assert.equal(uses(svg, "1f333"), Math.ceil(k / 2), `row ${k}: trees`);
    assert.equal(uses(svg, "1f6a9"), Math.floor(k / 2), `row ${k}: flags`);
  }
});

test("gaps, the total, jumps and marks are drawn, each once", () => {
  const fence = drawn(line, scene("fence", { count: 4, gaps: ["1 m", "", "1 m"], total: "?" })).svg;
  assert.equal(parts(fence, "measure"), 3);
  const numbers = drawn(
    line,
    scene("numbers", {
      count: 11,
      jumps: [
        { from: 0, to: 3, label: "+3" },
        { from: 5, to: 2, label: "-3" },
      ],
      marks: [{ at: 0, thing: "animal.frog" }],
    }),
  ).svg;
  assert.equal(parts(numbers, "jump"), 2);
  assert.equal(uses(numbers, "1f438"), 1);
  const stairs = drawn(
    line,
    scene("stairs", {
      count: 5,
      marks: [
        { at: 0, thing: "animal.cat" },
        { at: 5, thing: "animal.kangaroo" },
      ],
    }),
  ).svg;
  assert.equal(uses(stairs, "1f408"), 1);
  assert.equal(uses(stairs, "1f998"), 1);
});

test("a picture keeps to its width and gives the same bytes for the same scene", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/line.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 12);
  for (const [i, s] of scenes.entries()) {
    const a = drawn(line, s);
    assert.ok(a.width <= 660, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(line, structuredClone(s)).svg);
  }
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [scene("hedge", {}), "style: must be one of fence, row, log, numbers, stairs, belt"],
    [scene("fence", { count: 17 }), "count: must be from 2 to 16"],
    [scene("log", { count: 0 }), "count: must be from 1 to 12"],
    [scene("numbers", { count: 22 }), "count: must be from 2 to 21"],
    [scene("stairs", { count: 11 }), "count: must be from 2 to 10"],
    [scene("belt", { count: 1 }), "count: must be from 2 to 14"],
    [scene("fence", { count: 2.5 }), "count: must be a whole number"],
    [
      scene("fence", { count: 3, jumps: [] }),
      "jumps: not a member of a line of style fence; it takes count, labels, gaps, lengths, total, color",
    ],
    [scene("fence", { count: 3, height: 2 }), "scene.height: not a member of this kind"],
    [
      scene("fence", { count: 3, color: "teal" }),
      "color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      scene("fence", { count: 3, gaps: ["1 m"] }),
      'gaps: must hold exactly 2, one for each, "" for none',
    ],
    [
      scene("log", { count: 2, gaps: ["1", "2"] }),
      'gaps: must hold exactly 3, one for each, "" for none',
    ],
    [scene("fence", { count: 3, gaps: ["1 m", "1234567"] }), "gaps[1]: at most 6 characters"],
    [
      scene("fence", { count: 3, labels: ["A", "B"] }),
      'labels: must hold exactly 3, one for each, "" for none',
    ],
    [scene("numbers", { count: 3, labels: ["0", "1", "1000"] }), "labels[2]: at most 3 characters"],
    [scene("fence", { count: 3, total: "123456789" }), "total: at most 8 characters"],
    [scene("fence", { count: 3, lengths: [1] }), "lengths: must hold exactly 2, one for each gap"],
    [scene("fence", { count: 3, lengths: [1, 0] }), "lengths[1]: must be from 1 to 100"],
    [
      scene("row", { things: ["nature.tree", "nature.tree", "nature.tree"], lengths: [1, 30] }),
      "lengths: too uneven to draw; the shortest gap would be under 50 px beside the others, so make them closer or fewer",
    ],
    [scene("row", { things: ["nature.tree"] }), "things: must hold at least 2"],
    [
      scene("row", { things: Array.from({ length: 13 }, () => "nature.tree") }),
      "things: must hold at most 12",
    ],
    [
      scene("row", { things: ["nature.tree", "nature.baobab"] }),
      'things[1]: "nature.baobab" is not an object of the list',
    ],
    [
      scene("row", { things: ["nature.tree", "nature.tree"], jumps: [{ from: 1, to: 3 }] }),
      "jumps[0].to: must be from 1 to 2",
    ],
    [
      scene("row", { things: ["nature.tree", "nature.tree"], jumps: [{ from: 2, to: 2 }] }),
      "jumps[0].to: must differ from from",
    ],
    [
      scene("row", {
        things: ["nature.tree", "nature.tree"],
        jumps: [{ from: 1, to: 2, label: "+1000" }],
      }),
      "jumps[0].label: at most 4 characters",
    ],
    [
      scene("numbers", { count: 11, start: 0, by: 2, jumps: [{ from: 0, to: 3 }] }),
      "jumps[0].to: 3 is not on the line; its ticks are 0 to 20 by 2",
    ],
    [
      scene("numbers", { count: 11, start: 995 }),
      "count: the last tick would be 1005; numbers go up to 999",
    ],
    [scene("numbers", { count: 11, by: 0 }), "by: must be from 1 to 100"],
    [
      scene("numbers", {
        count: 11,
        marks: [
          { at: 2, thing: "animal.frog" },
          { at: 2, thing: "animal.frog" },
        ],
      }),
      "marks[1].at: another mark stands there",
    ],
    [
      scene("stairs", { count: 4, marks: [{ at: 5, thing: "animal.cat" }] }),
      "marks[0].at: must be from 0 to 4",
    ],
    [
      scene("stairs", { count: 4, labels: ["1", "2", "3", "four"] }),
      "labels[3]: at most 3 characters",
    ],
    [
      scene("stairs", {
        count: 4,
        marks: [1, 2, 3, 4, 5].map((at) => ({ at: at - 1, thing: "animal.cat" })),
      }),
      "marks: must hold at most 4",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(
      checked(line, s).includes(problem),
      `${problem}\n got: ${checked(line, s).join(" | ")}`,
    );
});

test("the words say every count, label and gap", () => {
  assert.equal(
    line.describe(
      scene("fence", { count: 6, gaps: ["1 m", "1 m", "1 m", "1 m", "1 m"], total: "?" }),
    ),
    "A brown fence of 6 posts in a row, every two neighbouring posts joined by rails. The gaps between neighbouring posts, from left to right: 1 m, 1 m, 1 m, 1 m, 1 m. The length from the first post to the last is asked: ?.",
  );
  assert.equal(
    line.describe(scene("log", { count: 3 })),
    "A brown log with 3 cut lines across it, which make 4 pieces.",
  );
  assert.match(
    line.describe(scene("numbers", { count: 11 })),
    /^A number line with 11 ticks for the numbers 0 to 10\.$/,
  );
  assert.match(
    line.describe(scene("stairs", { count: 8, marks: [{ at: 3, thing: "animal.kangaroo" }] })),
    /stairs of 8 steps .* A kangaroo stands on the 3rd step from the bottom\./,
  );
  assert.match(line.describe(scene("belt", { count: 5 })), /strip with 5 holes/);
  assert.match(
    line.describe(scene("row", { things: ["nature.tree", "thing.flag", "nature.tree"] })),
    /^3 things in a row, from left to right: a tree, a flag, a tree\.$/,
  );
});
