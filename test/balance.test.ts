import assert from "node:assert/strict";
import { test } from "node:test";
import { balance } from "../src/kinds/balance.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

/** drawn checks a scene of balances, draws it and gives its markup. */
function drawn(scene: Obj): string {
  const problems: string[] = [];
  balance.check(scene, problems);
  assert.deepEqual(problems, []);
  const pen = new Pen();
  balance.draw(scene, pen);
  return pen.markup();
}

type Pan = { left: number; right: number; shoulder: number; rim: number; things: Box[] };
type Box = { x: number; y: number; w: number };

/**
 * pans reads each balance of a picture, in order, as its two pans: where the strings run down,
 * where they stop spreading, where the rim is, and the boxes of the things placed between.
 */
function pans(svg: string): Pan[][] {
  return svg
    .split('<g transform="translate(')
    .slice(1)
    .map((part) => {
      const strings = [
        ...part.matchAll(
          /d="M([\d.]+) ([\d.]+)V([\d.]+)L[\d.]+ [\d.]+L([\d.]+) [\d.]+V[\d.]+M[^"]*"[^>]*class="strings"/g,
        ),
      ];
      const things = [
        ...part.matchAll(/<use href="#e[\da-f-]+" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g),
      ].map((m) => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]) }));
      return strings.map((m) => {
        const pan = {
          left: Number(m[1]),
          rim: Number(m[2]),
          shoulder: Number(m[3]),
          right: Number(m[4]),
        };
        return { ...pan, things: things.filter((t) => t.x >= pan.left && t.x < pan.right) };
      });
    });
}

const fruit = (thing: string, k: number) => Array.from({ length: k }, () => thing);

test("every row of things on a pan lies inside its strings, below where they spread", () => {
  for (const k of [1, 3, 4, 5, 6, 8]) {
    const svg = drawn({
      kind: "balance",
      scales: [
        { left: fruit("fruit.pineapple", 2), right: fruit("fruit.strawberry", k), tilt: "right" },
      ],
    });
    const [left, right] = pans(svg)[0]!;
    assert.equal(left!.things.length + right!.things.length, 2 + k, `${k} things`);
    for (const pan of [left!, right!])
      for (const t of pan.things) {
        assert.ok(t.x > pan.left && t.x + t.w < pan.right, `${k}: a thing crosses a string`);
        assert.ok(t.y > pan.shoulder, `${k}: a thing stands above where the strings spread`);
        assert.ok(t.y + t.w <= pan.rim + 1, `${k}: a thing sinks below the rim`);
      }
  }
});

test("a pan's things stand in rows as even as can be", () => {
  const rows = (k: number) => {
    const svg = drawn({
      kind: "balance",
      scales: [{ left: ["fruit.pear"], right: fruit("fruit.apple", k), tilt: "right" }],
    });
    const things = pans(svg)[0]![1]!.things;
    const ys = [...new Set(things.map((t) => t.y))];
    return ys.map((y) => things.filter((t) => t.y === y).length).sort();
  };
  assert.deepEqual(rows(4), [4]);
  assert.deepEqual(rows(5), [2, 3]);
  assert.deepEqual(rows(6), [3, 3]);
  assert.deepEqual(rows(8), [4, 4]);
});

test("the balances of one scene are drawn the same size", () => {
  const svg = drawn({
    kind: "balance",
    scales: [
      { left: ["thing.teapot"], right: fruit("food.cupcake", 2), tilt: "level", label: "1" },
      { left: ["thing.teapot"], right: fruit("thing.spoon", 6), tilt: "level", label: "2" },
    ],
  });
  const [one, two] = pans(svg);
  const widths = (b: Pan[]) => b.map((p) => p.right - p.left);
  const depths = (b: Pan[]) => b.map((p) => p.rim - p.shoulder);
  assert.deepEqual(widths(one!), widths(two!));
  assert.deepEqual(depths(one!), depths(two!));
});

test("a tipped beam hangs its lower pan plainly lower, the level one neither", () => {
  const rims = (tilt: string) => {
    const svg = drawn({
      kind: "balance",
      scales: [{ left: ["fruit.pear", "fruit.pear"], right: ["fruit.apple", "fruit.apple"], tilt }],
    });
    const [left, right] = pans(svg)[0]!;
    return right!.rim - left!.rim;
  };
  assert.equal(rims("level"), 0);
  assert.ok(rims("right") >= 50, `right lower by ${rims("right")}`);
  assert.ok(rims("left") <= -50, `left lower by ${-rims("left")}`);
});
