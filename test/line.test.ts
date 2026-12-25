import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { Kind } from "../src/kind.ts";
import { line } from "../src/kinds/line.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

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

test("a flag stands with its pole on its place, and other things with their middle", () => {
  const things = ["thing.flag", "nature.tree", "thing.flag"];
  const { svg } = drawn(line, scene("row", { things, gaps: ["1", "1"] }));
  const at = [...svg.matchAll(/<use [^>]*href="#e(\w+)"[^>]*>/g)].map((m) => ({
    code: m[1],
    x: Number(/ x="([\d.]+)"/.exec(m[0])![1]),
  }));
  assert.equal(at.length, 3);
  const [a, tree, b] = at as unknown as [{ x: number }, { x: number }, { x: number }];
  // Both flags are off by the same, so pole to pole is as far as place to place.
  assert.ok(tree.x - a.x < b.x - tree.x);
  assert.equal(Math.round((b.x - a.x) * 10) % 10, 0);
});

test("a log of card is a flat strip, cut into parts as a log is", () => {
  const card = scene("log", { count: 3, of: "card", total: "12 cm" });
  const { svg } = drawn(line, card);
  assert.equal(parts(svg, "card"), 1);
  assert.equal(parts(svg, "cut"), 3);
  assert.equal(parts(drawn(line, scene("log", { count: 3 })).svg, "card"), 0);
  assert.match(
    line.describe(card),
    /^A yellow strip of card with 3 cut lines across it, which make 4 pieces\./,
  );
  assert.match(
    line.describe(card, new Tongue("ru")),
    /^Жёлтая полоска картона: поперёк неё 3 линии разреза, они делят её на 4 куска\./,
  );
  assert.deepEqual(checked(line, scene("log", { count: 3, of: "wood" })), [
    'of: must be "card", or left out for a log of wood',
  ]);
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
      "jumps: not a member of a line of style fence; it takes count, labels, gaps, lengths, total, color, unseen",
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
    [scene("fence", { count: 3, gaps: ["1 m", "123456789"] }), "gaps[1]: at most 8 characters"],
    [
      scene("fence", { count: 3, labels: ["A", "B"] }),
      'labels: must hold exactly 3, one for each, "" for none',
    ],
    [scene("numbers", { count: 3, labels: ["0", "1", "ABCD"] }), "labels[2]: at most 3 characters"],
    [scene("fence", { count: 3, total: "123456789" }), "total: at most 8 characters"],
    [scene("fence", { count: 3, lengths: [1] }), "lengths: must hold exactly 2, one for each gap"],
    [scene("fence", { count: 3, lengths: [1, 0] }), "lengths[1]: must be from 1 to 10000"],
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
        jumps: [{ from: 1, to: 2, label: "+100000" }],
      }),
      "jumps[0].label: at most 6 characters",
    ],
    [
      scene("numbers", { count: 11, start: 0, by: 2, jumps: [{ from: 0, to: 3 }] }),
      "jumps[0].to: 3 is not on the line; its ticks are 0 to 20 by 2",
    ],
    [
      scene("numbers", { count: 11, start: 9995 }),
      "count: the last tick would be 10005; numbers go up to 10000",
    ],
    [scene("numbers", { count: 11, by: 0 }), "by: must be from 1 to 10000"],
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
    "A brown fence of 6 posts in a row, every two neighbouring posts joined by rails. The gaps between neighbouring posts, from left to right: 1 m, 1 m, 1 m, 1 m, 1 m. The whole, from the first post to the last, is marked ?: it is asked.",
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

test("the words call a gap a gap, so that minutes read as well as metres", () => {
  const snail = scene("row", {
    things: ["nature.tree", "nature.tree", "nature.tree"],
    gaps: ["2 min", "2 min"],
    total: "4 min",
  });
  assert.equal(
    line.describe(snail),
    "3 things in a row, from left to right: a tree, a tree, a tree. The gaps between neighbours, from left to right: 2 min, 2 min. The whole, from the first to the last, is marked 4 min.",
  );
  assert.match(
    line.describe(scene("belt", { count: 3, gaps: ["1 cm", "?"], total: "?" })),
    /The gaps between neighbouring holes, from left to right: 1 cm, \?\. The whole, from the first hole to the last, is marked \?: it is asked\.$/,
  );
  assert.match(
    line.describe(scene("log", { count: 1, gaps: ["2 m", "?"], total: "5 m" })),
    /The pieces, from left to right: 2 m, \?\. The whole log is marked 5 m\.$/,
  );
  assert.match(
    line.describe(scene("numbers", { count: 3, labels: ["0", "", "2"] })),
    /0 to 2\. The number at the 2nd tick is not written\. Written: 0, blank, 2\.$/,
  );
});

test("a fence, a row or a strip may go on unseen: dots in its middle, and no count in its words", () => {
  const fence = drawn(
    line,
    scene("fence", {
      count: 6,
      unseen: 3,
      labels: ["1", "2", "3", "", "", "?"],
      gaps: ["2 m", "2 m", "", "2 m", "2 m"],
      total: "20 m",
    }),
  );
  assert.equal(parts(fence.svg, "post"), 6);
  assert.equal(parts(fence.svg, "rail"), 2 * 4);
  assert.equal(parts(fence.svg, "rail-end"), 4);
  assert.equal(parts(fence.svg, "unseen"), 1);
  assert.equal(parts(fence.svg, "measure"), 5);
  const words = line.describe(
    scene("fence", {
      count: 6,
      unseen: 3,
      labels: ["1", "2", "3", "", "", "?"],
      gaps: ["2 m", "2 m", "", "2 m", "2 m"],
      total: "20 m",
    }),
  );
  assert.equal(
    words,
    "A brown fence of posts in a row, every two neighbouring posts joined by rails. The fence goes on; its middle is not shown: dots stand between the posts at its left end and those at its right end. The posts are marked, from left to right: 1, 2, 3, …, no mark, no mark, ?. The gaps between neighbouring posts, from left to right: 2 m, 2 m, …, 2 m, 2 m. The whole, from the first post to the last, is marked 20 m.",
  );
  assert.doesNotMatch(words, /\b6\b|\b3 posts|\b3 seen/);
  const trees = ["nature.tree", "nature.tree", "nature.tree", "nature.tree"];
  const row = drawn(line, scene("row", { things: trees, unseen: 1 }));
  assert.equal(uses(row.svg, "1f333"), 4);
  assert.equal(parts(row.svg, "unseen"), 1);
  assert.equal(
    line.describe(scene("row", { things: trees, unseen: 1 })),
    "Things in a row, from left to right: a tree, …, a tree, a tree, a tree. The row goes on; its middle is not shown: dots stand between the things at its left end and those at its right end.",
  );
  const belt = drawn(line, scene("belt", { count: 7, unseen: 4 }));
  assert.equal(parts(belt.svg, "hole"), 7);
  assert.equal(parts(belt.svg, "unseen"), 1);
  assert.equal(
    line.describe(scene("belt", { count: 7, unseen: 4, color: "green" })),
    "A green strip with holes in a row. The strip goes on; its middle is not shown: dots stand between the holes at its left end and those at its right end.",
  );
  // The unseen middle is wider than the gaps beside it, and the rest are equal.
  const xs = [...belt.svg.matchAll(/<circle cx="([\d.]+)"[^>]*class="hole"/g)].map((m) =>
    Number(m[1]),
  );
  const gaps = xs.slice(1).map((x, i) => Math.round(x - xs[i]!));
  assert.deepEqual(new Set(gaps.filter((_, i) => i !== 3)).size, 1);
  assert.ok(gaps[3]! > gaps[0]!);
});

test("an unseen middle is refused where it cannot be drawn or would be measured", () => {
  const cases: [Obj, string][] = [
    [scene("fence", { count: 4, unseen: 4 }), "unseen: must be from 1 to 3"],
    [scene("fence", { count: 4, unseen: 0 }), "unseen: must be from 1 to 3"],
    [
      scene("log", { count: 4, unseen: 2 }),
      "unseen: not a member of a line of style log; it takes count, gaps, lengths, total, color, of",
    ],
    [
      scene("fence", { count: 4, unseen: 2, lengths: [1, 2, 1] }),
      "lengths: a line whose middle is not shown has its gaps equal; leave lengths out",
    ],
    [
      scene("belt", { count: 4, unseen: 2, gaps: ["1", "1", "1"] }),
      'gaps[1]: the unseen middle is not one gap, so it carries no measure; write "" there',
    ],
    [
      scene("row", {
        things: ["nature.tree", "nature.tree", "nature.tree"],
        unseen: 1,
        jumps: [{ from: 1, to: 3 }],
      }),
      "jumps: a row whose middle is not shown takes no jumps",
    ],
    [
      scene("row", { things: Array.from({ length: 12 }, () => "nature.tree"), unseen: 6 }),
      "unseen: no room for the unseen middle beside 11 gaps; draw fewer things",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(
      checked(line, s).includes(problem),
      `${problem}\n got: ${checked(line, s).join(" | ")}`,
    );
  for (const count of [2, 16])
    assert.deepEqual(checked(line, scene("fence", { count, unseen: 1 })), []);
  assert.deepEqual(checked(line, scene("belt", { count: 14, unseen: 7 })), []);
});

test("the words of lines in Russian, in every style, and the texts drawn on them", () => {
  const texts = { Bob: "Боб" };
  const ru = new Tongue("ru", texts);
  const cases: [Obj, string, string[]][] = [
    [
      {
        kind: "line",
        style: "fence",
        count: 4,
        labels: ["Ann", "", "", "Bob"],
        gaps: ["2 m", "", ""],
        total: "6 m",
        color: "white",
      },
      "Белый забор: 4 столбика в ряд, соседние столбики соединены перекладинами. Подписи у столбиков слева направо: Энн, без подписи, без подписи, Боб. Промежутки между соседними столбиками слева направо: 2 м, без подписи, без подписи. Весь промежуток от первого столбика до последнего подписан: 6 м.",
      ["Энн", "Боб", "2 м", "6 м"],
    ],
    [
      {
        kind: "line",
        style: "row",
        things: ["fruit.apple", "fruit.pear", "fruit.apple"],
        labels: ["Tom", "", ""],
        gaps: ["1 m", ""],
        total: "?",
        jumps: [
          { from: 1, to: 3, label: "+2" },
          { from: 3, to: 2 },
        ],
      },
      "3 картинки в ряд, слева направо: яблоко (Том), груша, яблоко. Промежутки между соседними картинками слева направо: 1 м, без подписи. Весь промежуток от первой картинки до последней подписан знаком вопроса: это и спрашивается. Стрелка идёт от 1-й картинки к 3-й, подпись: +2. Стрелка идёт от 3-й картинки к 2-й.",
      ["+2", "Том", "1 м", "?"],
    ],
    [
      {
        kind: "line",
        style: "belt",
        count: 8,
        unseen: 4,
        labels: ["1", "", "", "", "", "", "", "8"],
        gaps: ["1 cm", "", "", "", "", "", ""],
        total: "?",
      },
      "Жёлтая полоска: дырки в ряд. Полоска продолжается, её середина не показана: между дырками у левого конца и у правого стоят точки. Подписи у дырок слева направо: 1, без подписи, без подписи, без подписи, …, без подписи, без подписи, без подписи, 8. Промежутки между соседними дырками слева направо: 1 см, без подписи, без подписи, …, без подписи, без подписи, без подписи. Весь промежуток от первой дырки до последней подписан знаком вопроса: это и спрашивается.",
      ["1", "8", "1 см", "?"],
    ],
    [
      {
        kind: "line",
        style: "numbers",
        count: 5,
        start: 10,
        by: 5,
        labels: ["10", "", "Tom", "25", "30"],
        jumps: [
          { from: 10, to: 20, label: "+10" },
          { from: 30, to: 25 },
        ],
        marks: [{ at: 15, thing: "animal.frog" }],
      },
      "Числовая прямая: 5 делений, числа от 10 до 30, шаг 5. У 2-го деления число не написано; у 3-го деления вместо числа написано Том. Написано: 10, пусто, Том, 25, 30. Лягушка стоит у числа 15. Стрелка-прыжок от 10 до 20, подпись: +10. Стрелка-прыжок от 30 до 25.",
      ["10", "Том", "25", "30", "+10"],
    ],
    [
      {
        kind: "line",
        style: "stairs",
        count: 4,
        labels: ["1", "", "3", "?"],
        marks: [
          { at: 0, thing: "animal.cat" },
          { at: 2, thing: "animal.mouse" },
        ],
        color: "green",
      },
      "Зелёная лестница: 4 ступеньки, она поднимается слева направо. Подписи у ступенек снизу вверх: 1, без подписи, 3, ?. Кошка стоит на полу перед первой ступенькой. Мышка стоит на 2-й ступеньке снизу.",
      ["1", "3", "?"],
    ],
    [
      { kind: "line", style: "log", count: 1, gaps: ["Bob", "?"], total: "?" },
      "Коричневое бревно: поперёк него 1 линия распила, она делит его на 2 куска. Куски слева направо: Боб, ?. Всё бревно подписано знаком вопроса: это и спрашивается.",
      ["Боб", "?", "?"],
    ],
    [
      { kind: "line", style: "log", count: 3, total: "2 m" },
      "Коричневое бревно: поперёк него 3 линии распила, они делят его на 4 куска. Всё бревно подписано: 2 м.",
      ["2 м"],
    ],
  ];
  for (const [scene, words, drawnRu] of cases) {
    assert.deepEqual(checked(line, scene), []);
    assert.equal(line.describe(scene, ru), words);
    const picture = render(scene, noto, { lang: "ru", texts });
    assert.equal(picture.alt, words);
    assert.deepEqual(drawnWords(picture.svg), drawnRu);
  }
  // A word with no Russian given is refused, so that a picture never mixes two languages.
  assert.throws(
    () => render(cases[0]![0], noto, { lang: "ru" }),
    /"Bob": no words in ru; give them in the texts of the language/,
  );
});

test("every example of lines has its words in Russian, in the picture and in its text", () => {
  const texts = {
    Bob: "Боб",
    Dee: "Ди",
    "1st": "1-й",
    "2nd": "2-й",
    "3rd": "3-й",
    "4th": "4-й",
    "5th": "5-й",
    "6th": "6-й",
  };
  for (const [i, scene] of examples("line").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});
