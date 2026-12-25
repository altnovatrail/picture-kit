import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { balance } from "../src/kinds/balance.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

/** drawn checks a scene of balances, draws it and gives its markup. */
function drawn(scene: Obj): string {
  const problems: string[] = [];
  balance.check(scene, problems);
  assert.deepEqual(problems, []);
  const pen = new Pen();
  balance.draw(scene, pen);
  return pen.markup();
}

type Pan = {
  left: number;
  right: number;
  hook: { x: number; y: number };
  rim: number;
  things: Box[];
  /** Where in its balance's markup the strings are drawn. */
  at: number;
};
type Box = { x: number; y: number; w: number; at: number };

/**
 * pans reads each balance of a picture, in order, as its two pans: where the strings meet the rim,
 * the hook they hang from, where the rim is, and the boxes of the things placed between; each with
 * where in the markup it is drawn.
 */
function pans(svg: string): Pan[][] {
  return svg
    .split('<g transform="translate(')
    .slice(1)
    .map((part) => {
      const strings = [
        ...part.matchAll(
          /d="M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)L([\d.]+) [\d.]+"[^>]*class="strings"/g,
        ),
      ];
      const things = [
        ...part.matchAll(/<use href="#e[\da-f-]+" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g),
      ].map((m) => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), at: m.index }));
      return strings.map((m) => {
        const pan = {
          left: Number(m[1]),
          rim: Number(m[2]),
          hook: { x: Number(m[3]), y: Number(m[4]) },
          right: Number(m[5]),
          at: m.index,
        };
        return { ...pan, things: things.filter((t) => t.x >= pan.left && t.x < pan.right) };
      });
    });
}

const fruit = (thing: string, k: number) => Array.from({ length: k }, () => thing);

/** stand reads each balance of a picture as where it stands: its pivot and the top of its foot. */
function stand(svg: string): { x: number; y: number; foot: number }[] {
  return svg
    .split('<g transform="translate(')
    .slice(1)
    .map((part) => {
      const [, x, y] = part.match(/^([\d.]+) ([\d.]+)\)/)!;
      const [, cx, cy] = part.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="7"/)!;
      const [, foot] = part.match(/<rect x="[\d.]+" y="([\d.]+)" width="104"/)!;
      return {
        x: Number(x) + Number(cx),
        y: Number(y) + Number(cy),
        foot: Number(y) + Number(foot),
      };
    });
}

test("a pan's things stand within its rim, in front of its strings", () => {
  for (const [j, k] of [1, 2].flatMap((j) => [1, 2, 3, 4, 5, 6, 7, 8].map((k) => [j, k]))) {
    const svg = drawn({
      kind: "balance",
      scales: [
        { left: fruit("fruit.pineapple", j!), right: fruit("fruit.strawberry", k!), tilt: "right" },
      ],
    });
    const [left, right] = pans(svg)[0]!;
    assert.equal(left!.things.length + right!.things.length, j! + k!, `${k} things`);
    for (const pan of [left!, right!])
      for (const t of pan.things) {
        assert.ok(t.at > pan.at, `${k}: a thing drawn under its strings`);
        assert.ok(t.x >= pan.left && t.x + t.w <= pan.right, `${k}: a thing past the rim`);
        assert.ok(t.y + t.w <= pan.rim + 1, `${k}: a thing sinks below the rim`);
        assert.ok(t.y > pan.hook.y, `${k}: a thing above the hook`);
      }
    // The hook of the fullest pan stands about a thing's height above its top row.
    const fullest = Math.min(
      ...[left!, right!].map((pan) => Math.min(...pan.things.map((t) => t.y)) - pan.hook.y),
    );
    assert.ok(fullest >= 40 && fullest <= 52, `${k}: the hook ${fullest} above the top row`);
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

test("the balances of one scene are drawn the same size, tipped or level", () => {
  const svg = drawn({
    kind: "balance",
    scales: [
      { left: ["thing.teapot"], right: fruit("food.cupcake", 2), tilt: "level", label: "1" },
      { left: ["thing.teapot"], right: fruit("thing.spoon", 6), tilt: "left", label: "2" },
      { left: fruit("food.cupcake", 3), right: ["thing.teapot"], tilt: "right" },
    ],
  });
  const all = pans(svg);
  // The markup rounds its numbers to two places, a difference to the third.
  const near = (v: number) => Math.round(v * 100) / 100;
  const widths = (b: Pan[]) => b.map((p) => near(p.right - p.left));
  const depths = (b: Pan[]) => b.map((p) => near(p.rim - p.hook.y));
  for (const other of all.slice(1)) {
    assert.deepEqual(widths(other), widths(all[0]!));
    assert.deepEqual(depths(other), depths(all[0]!));
  }
  const stands = stand(svg);
  assert.equal(stands.length, 3);
  for (const one of stands.slice(1)) {
    assert.equal(near(one.y), near(stands[0]!.y), "pivots at one height");
    assert.equal(near(one.foot), near(stands[0]!.foot), "feet at one depth");
  }
});

test("at full tilt no pan comes within 8 px of the stand's pole", () => {
  for (const tilt of ["left", "right", "level"])
    for (const k of [1, 4, 8]) {
      const svg = drawn({
        kind: "balance",
        scales: [{ left: fruit("fruit.pear", k), right: ["fruit.apple"], tilt }],
      });
      const [left, right] = pans(svg)[0]!;
      const { x } = stand(svg)[0]!;
      // The pole is 9 px wide either side of the pivot at its foot, the bowl 4 px past its strings.
      assert.ok(x - 9 - (left!.right + 4) >= 8 - 1e-9, `${tilt} ${k}: left pan near the pole`);
      assert.ok(right!.left - 4 - (x + 9) >= 8 - 1e-9, `${tilt} ${k}: right pan near the pole`);
    }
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

test("the words of balances in Russian count each pan's things as Russian counts them", () => {
  const scene = {
    kind: "balance",
    scales: [
      { left: ["fruit.pear", "fruit.pear", "fruit.apple"], right: ["fruit.apple"], tilt: "left" },
      { left: [{ ball: "red", label: "A" }], right: ["fruit.pear"], tilt: "level", label: "B" },
    ],
  };
  assert.equal(
    balance.describe(scene, new Tongue("ru")),
    "Двое весов. Весы 1: на левой чаше 2 груши и 1 яблоко, на правой чаше 1 яблоко; левая чаша ниже. Весы B: на левой чаше 1 красный шарик A, на правой чаше 1 груша; чаши на одном уровне.",
  );
  assert.match(
    render({ kind: "balance", scales: [scene.scales[0]] }, noto, { lang: "ru" }).alt,
    /^Весы: на левой чаше 2 груши и 1 яблоко, на правой чаше 1 яблоко; левая чаша ниже\.$/,
  );
});

test("every example of balances has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("balance").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  assert.match(render(examples("balance")[10], noto, { lang: "ru" }).svg, />5 кг<\/text>/);
});

test("by perLine, a name on a narrow sheet stands clear of a lower right pan", () => {
  const scale = (tilt: string, label: string) => ({
    left: ["fruit.apple"],
    right: ["fruit.pear"],
    tilt,
    label,
  });
  const scales = [scale("right", "1"), scale("level", "2"), scale("left", "3")];
  /** sides tells of each name which way it is written from its foot, and where it begins. */
  const sides = (scene: Obj, sheet: "wide" | "narrow") =>
    [
      ...render(scene, noto, { sheet }).svg.matchAll(
        /<text x="([\d.]+)"[^>]*text-anchor="(\w+)"[^>]*>[123]</g,
      ),
    ].map((m) => m[2]);
  const scene = { kind: "balance", scales };
  assert.deepEqual(sides({ ...scene, perLine: 2 }, "narrow"), ["end", "start", "start"]);
  assert.deepEqual(sides({ ...scene, perLine: 1 }, "narrow"), ["end", "start", "start"]);
  assert.deepEqual(sides({ ...scene, perLine: 2 }, "wide"), ["middle", "middle", "middle"]);
  // Released pictures have no perLine, and keep their bytes.
  assert.deepEqual(sides(scene, "narrow"), ["start", "start", "start"]);
});

test("balances stand on lines of one or two by perLine, each as large as in one row", () => {
  const scale = (label: string) => ({
    left: ["fruit.apple"],
    right: ["fruit.pear"],
    tilt: "level",
    label,
  });
  const three = { kind: "balance", scales: ["1", "2", "3"].map(scale) };
  const places = (scene: Obj) =>
    [...drawn(scene).matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)"/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]);
  const row = places(three);
  assert.deepEqual(
    row.map(([, y]) => y),
    [0, 0, 0],
  );
  const [wide] = [row[1]![0]!];
  const column = places({ ...three, perLine: 1 });
  assert.deepEqual(
    column.map(([x]) => x),
    [0, 0, 0],
  );
  const high = column[1]![1]!;
  assert.deepEqual(
    column.map(([, y]) => y),
    [0, high, 2 * high],
  );
  assert.deepEqual(places({ ...three, perLine: 2 }), [
    [0, 0],
    [wide, 0],
    [0, high],
  ]);
  // The words name the balances one after another, wherever they stand.
  assert.equal(balance.describe({ ...three, perLine: 1 }), balance.describe(three));
  const refused = (scene: Obj) => {
    const problems: string[] = [];
    balance.check(scene, problems);
    return problems;
  };
  assert.deepEqual(refused({ ...three, perLine: 3 }), ["perLine: must be from 1 to 2"]);
  assert.deepEqual(refused({ kind: "balance", scales: three.scales.slice(0, 2), perLine: 2 }), [
    "perLine: the scene has 2 balances, which stand on one line without it",
  ]);
  assert.deepEqual(refused({ kind: "balance", scales: three.scales.slice(0, 1), perLine: 1 }), [
    "perLine: the scene has 1 balance, which stand on one line without it",
  ]);
});
