import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { holders } from "../src/kinds/groups.ts";
import { check, render } from "../src/render.ts";
import { uses } from "./uses.ts";

const emoji = noto;

test("every holder shows exactly the things the scene counts", () => {
  for (const holder of holders) {
    for (const k of [1, 2, 5, 9, 12, 17, 24]) {
      const scene = {
        kind: "groups",
        groups: [
          {
            holder,
            items: [
              { thing: "fruit.pear", count: k - Math.floor(k / 3) },
              { thing: "fruit.apple", count: Math.floor(k / 3) || 1 },
            ],
          },
        ],
      };
      if (Math.floor(k / 3) === 0) scene.groups[0]!.items.pop();
      const pears = scene.groups[0]!.items[0]!.count;
      const apples = scene.groups[0]!.items[1]?.count ?? 0;
      const svg = render(scene, emoji).svg;
      assert.equal(uses(svg, "1f350"), pears, `${holder} ${k}: pears`);
      assert.equal(uses(svg, "1f34e"), apples, `${holder} ${k}: apples`);
    }
  }
});

test("a group holds at most 24 things, and a count is a whole number from 1", () => {
  assert.deepEqual(
    check({
      kind: "groups",
      groups: [
        {
          items: [
            { thing: "fruit.pear", count: 20 },
            { thing: "fruit.apple", count: 5 },
          ],
        },
      ],
    }),
    ["groups[0].items: at most 24 things in a group"],
  );
  assert.deepEqual(
    check({ kind: "groups", groups: [{ items: [{ thing: "fruit.pear", count: 0 }] }] }),
    ["groups[0].items[0].count: must be from 1 to 24"],
  );
  assert.deepEqual(
    check({
      kind: "groups",
      groups: [{ holder: "cup", items: [{ thing: "fruit.pear", count: 1 }] }],
    }),
    ["groups[0].holder: must be one of none, tree, bush, plate, basket, box, pond, jar"],
  );
});

test("an object outside the list is refused", () => {
  assert.deepEqual(
    check({ kind: "groups", groups: [{ items: [{ thing: "fruit.durian", count: 2 }] }] }),
    ['groups[0].items[0].thing: "fruit.durian" is not an object of the list'],
  );
});

/** places reads where a picture puts an emoji, as [x, y] of each use, in order. */
function places(svg: string, code: string): [number, number][] {
  return [
    ...svg.matchAll(new RegExp(`<use href="#e${code}" x="([-\\d.]+)" y="([-\\d.]+)"`, "g")),
  ].map((m) => [Number(m[1]), Number(m[2])]);
}

test("things in rows stand in equal rows, with no holder or in a box", () => {
  for (const holder of ["none", "box"]) {
    for (const [rows, k] of [
      [3, 12],
      [1, 5],
      [2, 16],
      [6, 24],
    ] as const) {
      const scene = {
        kind: "groups",
        groups: [{ holder, rows, items: [{ thing: "fruit.apple", count: k }] }],
      };
      const svg = render(scene, emoji).svg;
      const at = places(svg, "1f34e");
      assert.equal(at.length, k, `${holder} ${rows} rows`);
      const ys = new Map<number, number>();
      for (const [, y] of at) ys.set(y, (ys.get(y) ?? 0) + 1);
      assert.equal(ys.size, rows, `${holder}: ${rows} rows`);
      for (const n of ys.values()) assert.equal(n, k / rows, `${holder}: ${k / rows} in a row`);
    }
  }
  const words = render(
    {
      kind: "groups",
      groups: [
        {
          holder: "box",
          rows: 2,
          items: [
            { thing: "fruit.apple", count: 3 },
            { thing: "fruit.pear", count: 5 },
          ],
        },
        { rows: 1, items: [{ thing: "fruit.apple", count: 4 }] },
        {
          rows: 2,
          items: [
            { thing: "fruit.apple", count: 2 },
            { thing: "fruit.pear", count: 2 },
          ],
        },
      ],
    },
    emoji,
  ).alt;
  assert.equal(
    words,
    "3 groups, from left to right: a box with 3 apples and 5 pears, in 2 rows of 4, in that order row by row from the top, each row from the left; a group with 4 apples, in a row of 4; a group with 2 apples and 2 pears, in 2 rows of 2, in that order row by row from the top, each row from the left.",
  );
  assert.equal(
    render(
      { kind: "groups", groups: [{ rows: 3, items: [{ thing: "fruit.apple", count: 12 }] }] },
      emoji,
    ).alt,
    "A group: 12 apples, in 3 rows of 4.",
  );
});

test("rows must be equal, at most 8 long, and only with no holder or in a box", () => {
  const one = (group: object) => ({ kind: "groups", groups: [group] });
  const apples = (count: number) => [{ thing: "fruit.apple", count }];
  assert.deepEqual(check(one({ rows: 5, items: apples(12) })), [
    "groups[0].rows: 12 things do not make 5 equal rows",
  ]);
  assert.deepEqual(check(one({ rows: 1, items: apples(9) })), [
    "groups[0].rows: at most 8 things in a row; use more rows",
  ]);
  assert.deepEqual(check(one({ rows: 0, items: apples(2) })), [
    "groups[0].rows: must be from 1 to 6",
  ]);
  assert.deepEqual(check(one({ rows: 2.5, items: apples(2) })), [
    "groups[0].rows: must be a whole number",
  ]);
  assert.deepEqual(check(one({ holder: "jar", rows: 2, items: apples(4) })), [
    "groups[0].rows: things stand in rows with no holder or in a box, not in a jar",
  ]);
  assert.deepEqual(check(one({ holder: "cup", rows: 2, items: apples(4) })), [
    "groups[0].holder: must be one of none, tree, bush, plate, basket, box, pond, jar",
  ]);
  assert.deepEqual(check(one({ rows: 2, items: [{ thing: "fruit.apple", count: 0 }] })), [
    "groups[0].items[0].count: must be from 1 to 24",
  ]);
});

test("a box whose things stand in rows holds them inside its walls, a cell for each", () => {
  for (const [rows, k] of [
    [2, 10],
    [3, 9],
    [6, 24],
    [1, 8],
  ] as const) {
    const svg = render(
      {
        kind: "groups",
        groups: [{ holder: "box", rows, items: [{ thing: "food.chocolate", count: k }] }],
      },
      emoji,
    ).svg;
    const inside =
      /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="#eef1f6"/.exec(
        svg,
      )!;
    const [x, y, w, h] = inside.slice(1).map(Number) as [number, number, number, number];
    const at = places(svg, "1f36b");
    assert.equal(at.length, k);
    const size = Number(/<use href="#e1f36b"[^>]* width="([\d.]+)"/.exec(svg)![1]);
    for (const [ux, uy] of at) {
      assert.ok(ux >= x && ux + size <= x + w, `${rows} rows: ${ux} across`);
      assert.ok(uy >= y && uy + size <= y + h, `${rows} rows: ${uy} down`);
    }
    assert.equal(new Set(at.map(([, uy]) => uy)).size, rows);
  }
});

test("five holders and more keep within 640 pixels, on lines when one is too narrow", () => {
  const plates = (k: number, holder = "plate") => ({
    kind: "groups",
    groups: Array.from({ length: k }, (_, i) => ({
      holder,
      label: `P${i + 1}`,
      items: [{ thing: "food.cookie", count: i + 1 }],
    })),
  });
  for (const holder of ["plate", "tree", "basket", "jar", "box", "pond", "bush", "none"])
    for (const k of [1, 2, 3, 4, 5, 6]) {
      const r = render(plates(k, holder), emoji);
      assert.ok(r.width <= 640, `${k} ${holder}s: ${r.width} wide`);
      assert.equal(uses(r.svg, "1f36a"), (k * (k + 1)) / 2, `${k} ${holder}s: biscuits`);
    }
  // Five plates go on two lines, three above two, drawn a little smaller.
  const five = render(plates(5), emoji);
  assert.match(five.svg, /scale\(0\.9\d+\)/);
  assert.equal(
    five.alt,
    "5 groups in 2 lines, one under another. Line 1 from the top, from left to right: plate P1 with 1 biscuit; plate P2 with 2 biscuits; plate P3 with 3 biscuits. Line 2 from the top, from left to right: plate P4 with 4 biscuits; plate P5 with 5 biscuits.",
  );
  // Holders that fit in a line stand in it at their own size, the words left to right.
  const two = render(plates(2), emoji);
  assert.equal(two.svg.includes("scale("), false);
  assert.equal(
    two.alt,
    "2 groups, from left to right: plate P1 with 1 biscuit; plate P2 with 2 biscuits.",
  );
  assert.equal(
    render(
      {
        kind: "groups",
        groups: [
          { holder: "basket", items: [{ thing: "fruit.apple", count: 2 }] },
          { items: [{ thing: "fruit.pear", count: 1 }] },
        ],
      },
      emoji,
    ).alt,
    "2 groups, from left to right: a basket with 2 apples; a group with 1 pear.",
  );
  // The widest holders still go two to a line, drawn smaller.
  const wide = render(
    {
      kind: "groups",
      groups: Array.from({ length: 3 }, () => ({
        holder: "plate",
        items: [{ thing: "food.cookie", count: 24 }],
      })),
    },
    emoji,
  );
  assert.ok(wide.width <= 640);
  assert.match(
    wide.alt,
    /^3 groups in 2 lines, one under another\. Line 1 from the top, from left to right: a plate with 24 biscuits; a plate with 24 biscuits\. Line 2 /,
  );
});
