import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { metal, necklace } from "../src/kinds/necklace.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  necklace.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = necklace.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

const colours = ["red", "blue", "yellow", "green"];
const balls = (k: number) => Array.from({ length: k }, (_, i) => ({ ball: colours[i % 4] }));

/** centres reads the centre of each bead drawn as a ball, in the order drawn. */
function centres(svg: string): { x: number; y: number }[] {
  return [...svg.matchAll(/class="bead"><circle cx="([\d.-]+)" cy="([\d.-]+)"/g)].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
  }));
}

test("every bead is drawn once on its string", () => {
  for (const k of [3, 8, 16]) {
    const { svg, width } = drawn({ kind: "necklace", necklaces: [{ beads: balls(k) }] });
    assert.equal(parts(svg, "bead"), k);
    assert.equal(parts(svg, "string"), 1);
    assert.ok(width <= 640);
  }
  for (const k of [2, 9, 16]) {
    const { svg, width } = drawn({
      kind: "necklace",
      necklaces: [{ open: true, beads: balls(k) }],
    });
    assert.equal(parts(svg, "bead"), k);
    assert.ok(width <= 640, `${k} beads: ${width}`);
  }
  const fruit = ["fruit.apple", "fruit.pear", "fruit.apple", { ask: true }, { empty: true }];
  const { svg } = drawn({ kind: "necklace", necklaces: [{ beads: fruit }] });
  assert.equal(parts(svg, "bead"), 5);
  assert.equal(uses(svg, "1f34e"), 2);
  assert.equal(uses(svg, "1f350"), 1);
  assert.equal(svg.split(">?</text>").length - 1, 1);
});

test("a closed necklace starts at the top and goes round clockwise, evenly", () => {
  const { svg } = drawn({ kind: "necklace", necklaces: [{ beads: balls(8) }] });
  const at = centres(svg);
  assert.equal(at.length, 8);
  const cx = (Math.min(...at.map((p) => p.x)) + Math.max(...at.map((p) => p.x))) / 2;
  const cy = (Math.min(...at.map((p) => p.y)) + Math.max(...at.map((p) => p.y))) / 2;
  assert.ok(Math.abs(at[0]!.x - cx) < 0.2 && at[0]!.y < cy, "the first bead stands at the top");
  assert.ok(at[1]!.x > cx, "the second bead is to the right: clockwise");
  const gaps = at.map((p, i) => Math.hypot(p.x - at[(i + 1) % 8]!.x, p.y - at[(i + 1) % 8]!.y));
  for (const g of gaps) assert.ok(Math.abs(g - gaps[0]!) < 0.3, `gaps ${gaps.join(", ")}`);
  const open = centres(
    drawn({ kind: "necklace", necklaces: [{ open: true, beads: balls(5) }] }).svg,
  );
  for (let i = 1; i < 5; i++) assert.ok(open[i]!.x > open[i - 1]!.x && open[i]!.y === open[0]!.y);
});

test("a clasp, a cut and labels are drawn once each; newRow starts a row", () => {
  const scene = {
    kind: "necklace",
    necklaces: [
      { beads: balls(6), clasp: true, cut: 2 },
      { newRow: true, label: "A", open: true, beads: balls(6), cut: 3 },
      { label: "B", open: true, clasp: true, beads: balls(6) },
    ],
  };
  const { svg } = drawn(scene);
  assert.equal(parts(svg, "necklace"), 3);
  assert.equal(parts(svg, "clasp"), 2);
  assert.equal(parts(svg, "cut"), 2);
  assert.equal(uses(svg, "2702"), 2);
  assert.equal(svg.split(">A</text>").length - 1, 1);
  assert.equal(svg.split(">B</text>").length - 1, 1);
  const tops = [
    ...svg.matchAll(/class="necklace"><(?:path|circle)[^>]*?(?:cy|d)="M?[\d.]+ ?([\d.]+)/g),
  ];
  assert.equal(tops.length, 3);
  assert.ok(Number(tops[1]![1]) > 150, "the necklace marked newRow stands below the first");
  const six = drawn({
    kind: "necklace",
    necklaces: Array.from({ length: 6 }, (_, i) => ({ label: "ABCDEF"[i], beads: balls(16) })),
  });
  assert.ok(six.width <= 640 && six.height <= 900, `${six.width} × ${six.height}`);
});

test("each limit refuses with its path", () => {
  const one = (k: Obj): Obj => ({ kind: "necklace", necklaces: [{ beads: balls(6), ...k }] });
  const cases: [Obj, string][] = [
    [{ kind: "necklace", necklaces: [] }, "necklaces: must hold at least 1"],
    [
      { kind: "necklace", necklaces: Array.from({ length: 7 }, () => ({ beads: balls(3) })) },
      "necklaces: must hold at most 6",
    ],
    [one({ beads: balls(2) }), "necklaces[0].beads: must hold at least 3"],
    [one({ open: true, beads: balls(1) }), "necklaces[0].beads: must hold at least 2"],
    [one({ beads: balls(17) }), "necklaces[0].beads: must hold at most 16"],
    [
      one({ beads: ["fruit.apple", "fruit.durian", "fruit.apple"] }),
      'necklaces[0].beads[1]: "fruit.durian" is not an object of the list',
    ],
    [
      one({ beads: [{ ball: "teal" }, { ball: "red" }, { ball: "red" }] }),
      "necklaces[0].beads[0].ball: must be a colour",
    ],
    [one({ open: "yes" }), "necklaces[0].open: must be true or false"],
    [one({ clasp: 1 }), "necklaces[0].clasp: must be true or false"],
    [one({ newRow: "no" }), "necklaces[0].newRow: must be true or false"],
    [one({ open: true, cut: 6 }), "necklaces[0].cut: must be from 1 to 5"],
    [one({ cut: 0 }), "necklaces[0].cut: must be from 1 to 6"],
    [
      one({ clasp: true, cut: 6 }),
      "necklaces[0].cut: the clasp stands between the last bead and the first; cut after another bead",
    ],
    [one({ label: "Anna's" }), "necklaces[0].label: at most 4 characters"],
    [
      one({ beads: [{ ball: "red", label: "A" }, ...balls(2)] }),
      "necklaces[0].beads[0].label: its text would be 12.5 px, less than 14; write on a card bead of one or two characters",
    ],
    [
      one({ beads: [...balls(2), { shape: "heart", color: "red", label: "1" }] }),
      "necklaces[0].beads[2].label: its text would be 10.8 px, less than 14",
    ],
    [
      one({ beads: [...balls(2), { card: "100" }] }),
      "necklaces[0].beads[2].card: its text would be 10.2 px, less than 14",
    ],
    [
      one({ beads: [{ weight: "5" }, ...balls(2)] }),
      "necklaces[0].beads[0].weight: its text would be 11.4 px, less than 14",
    ],
    [one({ colour: "red" }), "necklaces[0].colour: not a member of this kind"],
    [
      { kind: "necklace", necklaces: [{ beads: balls(3) }], size: 2 },
      "scene.size: not a member of this kind",
    ],
    [
      one({ open: true, clasp: true, beads: balls(16) }),
      "necklaces[0].beads: 16 beads make it 630 px wide, more than 616; use fewer beads or no clasp",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give every bead in order, the clasp and the cut, and compare nothing", () => {
  const clasped = {
    kind: "necklace",
    necklaces: [
      {
        clasp: true,
        cut: 2,
        beads: [{ ball: "red" }, { shape: "star", color: "yellow" }, "fruit.apple", { ask: true }],
      },
    ],
  };
  assert.deepEqual(checked(clasped), []);
  assert.equal(
    necklace.describe(clasped),
    "A closed necklace of 4 beads with a clasp at the top; clockwise from the clasp: red bead, yellow star, apple, question mark. Scissors mark a cut between the 2nd bead and the 3rd.",
  );
  const round = { kind: "necklace", necklaces: [{ cut: 3, beads: [{ card: "A" }, ...balls(2)] }] };
  assert.deepEqual(checked(round), []);
  assert.equal(
    necklace.describe(round),
    'A closed necklace of 3 beads; clockwise from the top: card "A", red bead, blue bead. Scissors mark a cut between the 3rd bead and the 1st.',
  );
  assert.equal(
    necklace.describe({
      kind: "necklace",
      necklaces: [
        { beads: balls(3) },
        { newRow: true, label: "A", open: true, cut: 1, beads: balls(3) },
        { label: "B", beads: balls(3) },
      ],
    }),
    "3 necklaces in 2 rows, read row by row, from the left. Necklace 1, with no label: a closed necklace of 3 beads; clockwise from the top: red bead, blue bead, yellow bead. Necklace A: an open string of 3 beads, from the left: red bead, blue bead, yellow bead. Scissors mark a cut between the 1st bead and the 2nd. Necklace B: a closed necklace of 3 beads; clockwise from the top: red bead, blue bead, yellow bead.",
  );
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/necklace.json"), "utf8"),
  ) as Obj[];
  for (const s of scenes)
    assert.doesNotMatch(necklace.describe(s), /\b(same|turned|flipped|equal|differ)\b/);
});

/** boxes reads the box round each bead drawn as a card or a shape, in the order drawn. */
function boxes(svg: string): { x: number; y: number; w: number; h: number }[] {
  return [...svg.matchAll(/<g class="bead">(.*?)<\/g>/g)].map(([, inner]) => {
    const rect = /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(inner!);
    if (rect) {
      const [x, y, w, h] = rect.slice(1).map(Number) as [number, number, number, number];
      return { x, y, w, h };
    }
    const d = /<path d="([^"]+)"/.exec(inner!)![1]!;
    const xy = [...d.matchAll(/([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const xs = xy.map((p) => p[0]!);
    const ys = xy.map((p) => p[1]!);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  });
}

test("a card bead is drawn bigger, its letters no smaller than 14 px; square beads keep apart round a necklace", () => {
  const word = [..."NECKLACE"].map((card) => ({ card }));
  const squares = Array.from({ length: 8 }, () => ({ shape: "square", color: "green" }));
  for (const beads of [word, squares])
    for (const k of [{ beads }, { clasp: true, beads }, { open: true, beads }]) {
      const { svg } = drawn({ kind: "necklace", necklaces: [k] });
      const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
      assert.equal(sizes.length, beads === word ? 8 : 0);
      for (const size of sizes) assert.ok(size >= 14, `${size} px`);
      const at = boxes(svg);
      assert.equal(at.length, 8);
      for (const [i, p] of at.entries()) {
        if (k.open && i === 7) continue;
        const q = at[(i + 1) % 8]!;
        const apart = Math.max(
          q.x - (p.x + p.w),
          p.x - (q.x + q.w),
          q.y - (p.y + p.h),
          p.y - (q.y + q.h),
        );
        assert.ok(apart >= 4, `beads ${i + 1} and ${((i + 1) % 8) + 1} are ${apart} px apart`);
      }
    }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/necklace.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/necklace.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(scenes.length >= 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    assert.ok(necklace.describe(scene).length > 40, `example ${i + 1}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("a clasp is drawn in lines of metal alone, a colour and a shape no bead has", () => {
  const palette: string[] = Object.values(colors).flatMap((c) => [c.fill, c.dark]);
  assert.ok(!palette.includes(metal));
  for (const color of Object.keys(colors))
    for (const open of [false, true]) {
      const { svg } = drawn({
        kind: "necklace",
        necklaces: [{ open, clasp: true, beads: Array(5).fill({ ball: color }) }],
      });
      const clasp = /<g class="clasp">(.*?)<\/g>/.exec(svg)![1]!;
      const parts = [...clasp.matchAll(/<(\w+) ([^>]*)\/>/g)];
      assert.equal(parts.length, 2, color);
      for (const [, , attrs] of parts) {
        assert.match(attrs!, /fill="none"/, `${color}: no filled part`);
        assert.match(attrs!, new RegExp(`stroke="${metal}"`), `${color}: metal`);
      }
    }
});

const texts = { Gold: "Злато" };
const ru = new Tongue("ru", texts);

test("a necklace in Russian: its beads, its clasp, its cut and its label", () => {
  const one = {
    kind: "necklace",
    necklaces: [
      {
        beads: [{ ball: "red" }, "fruit.apple", { card: "7" }, { ask: true }],
        clasp: true,
        cut: 2,
        label: "Tom",
      },
    ],
  };
  assert.equal(
    necklace.describe(one, ru),
    "Замкнутое ожерелье из 4 бусин с застёжкой сверху; по часовой стрелке от застёжки: красная бусина, яблоко, карточка «7», знак вопроса. Ножницы отмечают разрез между 2-й и 3-й бусинами. Подпись: Том.",
  );
  // A name is drawn under the necklace in Russian too.
  assert.match(render(one, noto, { lang: "ru" }).svg, />Том<\/text>/);
});

test("several necklaces in Russian, named by their labels or their places", () => {
  assert.equal(
    necklace.describe(
      {
        kind: "necklace",
        necklaces: [
          { beads: [{ ball: "red" }, { ball: "blue" }, { empty: true }], cut: 3 },
          {
            beads: [{ shape: "star", color: "yellow" }, { ball: "blue" }],
            open: true,
            clasp: true,
            cut: 1,
            label: "Gold",
          },
          {
            beads: [{ ball: "red" }, { ball: "blue" }, { ball: "green" }],
            newRow: true,
            label: "B",
          },
        ],
      },
      ru,
    ),
    "3 ожерелья в 2 рядах, ряд за рядом, слева направо. Ожерелье 1, без подписи: замкнутое ожерелье из 3 бусин; по часовой стрелке, начиная сверху: красная бусина, синяя бусина, пустое место. Ножницы отмечают разрез между 3-й и 1-й бусинами. Ожерелье Злато: незамкнутая нитка из 2 бусин, с двумя половинками застёжки на концах, слева направо: жёлтая звезда, синяя бусина. Ножницы отмечают разрез между 1-й и 2-й бусинами. Ожерелье B: замкнутое ожерелье из 3 бусин; по часовой стрелке, начиная сверху: красная бусина, синяя бусина, зелёная бусина.",
  );
  assert.equal(
    necklace.describe(
      {
        kind: "necklace",
        necklaces: [
          { beads: [{ ball: "red" }, { ball: "blue" }, { ball: "green" }] },
          { beads: [{ ball: "red" }, { ball: "blue" }], open: true },
        ],
      },
      ru,
    ),
    "2 ожерелья, слева направо. Ожерелье 1: замкнутое ожерелье из 3 бусин; по часовой стрелке, начиная сверху: красная бусина, синяя бусина, зелёная бусина. Ожерелье 2: незамкнутая нитка из 2 бусин, слева направо: красная бусина, синяя бусина.",
  );
});

test("every example of necklace has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("necklace").entries()) {
    const said = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
});

test("a bare open necklace ends at its first and its last bead", () => {
  const open = (more: Obj): Obj => ({
    kind: "necklace",
    necklaces: [{ open: true, beads: balls(4), ...more }],
  });
  const knob = 'r="3.5"';
  assert.equal(drawn(open({})).svg.split(knob).length - 1, 2);
  const bare = drawn(open({ bare: true }));
  assert.equal(bare.svg.split(knob).length - 1, 0);
  const [, from, to] = /d="M([\d.]+) [\d.]+H([\d.]+)"[^>]*class="string"/
    .exec(bare.svg)!
    .map(Number);
  assert.deepEqual([from, to], [centres(bare.svg)[0]!.x, centres(bare.svg)[3]!.x]);
  assert.match(
    necklace.describe(open({ bare: true })),
    /^An open string of 4 beads, a bead at each end of the string, from the left: /,
  );
  assert.match(
    necklace.describe(open({ bare: true }), new Tongue("ru", {})),
    /^Незамкнутая нитка из 4 бусин, на каждом конце нитки бусина, слева направо: /,
  );
  assert.deepEqual(checked(open({ bare: false })), [
    "necklaces[0].bare: must be true, or left out",
  ]);
  assert.deepEqual(checked(open({ bare: true, open: false })), [
    "necklaces[0].bare: a closed necklace has no ends; only an open one is bare",
  ]);
  assert.deepEqual(checked(open({ bare: true, clasp: true })), [
    "necklaces[0].bare: the clasp stands at the ends of the string; leave one out",
  ]);
});
