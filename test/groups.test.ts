import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type GroupsScene, groupsLayout, holders } from "../src/kinds/groups.ts";
import { textWidth } from "../src/pen.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

const emoji = noto;

test("every holder shows exactly the things the scene counts", () => {
  for (const holder of holders.filter((h) => h !== "fence")) {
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
    ["groups[0].holder: must be one of none, tree, bush, plate, basket, box, pond, jar, fence"],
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
    "groups[0].holder: must be one of none, tree, bush, plate, basket, box, pond, jar, fence",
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

type Rect = { x0: number; y0: number; x1: number; y1: number };
type Shape = Rect | { cx: number; cy: number; rx: number; ry: number };

/** within tells whether a point lies in a shape. */
function within(x: number, y: number, s: Shape): boolean {
  if ("cx" in s) return ((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 <= 1 + 1e-9;
  return x >= s.x0 - 1e-9 && x <= s.x1 + 1e-9 && y >= s.y0 - 1e-9 && y <= s.y1 + 1e-9;
}

/** inside tells whether every point along a box's edges lies in the union of the shapes. */
function inside(box: Rect, holds: readonly Shape[]): boolean {
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = box.x0 + t * (box.x1 - box.x0);
    const y = box.y0 + t * (box.y1 - box.y0);
    for (const [px, py] of [
      [x, box.y0],
      [x, box.y1],
      [box.x0, y],
      [box.x1, y],
    ] as const)
      if (!holds.some((s) => within(px, py, s))) return false;
  }
  return true;
}

const gapOf = (a: Rect, b: Rect) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);

test("every thing a holder holds is drawn whole inside it, at every count and next to any fuller holder", () => {
  for (const holder of holders.filter((h) => h !== "none" && h !== "fence"))
    for (let k = 1; k <= 24; k++)
      for (const fuller of [k, 24]) {
        const scene = {
          kind: "groups" as const,
          groups: [
            { holder, items: [{ thing: "fruit.pear", count: k }] },
            { holder, items: [{ thing: "fruit.apple", count: fuller }] },
          ],
        };
        for (const [i, g] of groupsLayout(scene).entries()) {
          assert.ok(g.holds.length > 0, `${holder} ${k}`);
          for (const t of g.things)
            assert.ok(inside(t, g.holds), `${holder} ${k}/${fuller}: group ${i}`);
        }
      }
});

test("the things of a box in rows lie in its cells, and the gallery's holders hold theirs inside", () => {
  for (const [n, scene] of examples("groups").entries())
    for (const g of groupsLayout(scene as GroupsScene))
      for (const t of g.things)
        if (g.holds.length > 0) assert.ok(inside(t, g.holds), `scene ${n + 1}`);
});

test("all holders of a scene are drawn for the fullest, and loose things keep clear of them", () => {
  const scene: GroupsScene = {
    kind: "groups",
    groups: [
      { holder: "box", items: [{ thing: "fruit.pear", count: 2 }] },
      { holder: "box", items: [{ thing: "fruit.pear", count: 9 }] },
      { items: [{ thing: "fruit.apple", count: 3 }] },
      { holder: "basket", items: [{ thing: "fruit.pear", count: 1 }] },
    ],
  };
  const [a, b, loose, c] = groupsLayout(scene);
  const size = (r: Rect) => [Math.round(r.x1 - r.x0), Math.round(r.y1 - r.y0)];
  assert.deepEqual(size(a!.box), size(b!.box));
  assert.deepEqual(size(a!.holds[0] as Rect), size(c!.holds[0] as Rect));
  for (const t of loose!.things)
    for (const g of [a!, b!, c!])
      for (const h of g.holds) assert.ok(gapOf(t, h as Rect) >= 30, "loose things stand apart");
});

test("a fence hides what stands behind it: one size, a question mark, no things and no count", () => {
  const fence = { holder: "fence", items: [] };
  const alone = render({ kind: "groups", groups: [fence] }, emoji);
  assert.equal(alone.alt, "A fence with a question mark on it; it hides what stands behind it.");
  assert.match(alone.svg, />\?<\/text>/);
  assert.equal(uses(alone.svg, "1f415"), 0);
  const withDog = render(
    {
      kind: "groups",
      groups: [{ items: [{ thing: "animal.dog", count: 1 }] }, { ...fence, label: "A" }],
    },
    emoji,
  );
  assert.equal(uses(withDog.svg, "1f415"), 1);
  assert.equal(
    withDog.alt,
    "2 groups, from left to right: a group with 1 dog; fence A with a question mark on it, which hides what stands behind it.",
  );
  const beside = groupsLayout({
    kind: "groups",
    groups: [
      { holder: "fence", items: [] },
      { holder: "basket", items: [{ thing: "fruit.pear", count: 9 }] },
      { holder: "fence", items: [] },
    ],
  } as unknown as GroupsScene);
  const size = (r: Rect) => [Math.round(r.x1 - r.x0), Math.round(r.y1 - r.y0)];
  assert.deepEqual(size(beside[0]!.box), size(beside[2]!.box));
  assert.deepEqual(beside[0]!.things, []);
  assert.deepEqual(
    check({
      kind: "groups",
      groups: [
        { holder: "fence", items: [{ thing: "animal.hen", count: 3 }], rows: 1 },
        { holder: "fence" },
      ],
    }),
    [
      'groups[0].items: a fence hides what stands behind it and shows none of it; write "items": []',
      "groups[0].rows: a fence shows no rows",
      'groups[1].items: a fence hides what stands behind it and shows none of it; write "items": []',
    ],
  );
});

test("the words of groups in Russian keep a name or a word in the nominative, a letter after its holder", () => {
  const ru = (scene: unknown, texts: Record<string, string> = {}) =>
    describe(scene, { lang: "ru", texts });
  assert.equal(
    ru({
      kind: "groups",
      groups: [{ holder: "pond", items: [{ thing: "animal.duck", count: 6 }] }],
    }),
    "Пруд: 6 уток.",
  );
  assert.equal(
    ru({ kind: "groups", groups: [{ items: [{ thing: "fruit.apple", count: 5 }], rows: 1 }] }),
    "Группа: 5 яблок в один ряд по 5.",
  );
  assert.equal(
    ru({
      kind: "groups",
      groups: [
        {
          items: [
            { thing: "fruit.apple", count: 3 },
            { thing: "fruit.pear", count: 5 },
          ],
          rows: 1,
        },
      ],
    }),
    "Группа: 3 яблока и 5 груш в один ряд по 8, в таком порядке слева направо.",
  );
  assert.equal(
    ru(
      { kind: "groups", groups: [{ holder: "fence", items: [], label: "Farm" }] },
      { Farm: "Ферма" },
    ),
    "Ферма: забор со знаком вопроса, он прячет то, что стоит за ним.",
  );
  assert.equal(
    ru({ kind: "groups", groups: [{ holder: "fence", items: [] }] }),
    "Забор со знаком вопроса, он прячет то, что стоит за ним.",
  );
  assert.equal(
    ru(
      {
        kind: "groups",
        groups: [
          { items: [{ thing: "fruit.apple", count: 10 }], rows: 5 },
          { holder: "tree", items: [{ thing: "fruit.apple", count: 3 }], label: "Garden" },
          { holder: "fence", items: [], label: "Tom" },
        ],
      },
      { Garden: "Сад" },
    ),
    "3 группы слева направо: группа — 10 яблок в 5 рядов по 2; Сад — 3 яблока на дереве; Том — забор со знаком вопроса, который прячет то, что стоит за ним.",
  );
  assert.equal(
    ru({
      kind: "groups",
      groups: [
        { holder: "fence", items: [], label: "A" },
        { items: [{ thing: "fruit.apple", count: 2 }], label: "Tom" },
        {
          holder: "box",
          items: [
            { thing: "fruit.apple", count: 4 },
            { thing: "fruit.pear", count: 4 },
          ],
          rows: 2,
          label: "B",
        },
        { holder: "basket", items: [{ thing: "fruit.pear", count: 9 }] },
      ],
    }),
    "4 группы в 2 строки, одна под другой. Первая строка сверху, слева направо: забор A со знаком вопроса, который прячет то, что стоит за ним; Том — 2 яблока. Вторая строка сверху, слева направо: коробка B — 4 яблока и 4 груши в 2 ряда по 4, в таком порядке по рядам сверху вниз, каждый ряд слева направо; корзинка — 9 груш.",
  );
});

test("every example of groups has its words in Russian, in the picture and in its text", () => {
  const texts = {
    Mon: "Пн",
    Tue: "Вт",
    Wed: "Ср",
    Thu: "Чт",
    Fri: "Пт",
    red: "красные",
    blue: "синие",
    Right: "Верно",
    Back: "Назад",
  };
  for (const [i, scene] of examples("groups").entries()) {
    const ru = render(scene, emoji, { lang: "ru", texts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const named = render(
    {
      kind: "groups",
      groups: [
        { holder: "basket", items: [{ thing: "fruit.pear", count: 2 }], label: "Ben" },
        { holder: "basket", items: [{ thing: "fruit.pear", count: 3 }], label: "Ann" },
      ],
    },
    emoji,
    { lang: "ru" },
  );
  assert.equal(
    named.alt,
    "2 группы слева направо: Бен — 2 груши в корзинке; Энн — 3 груши в корзинке.",
  );
  assert.deepEqual(drawnWords(named.svg), ["Бен", "Энн"]);
});

test("a thing in packs is drawn as full packs of ten and the loose ones, and said so", () => {
  const packed = {
    kind: "groups",
    groups: [{ label: "A", items: [{ thing: "thing.crayon", count: 47, packs: true }] }],
  };
  assert.deepEqual(check(packed), []);
  const svg = render(packed, emoji).svg;
  assert.equal(svg.split('class="pack"').length - 1, 4);
  assert.equal(uses(svg, "1f58d"), 47);
  assert.equal(describe(packed), "Group A: 4 packs of ten crayons and 7 loose crayons.");
  const ru = describe(packed, { lang: "ru" });
  assert.match(ru, /4 упаковки по 10 /);
  assert.match(ru, / и 7 .* отдельно/);
  const tens = {
    kind: "groups",
    groups: [
      {
        items: [
          { thing: "thing.crayon", count: 30, packs: true },
          { thing: "fruit.apple", count: 2 },
        ],
      },
    ],
  };
  assert.equal(describe(tens), "A group: 3 packs of ten crayons and 2 apples.");
  assert.match(describe(tens, { lang: "ru" }), /^Группа: 3 упаковки по 10 \S+ и 2 /);
  const one = {
    kind: "groups",
    groups: [{ items: [{ thing: "thing.crayon", count: 10, packs: true }] }],
  };
  assert.equal(describe(one), "A group: 1 pack of ten crayons.");
  assert.equal(groupsLayout(tens as GroupsScene)[0]!.things.length, 32);
});

test("packs are refused in a holder, in rows, past 99 or with more than 24 loose", () => {
  const with_ = (group: object) => check({ kind: "groups", groups: [group] });
  const item = (count: number, packs: unknown = true) => ({ thing: "thing.crayon", count, packs });
  assert.deepEqual(with_({ holder: "box", items: [item(20)] }), [
    "groups[0].holder: things in packs stand with no holder",
  ]);
  assert.deepEqual(with_({ rows: 4, items: [item(20)] }), [
    "groups[0].rows: things in packs stand in no rows",
  ]);
  assert.deepEqual(with_({ items: [item(9)] }), [
    "groups[0].items[0].count: must be from 10 to 99",
  ]);
  assert.deepEqual(with_({ items: [item(20, "yes")] }), [
    "groups[0].items[0].packs: must be true, or left out",
  ]);
  assert.deepEqual(with_({ items: [item(60), item(50)] }), [
    "groups[0].items: at most 99 things in a group with packs",
  ]);
  assert.deepEqual(with_({ items: [item(19), { thing: "fruit.apple", count: 20 }] }), [
    "groups[0].items: at most 24 loose things in a group",
  ]);
});

const empty = (count: number, holder = "box", more: object[] = []) =>
  Array.from({ length: count }, (_, i) => ({ holder, items: [], ...more[i] }));
const seventeen = { items: [{ thing: { ball: "blue" }, count: 17 }] };
const sceneOf = (...groups: unknown[]) => ({ kind: "groups", groups });

test("empty holders stand up to four on a line on both sheets, all of one size, the things on a line of their own", () => {
  const lines = {
    2: [2],
    4: [4],
    5: [3, 2],
    8: [4, 4],
    9: [3, 3, 3],
    11: [4, 4, 3],
    12: [4, 4, 4],
  };
  for (const holder of ["box", "jar", "basket", "tree", "plate"])
    for (const [count, rows] of Object.entries(lines)) {
      const boxes = empty(Number(count), holder);
      assert.deepEqual(check(sceneOf(...boxes)), []);
      const laid = groupsLayout(sceneOf(...boxes) as GroupsScene);
      const at = new Map<number, number>();
      for (const g of laid) at.set(g.box.y1, (at.get(g.box.y1) ?? 0) + 1);
      assert.deepEqual([...at.values()], rows, `${holder} ${count}`);
      assert.equal(new Set(laid.map((g) => Math.round(g.box.x1 - g.box.x0))).size, 1);
      assert.ok(render(sceneOf(...boxes), emoji).width <= 640);
      assert.ok(render(sceneOf(...boxes), emoji, { sheet: "narrow" }).width <= 424.01);
    }
  const [things, first] = groupsLayout(sceneOf(seventeen, ...empty(5)) as GroupsScene);
  assert.equal(things!.things.length, 17);
  assert.ok(Math.max(...things!.things.map((t) => t.y1)) < first!.box.y0);
  // A full box beside them is drawn as large as they are.
  const full = { holder: "box", items: [{ thing: "fruit.apple", count: 7 }] };
  const sizes = groupsLayout(sceneOf(...empty(4), full) as GroupsScene).map((g) =>
    Math.round(g.box.x1 - g.box.x0),
  );
  assert.equal(new Set(sizes).size, 1);
});

test("the labels of empty holders keep apart and inside the picture in the words of either language", () => {
  const texts: Record<string, string> = {
    Sunday: "Воскресенье",
    Monday: "Понедельник",
    Tuesday: "Вторник",
    WWWWWWWW: "Самая длинная подпись",
  };
  const label = /<text x="([\d.]+)" y="([\d.]+)" font-size="18"[^>]*>([^<]+)</g;
  const days = Object.keys(texts).map((l) => ({ label: l }));
  const named = (count: number) =>
    empty(
      count,
      "box",
      Array.from({ length: count }, (_, i) => days[i % days.length]!),
    );
  const full = { holder: "box", items: [{ thing: "fruit.apple", count: 24 }] };
  for (const groups of [
    named(2),
    named(4),
    named(12),
    [...named(4), full],
    [seventeen, ...named(5)],
  ])
    for (const sheet of ["wide", "narrow"] as const)
      for (const lang of ["en", "ru"] as const) {
        const say = { lang, sheet, texts };
        assert.deepEqual(check(sceneOf(...groups), say), []);
        const { svg, width } = render(sceneOf(...groups), emoji, say);
        assert.ok(width <= (sheet === "narrow" ? 424.01 : 640.01), `${width}`);
        const drawn = [...svg.matchAll(label)].map(([, x, y, words]) => {
          const half = textWidth(words!, 18) / 2;
          return { y, from: Number(x) - half, to: Number(x) + half };
        });
        assert.equal(drawn.length, groups.filter((g) => "label" in g).length);
        for (const [i, a] of drawn.entries()) {
          assert.ok(a.from >= 0 && a.to <= width, `${lang} ${sheet}: ${a.from} to ${a.to}`);
          const next = drawn[i + 1];
          if (next?.y === a.y) assert.ok(next!.from - a.to >= 5, `${lang} ${sheet}: label ${i}`);
        }
      }
  const long = {
    lang: "ru",
    sheet: "narrow",
    texts: { ...texts, Sunday: "Ж".repeat(40) },
  } as const;
  assert.deepEqual(check(sceneOf(...named(2)), long), [
    "groups[0].label: is too long for its line in ru",
  ]);
});

test("the words count the empty holders, in English and in Russian", () => {
  const say = (scene: unknown) => [describe(scene), describe(scene, { lang: "ru" })];
  assert.deepEqual(say(sceneOf(seventeen, ...empty(5))), [
    "A group with 17 blue balls; under it, 5 empty boxes.",
    "Группа — 17 синих шариков; ниже 5 пустых коробок.",
  ]);
  assert.deepEqual(say(sceneOf(...empty(3, "jar"), seventeen)), [
    "3 empty jars; under them, a group with 17 blue balls.",
    "3 пустые банки; ниже группа — 17 синих шариков.",
  ]);
  assert.deepEqual(say(sceneOf(...empty(4, "tree"))), ["4 empty trees.", "4 пустых дерева."]);
  assert.deepEqual(say(sceneOf(...empty(12, "plate"))), ["12 empty plates.", "12 пустых тарелок."]);
  assert.deepEqual(say(sceneOf(...empty(2, "basket", [{ label: "A" }, { label: "B" }]))), [
    "2 empty baskets, A and B.",
    "2 пустые корзинки, A и B.",
  ]);
});

test("empty holders are of one sort, 2 to 12, and at most 6 groups hold them among things", () => {
  const refuses = (groups: unknown[], ...problems: string[]) =>
    assert.deepEqual(check(sceneOf(...groups)), problems);
  refuses(
    empty(1),
    "groups: a scene holds 2 to 12 empty holders, or fewer beside groups of things, and it has 1",
  );
  refuses(
    empty(13),
    "groups: a scene holds 2 to 12 empty holders, or fewer beside groups of things, and it has 13",
  );
  refuses(
    [...empty(2), ...empty(1, "jar")],
    "groups[2].holder: empty holders are of one sort, and groups[0] is a box",
  );
  refuses([seventeen, ...empty(2), seventeen]);
  refuses([...empty(1), seventeen, ...empty(1)]);
  refuses([seventeen, ...empty(1)]);
  refuses(
    [seventeen, ...empty(5), seventeen],
    "groups: must hold at most 6, empty holders too, where they stand among groups of things",
  );
  refuses(
    [{ holder: "fence", items: [] }, ...empty(2)],
    "groups[0].holder: no fence stands beside empty holders",
  );
  refuses(
    empty(2, "box", [{ label: "A" }, { rows: 2 }]),
    "groups[1].rows: an empty holder has no rows",
    "groups[1].label: give each empty holder a label, or none",
  );
  refuses(
    empty(2, "box", [{ label: "Ninechars" }, { label: "B" }]),
    "groups[0].label: at most 8 characters",
  );
  refuses([{ items: [] }], "groups[0].items: must hold at least 1");
  refuses([{ holder: "pond", items: [] }], "groups[0].items: must hold at least 1");
  refuses(Array(7).fill(seventeen), "groups: must hold at most 6");
});

test("an empty holder stands among the other groups, each in its turn", () => {
  const say = (scene: unknown) => [describe(scene), describe(scene, { lang: "ru" })];
  const scene = sceneOf(
    { holder: "basket", label: "A", items: [{ thing: "fruit.apple", count: 4 }] },
    { holder: "basket", label: "B", items: [] },
    { holder: "basket", label: "C", items: [{ thing: "fruit.pear", count: 2 }] },
  );
  assert.deepEqual(check(scene), []);
  assert.deepEqual(say(scene), [
    "3 groups, from left to right: basket A with 4 apples; empty basket B; basket C with 2 pears.",
    "3 группы слева направо: корзинка A — 4 яблока; пустая корзинка B; корзинка C — 2 груши.",
  ]);
  const bare = sceneOf(
    { items: [{ thing: "fruit.apple", count: 4 }] },
    { holder: "jar", items: [] },
  );
  assert.deepEqual(check(bare), []);
  assert.match(say(bare)[0]!, /an empty jar/);
  assert.match(say(bare)[1]!, /пустая банка/);
  // Two or more at one end still stand in a line of their own.
  assert.match(say(sceneOf(seventeen, ...empty(2)))[0]!, /2 empty boxes/);
});
