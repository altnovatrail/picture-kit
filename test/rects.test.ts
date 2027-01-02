import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  bases,
  cellsWhere,
  cutsOf,
  fixes,
  modeOf,
  type RectsScene,
  rects,
  rectsOf,
  sizeOf,
  stagesOf,
} from "../src/kinds/rects.ts";
import {
  determine,
  Frac,
  formOf,
  type Model,
  needed,
  System,
  truthOf,
} from "../src/kinds/rects-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  rects.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = rects.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: parts, ticks, marks, the outline, the floor, stages. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

/** boxes are the rectangles a picture draws of a class, as [x, y, width, height]. */
function boxes(svg: string, what: string): number[][] {
  return [
    ...svg.matchAll(
      new RegExp(
        `<rect x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"[^>]*class="${what}"`,
        "g",
      ),
    ),
  ].map((m) => m.slice(1, 5).map((s) => Number(s)));
}

function variant(base: Obj, change: (s: Obj & { [k: string]: never }) => void): Obj {
  const s = structuredClone(base);
  change(s as never);
  return s;
}

const split: Obj = {
  kind: "rects",
  frame: [2, 2],
  unit: "cm",
  parts: [
    { at: [0, 0, 1, 1], name: "A", area: 6 },
    { at: [1, 0, 1, 1], name: "B", area: 12 },
    { at: [0, 1, 1, 1], name: "C", area: 10 },
    { at: [1, 1, 1, 1], name: "D", area: "?" },
  ],
  facts: { widths: [2, 4], heights: [3, 5] },
};

const figure: Obj = {
  kind: "rects",
  unit: "cm",
  parts: [
    { at: [0, 0, 2, 2], square: true },
    { at: [2, 1, 1, 1], square: true },
  ],
  marks: [
    { from: [0, 0], to: [2, 0], length: 6 },
    { from: [3, 1], to: [3, 2], length: 2 },
  ],
  whole: { perimeter: "?" },
  facts: { widths: [3, 3, 2], heights: [4, 2] },
};

const floor: Obj = {
  kind: "rects",
  frame: [3, 3],
  overlap: true,
  unit: "m",
  parts: [
    { at: [0, 0, 2, 2], area: 16 },
    { at: [1, 1, 2, 2], area: 16 },
  ],
  whole: { area: 36, bare: 8, overlap: "?" },
  facts: { widths: [2, 2, 2], heights: [2, 2, 2] },
};

const sheet: Obj = {
  kind: "rects",
  frame: [4, 2],
  unit: "cm",
  folds: [{ edge: "right", depth: 1 }],
  marks: [{ from: [3, 0], to: [4, 0], length: 2 }],
  perimeters: [26, "?"],
  facts: { widths: [3, 2, 2, 2], heights: [2, 2] },
};

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("rects") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every part, tick, mark, outline, floor, stage, fold line and arrow is drawn once", () => {
  const cut = paint(split).svg;
  assert.equal(drawn(cut, "part"), 4);
  assert.equal(drawn(cut, "outline"), 1);
  for (const label of ["A", "B", "C", "D", "6 cm²", "12 cm²", "10 cm²", "? cm²"])
    assert.ok(cut.includes(`>${label}</text>`), label);
  const fig = paint(figure).svg;
  assert.equal(drawn(fig, "part"), 2);
  // A square has a tick on each of its four sides, all in one path.
  assert.equal(drawn(fig, "tick"), 2);
  assert.equal(drawn(fig, "mark"), 2);
  assert.equal(drawn(fig, "outline"), 1);
  for (const label of ["6 cm", "2 cm", "Perimeter of the figure: ?"])
    assert.ok(fig.includes(`>${label}</text>`), label);
  const over = paint(floor).svg;
  assert.equal(drawn(over, "floor"), 1);
  assert.equal(drawn(over, "part"), 2);
  // On a floor the parts are see-through, and no bold outline is drawn round the floor's own.
  assert.equal(over.split('fill-opacity="0.5"').length - 1, 2);
  assert.equal(drawn(over, "outline"), 0);
  for (const label of [
    "Area of the floor: 36 m²",
    "Area of the overlap: ? m²",
    "Bare area of the floor: 8 m²",
  ])
    assert.ok(over.includes(`>${label}</text>`), label);
  const folded = paint(sheet).svg;
  assert.equal(drawn(folded, "stage"), 2);
  assert.equal(drawn(folded, "line"), 1);
  assert.equal(drawn(folded, "arrow"), 1);
  assert.equal(drawn(folded, "back"), 1);
  assert.equal(drawn(folded, "edge"), 1);
  assert.equal(drawn(folded, "mark"), 1);
  for (const label of ["P = 26 cm", "P = ?", "2 cm"])
    assert.ok(folded.includes(`>${label}</text>`));
});

test("the picture keeps the order and the touching of the parts, not their sizes", () => {
  const bare = variant(split, (s) => {
    for (const p of s.parts as unknown as { area?: unknown }[]) delete p.area;
  });
  const other = variant(bare, (s) => {
    (s as Obj).facts = { widths: [40, 1], heights: [1, 90] };
  });
  // The facts change no line of the picture: the grid is drawn, not the sizes.
  assert.equal(paint(bare).svg, paint(other).svg);
  const [a, b, c, d] = boxes(paint(bare).svg, "part") as [number[], number[], number[], number[]];
  // A touches B along its right side and C along its bottom; D meets B and C.
  assert.equal(a[0]! + a[2]!, b[0]);
  assert.equal(a[1], b[1]);
  assert.equal(a[1]! + a[3]!, c[1]);
  assert.equal(d[0], b[0]);
  assert.equal(d[1], c[1]);
  // A figure of parts lies as its grid says: the small square at the right of the big one's foot.
  const [big, small] = boxes(paint(figure).svg, "part") as [number[], number[]];
  assert.equal(big[0]! + big[2]!, small[0]);
  assert.equal(big[1]! + big[3]!, small[1]! + small[3]!);
});

test("identical parts are said beneath the picture by name, as all of them, or by a fill of their own", () => {
  const named = variant(split, (s) => {
    const parts = s.parts as unknown as { twin?: string; area?: unknown }[];
    parts[0]!.twin = "a";
    parts[3]!.twin = "a";
  });
  const facts = (s: Obj) => {
    (s as Obj).facts = { widths: [2, 2], heights: [3, 3] };
    const parts = s.parts as unknown as { area?: unknown }[];
    parts[0]!.area = 6;
    parts[1]!.area = 6;
    parts[2]!.area = 6;
    parts[3]!.area = "?";
  };
  const twins = variant(named, facts);
  assert.ok(paint(twins).svg.includes(">A and D are identical.</text>"));
  assert.match(rects.describe(twins), /Written beneath: A and D are identical\.$/);
  const all = variant(twins, (s) => {
    for (const p of s.parts as unknown as { twin?: string; name?: string }[]) {
      p.twin = "a";
      delete p.name;
    }
  });
  assert.ok(paint(all).svg.includes(">All 4 rectangles are identical.</text>"));
  const pair = variant(all, (s) => {
    const parts = s.parts as unknown as { twin?: string; fill?: string }[];
    delete parts[1]!.twin;
    delete parts[2]!.twin;
    parts[0]!.fill = "green";
    parts[3]!.fill = "green";
  });
  assert.ok(paint(pair).svg.includes(">The 2 green rectangles are identical.</text>"));
});

test("the words say every part, square, mark and label, and every stage of a fold", () => {
  assert.equal(
    rects.describe(split),
    'A rectangle, not drawn to scale, cut into 4 parts. Its cuts make a grid of 2 columns and 2 rows, which keeps their order and where they touch, not their sizes; columns are counted from the left and rows from the top. A, a white rectangle at column 1, row 1, area 6 square centimetres; B, a white rectangle at column 2, row 1, area 12 square centimetres; C, a white rectangle at column 1, row 2, area 10 square centimetres; D, a white rectangle at column 2, row 2, area "?".',
  );
  assert.equal(
    rects.describe(figure),
    'A figure of 2 parts that touch along their sides, not drawn to scale, its outline bold. Their sides make a grid of 2 columns and 2 rows, which keeps their order and where they touch, not their sizes; columns are counted from the left and rows from the top. A white square at column 1, rows 1 to 2; a white square at column 2, row 2. Each square has a tick on each side, to show its sides are equal. Brackets mark lengths: along the top edge of row 1, over column 1: 6 centimetres; along the right edge of column 2, over row 2: 2 centimetres. Written beneath: the perimeter of the figure is "?".',
  );
  assert.equal(
    rects.describe(floor),
    'A floor with 2 see-through rectangles that may lie over one another, not drawn to scale, on the floor. Their sides and the floor\'s make a grid of 3 columns and 3 rows, which keeps their order and where they touch, not their sizes; columns are counted from the left and rows from the top; the floor covers the whole grid. A blue rectangle at columns 1 to 2, rows 1 to 2, area 16 square metres; an orange rectangle at columns 2 to 3, rows 2 to 3, area 16 square metres. Written beneath: the area of the floor is 36 square metres, the area of the overlap, covered twice or more, is "?" and the bare area of the floor is 8 square metres.',
  );
  assert.equal(
    rects.describe(sheet),
    'A sheet of paper, white on the front and grey on the back, not drawn to scale, on a grid of 4 by 2 squares that keeps the order of its folds. It is shown in 2 stages from left to right, an arrow between each two. Stage 1: 4 by 2 squares; its columns from the left: 4 white; its perimeter 26 centimetres. A dashed line 1 column from its right edge, where the right part is folded over. Stage 2: 3 by 2 squares; its columns from the left: 2 white, 1 grey; its perimeter "?". Brackets mark lengths on the first stage: along the top edge of row 1, over column 4: 2 centimetres.',
  );
  const one = {
    kind: "rects",
    frame: [1, 2],
    parts: [
      { at: [0, 0, 1, 1], perimeter: 10, fill: "yellow" },
      { at: [0, 1, 1, 1], perimeter: "?", area: 6 },
    ],
    whole: { area: 12 },
    facts: { widths: [3], heights: [2, 2] },
  };
  assert.equal(
    rects.describe(one),
    'A rectangle, not drawn to scale, cut into 2 parts. Its cuts make a grid of 1 column and 2 rows, which keeps their order and where they touch, not their sizes; columns are counted from the left and rows from the top. A yellow rectangle at column 1, row 1, perimeter 10; a white rectangle at column 1, row 2, area 6, perimeter "?". Written beneath: the area of the whole rectangle is 12.',
  );
  const down = {
    kind: "rects",
    frame: [2, 4],
    back: "blue",
    folds: [
      { edge: "top", depth: 1 },
      { edge: "bottom", depth: 1 },
    ],
    perimeters: [null, 10, "?"],
    facts: { widths: [1, 1], heights: [1, 1, 1, 1] },
  };
  assert.equal(
    rects.describe(down),
    'A sheet of paper, white on the front and blue on the back, not drawn to scale, on a grid of 2 by 4 squares that keeps the order of its folds. It is shown in 3 stages from left to right, an arrow between each two. Stage 1: 2 by 4 squares; its rows from the top: 4 white. A dashed line 1 row from its top edge, where the top part is folded over. Stage 2: 2 by 3 squares; its rows from the top: 1 blue, 2 white; its perimeter 10. A dashed line 1 row from its bottom edge, where the bottom part is folded over. Stage 3: 2 by 2 squares; its rows from the top: 2 blue; its perimeter "?".',
  );
});

test("a fold lays the flap over, its back up, and folds it again from the pile it makes", () => {
  const s = {
    kind: "rects",
    frame: [6, 1],
    folds: [
      { edge: "right", depth: 2 },
      { edge: "left", depth: 2 },
    ],
    facts: { widths: [1, 1, 1, 1, 1, 1], heights: [1] },
  } as unknown as RectsScene;
  const stages = stagesOf(s);
  assert.equal(stages.length, 3);
  assert.deepEqual(
    stages.map((st) => st.piles.length),
    [6, 4, 2],
  );
  // After the first fold, columns 5 and 6 lie back up on columns 4 and 3.
  const second = stages[1]!.piles;
  assert.deepEqual(
    second[2]!.map((l) => [l.at, l.back]),
    [
      [2, false],
      [5, true],
    ],
  );
  // The second fold lays columns 1 and 2 on them, back up: the left part is the flap now.
  const third = stages[2]!.piles;
  assert.deepEqual(
    third[0]!.map((l) => l.at),
    [2, 5, 1],
  );
  assert.equal(third[0]![2]!.back, true);
  assert.equal(modeOf(s), "folds");
  assert.deepEqual(sizeOf(s), [6, 1]);
  // A fold deeper than half the sheet lays the long part over the short one.
  const deep = stagesOf({
    ...s,
    frame: [4, 1],
    folds: [{ edge: "right", depth: 3 }],
    facts: { widths: [1, 1, 1, 1], heights: [1] },
  } as RectsScene);
  assert.equal(deep[1]!.piles.length, 3);
  const flat = stagesOf({
    ...s,
    frame: [1, 4],
    folds: [{ edge: "bottom", depth: 1 }],
    facts: { widths: [1], heights: [1, 1, 1, 1] },
  } as RectsScene);
  assert.equal(flat[1]!.piles.length, 3);
});

test("the cuts make the grid the words count, and the cells count where parts overlap", () => {
  const s = floor as unknown as RectsScene;
  const c = cutsOf(s);
  assert.deepEqual(c.xs, [0, 1, 2, 3]);
  assert.deepEqual(c.ys, [0, 1, 2, 3]);
  const r = rectsOf(s);
  // Covered twice: the one cell in the middle; bare: two corners.
  assert.equal(truthOf(r.model, { area: cellsWhere(s, r.model, (k) => k >= 2) }).toNumber(), 4);
  assert.equal(truthOf(r.model, { area: cellsWhere(s, r.model, (k) => k === 0) }).toNumber(), 8);
  assert.equal(fixes(r, { area: cellsWhere(s, r.model, (k) => k === 1) }), 24);
  // The widths alone are not fixed by areas of the floor and the carpets.
  assert.equal(fixes(r, r.parts[0]!.width), undefined);
  assert.equal(modeOf(s), "overlap");
  assert.equal(modeOf(figure as unknown as RectsScene), "figure");
  assert.equal(modeOf(split as unknown as RectsScene), "split");
  assert.deepEqual(sizeOf(figure as unknown as RectsScene), [3, 2]);
});

test("the prover reasons in exact fractions, and tells what the labels fix and what they do not", () => {
  const third = new Frac(2n, 6n);
  assert.equal(third.toString(), "1/3");
  assert.equal(new Frac(3n, -6n).toString(), "-1/2");
  assert.equal(Frac.of(5).toString(), "5");
  assert.equal(third.add(Frac.of(1)).sub(third).toString(), "1");
  assert.equal(third.div(new Frac(1n, 3n)).toString(), "1");
  assert.equal(new Frac(9n, 4n).sqrt()?.toString(), "3/2");
  assert.equal(Frac.of(2).sqrt(), undefined);
  assert.equal(Frac.of(-4).sqrt(), undefined);
  assert.ok(Frac.of(0).sqrt()?.isZero());
  const sys = new System();
  // x + y = 5, x − y = 1: x is 3 and y is 2.
  assert.equal(sys.add(formOf([0, 1]), Frac.of(5)), "new");
  assert.equal(sys.value(formOf([0])), undefined);
  assert.equal(
    sys.add(
      new Map([
        [0, Frac.of(1)],
        [1, Frac.of(-1)],
      ]),
      Frac.of(1),
    ),
    "new",
  );
  assert.equal(sys.value(formOf([0]))?.toString(), "3");
  assert.equal(sys.add(formOf([1]), Frac.of(2)), "same");
  assert.equal(sys.add(formOf([1]), Frac.of(7)), "contrary");
  // A square of area 2 has no side in fractions; one of area 49 has 7, and its width less its
  // height 0 is the root of the square.
  const model: Model = {
    m: 1,
    n: 1,
    equations: [
      {
        form: new Map([
          [0, Frac.of(1)],
          [1, Frac.of(-1)],
        ]),
        c: Frac.of(0),
      },
    ],
    regions: [{ xs: [0, 1], ys: [0, 1] }],
    truth: { w: [Frac.of(7)], h: [Frac.of(7)] },
  };
  const area = { path: "area", of: { area: formOf([0]) }, value: Frac.of(49) };
  assert.equal(determine(model, [area], [{ length: formOf([0]) }])[0]?.toString(), "7");
  const odd = { ...area, value: Frac.of(2) };
  assert.equal(determine(model, [odd], [{ length: formOf([0]) }])[0], undefined);
  // Two cells of a row: areas alone fix the sum, not a width; nothing fixes the cell left alone.
  const row: Model = {
    m: 2,
    n: 1,
    equations: [],
    regions: [
      { xs: [0, 1], ys: [0, 1] },
      { xs: [1, 2], ys: [0, 1] },
      { xs: [0, 2], ys: [0, 1] },
    ],
    truth: { w: [Frac.of(2), Frac.of(3)], h: [Frac.of(4)] },
  };
  const left = { path: "left", of: { area: formOf([0]) }, value: Frac.of(8) };
  const whole = { path: "whole", of: { area: formOf([0, 1]) }, value: Frac.of(20) };
  assert.equal(determine(row, [left, whole], [{ area: formOf([1]) }])[0]?.toString(), "12");
  assert.equal(determine(row, [left, whole], [{ length: formOf([0]) }])[0], undefined);
  assert.equal(needed(row, [left], [{ area: formOf([1]) }]), undefined);
  assert.deepEqual(
    needed(row, [left, whole, { ...whole, path: "again" }], [{ area: formOf([1]) }])?.map(
      (g) => g.path,
    ),
    ["left", "again"],
  );
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [
      variant(split, (s) => Object.assign(s, { colour: 1 })),
      "scene.colour: not a member of this kind",
    ],
    [variant(split, (s) => Object.assign(s, { unit: "km" })), "unit: must be one of mm, cm, dm, m"],
    [
      variant(split, (s) => Object.assign(s, { frame: [2] })),
      "frame: must be [w, h], its squares across and down, as [6, 4]",
    ],
    [variant(split, (s) => Object.assign(s, { frame: [17, 2] })), "frame[0]: must be from 1 to 16"],
    [
      variant(split, (s) => Object.assign(s, { back: "red" })),
      "back: belongs to folds; parts are not folded",
    ],
    [
      variant(split, (s) => Object.assign(s, { overlap: false })),
      "overlap: must be true, or left out",
    ],
    [
      variant(split, (s) => Object.assign(s, { parts: [(s.parts as unknown as Obj[])[0]] })),
      "parts: must hold at least 2",
    ],
    [
      variant(split, (s) =>
        Object.assign(s, { parts: Array.from({ length: 13 }, (_, i) => ({ at: [i, 0, 1, 1] })) }),
      ),
      "parts: must hold at most 12",
    ],
  ];
  const part = (i: number, change: Obj) =>
    variant(split, (s) => Object.assign((s.parts as unknown as Obj[])[i]!, change));
  cases.push(
    [
      variant(split, (s) => {
        (s.parts as unknown as unknown[])[0] = 3;
      }),
      'parts[0]: must be a part, as {"at": [0, 0, 2, 1], "area": 12}',
    ],
    [part(0, { label: 3 }), "parts[0].label: not a member of a part"],
    [
      part(0, { at: [0, 0] }),
      "parts[0].at: must be [x, y, w, h], squares of the grid from the top left, as [0, 0, 2, 1]",
    ],
    [part(0, { at: [0, 0, 17, 1] }), "parts[0].at[2]: must be from 1 to 16"],
    [part(0, { at: [15, 0, 2, 1] }), "parts[0].at: reaches past the grid of 16 by 12 squares"],
    [part(0, { name: "ab" }), 'parts[0].name: must be one capital letter, as "A"'],
    [
      part(0, { area: 2.5 }),
      'parts[0].area: must be a whole number, or "?" where the question asks',
    ],
    [part(0, { area: 100000 }), "parts[0].area: must be from 1 to 99999"],
    [part(0, { fill: "teal" }), "parts[0].fill: must be a colour"],
    [part(0, { square: false }), "parts[0].square: must be true, or left out"],
    [part(0, { twin: "abc" }), "parts[0].twin: at most 2 characters"],
    [part(1, { name: "A" }), 'parts[1].name: "A" names parts[0] too'],
    [part(0, { twin: "a" }), 'parts[0].twin: no other part is a twin "a"'],
    [part(3, { at: [1, 1, 2, 1] }), "parts[3].at: reaches past the frame of 2 by 2 squares"],
    [
      part(3, { at: [0, 1, 2, 1] }),
      "parts[3].at: overlaps parts[2]; give overlap: true for parts that overlap",
    ],
    [
      variant(split, (s) => {
        (s.parts as unknown as unknown[]).pop();
      }),
      "parts: leave 1 square of the frame bare, as [1, 1]; the parts tile the frame",
    ],
    [
      variant(split, (s) => {
        Object.assign(s, { frame: [3, 2] });
        (s.facts as unknown as Obj).widths = [2, 2, 2];
        (s.parts as unknown as unknown[]).splice(2, 2);
      }),
      "parts: leave 4 squares of the frame bare, as [2, 0]; the parts tile the frame",
    ],
    [
      variant(split, (s) => {
        Object.assign(s, { frame: [3, 2] });
        const parts = s.parts as unknown as Obj[];
        Object.assign(parts[0]!, { at: [0, 0, 2, 1], square: true });
      }),
      "parts[0].square: is drawn 2 by 1 squares of the grid; a square is drawn as many across as down",
    ],
    [
      variant(split, (s) => {
        Object.assign(s, { frame: [3, 2] });
        const parts = s.parts as unknown as Obj[];
        Object.assign(parts[0]!, { twin: "a" });
        Object.assign(parts[1]!, { twin: "a", at: [1, 0, 2, 1] });
        Object.assign(parts[3]!, { at: [1, 1, 2, 1] });
      }),
      "parts[1].twin: is drawn 2 by 1 and parts[0] 1 by 1; twins are drawn alike",
    ],
    [
      variant(split, (s) => {
        for (const p of s.parts as unknown as Obj[]) delete p.name;
        Object.assign((s.parts as unknown as Obj[])[0]!, { twin: "a" });
        Object.assign((s.parts as unknown as Obj[])[1]!, { twin: "a" });
      }),
      "parts[0].twin: the words beneath say which parts are identical by their names, or by a fill only they have; name them, or fill them alike",
    ],
    [
      variant(figure, (s) => {
        const parts = s.parts as unknown as Obj[];
        parts[0]!.at = [1, 0, 2, 2];
        parts[1]!.at = [3, 1, 1, 1];
      }),
      "parts: with no frame, the parts begin at column 0 and at row 0 of the grid",
    ],
    [
      variant(floor, (s) => {
        (s.parts as unknown as Obj[]).push({ at: [1, 1, 1, 1] });
      }),
      "parts[2]: lies wholly under other parts; none of it shows alone",
    ],
    [
      variant(figure, (s) => {
        (s.parts as unknown as Obj[])[1]!.at = [2, 3, 1, 1];
      }),
      "parts: with no frame, the parts make one figure, each touching another along a side",
    ],
    [
      variant(split, (s) => Object.assign(s, { whole: 3 })),
      'whole: must be the labels of the whole, as {"perimeter": 40}',
    ],
    [
      variant(split, (s) => Object.assign(s, { whole: { size: 3 } })),
      "whole.size: not a member of the labels of the whole",
    ],
    [
      variant(split, (s) => Object.assign(s, { whole: { covered: 3 } })),
      "whole.covered: belongs to parts that overlap; give overlap: true",
    ],
    [
      variant(floor, (s) => {
        delete s.frame;
      }),
      "whole.bare: is the floor no part covers, and there is no floor; give a frame",
    ],
    [variant(figure, (s) => Object.assign(s, { marks: [] })), "marks: must hold at least 1"],
  );
  const mark = (change: Obj) =>
    variant(figure, (s) => Object.assign((s.marks as unknown as Obj[])[0]!, change));
  cases.push(
    [
      variant(figure, (s) => {
        (s.marks as unknown as unknown[])[0] = 1;
      }),
      'marks[0]: must be a mark, as {"from": [0, 0], "to": [3, 0], "length": 6}',
    ],
    [mark({ at: 1 }), "marks[0].at: not a member of a mark"],
    [mark({ from: [0] }), "marks[0].from: must be a corner of the grid, [x, y], as [0, 2]"],
    [mark({ to: [9, 0] }), "marks[0].to[0]: must be from 0 to 3"],
    [
      mark({ to: [2, 2] }),
      "marks[0]: runs straight across or straight down, between two different corners",
    ],
    [
      mark({ to: [0, 0] }),
      "marks[0]: runs straight across or straight down, between two different corners",
    ],
    [
      mark({ length: "x" }),
      'marks[0].length: must be a whole number, or "?" where the question asks',
    ],
    [
      variant(split, (s) => Object.assign(s, { marks: [{ from: [1, 0], to: [1, 1], length: 3 }] })),
      "marks[0]: runs where the picture has no edge; a mark runs along the outline",
    ],
    [
      {
        kind: "rects",
        overlap: true,
        parts: [{ at: [0, 0, 1, 1] }, { at: [1, 1, 1, 1] }],
        marks: [{ from: [0, 1], to: [2, 1], length: 2 }],
        facts: { widths: [1, 1], heights: [1, 1] },
      },
      "marks[0]: turns from one side of the outline to the other; mark each side apart",
    ],
    [
      variant(figure, (s) => {
        (s.marks as unknown as Obj[]).push({ from: [1, 0], to: [2, 0], length: 3 });
      }),
      "marks[2]: runs along a piece of outline that marks[0] marks too",
    ],
    [
      variant(figure, (s) => {
        (s.marks as unknown as Obj[]).splice(1, 1, { from: [2, 0], to: [2, 1], length: 4 });
        (s.marks as unknown as Obj[]).push({ from: [2, 1], to: [3, 1], length: 2 });
      }),
      "marks[2]: its length would overlap the labels of marks[1]",
    ],
    [
      {
        kind: "rects",
        unit: "mm",
        parts: [{ at: [0, 0, 1, 2] }, { at: [1, 1, 1, 1] }, { at: [2, 0, 8, 2] }],
        marks: [{ from: [1, 1], to: [2, 1], length: 999 }],
        facts: { widths: [1, 999, 1, 1, 1, 1, 1, 1, 1, 1], heights: [1, 1] },
      },
      "marks[0]: its length would lie over the picture; mark a side with room beyond it",
    ],
    [
      variant(split, (s) => {
        delete s.facts;
      }),
      'facts: must give the true sizes of the grid, as {"widths": [3, 5], "heights": [2]}: a width for each column, a height for each row',
    ],
    [
      variant(split, (s) => Object.assign(s.facts as unknown as Obj, { depths: [1] })),
      "facts.depths: not a member of the facts of rectangles",
    ],
    [
      variant(split, (s) => Object.assign(s.facts as unknown as Obj, { heights: [3, 10001] })),
      "facts.heights[1]: must be from 1 to 10000",
    ],
    [part(0, { area: 7 }), "parts[0].area: shows 7, and the facts make it 6"],
    [
      variant(figure, (s) => Object.assign(s.facts as unknown as Obj, { widths: [3, 2, 2] })),
      "parts[0].square: the facts make it 5 by 6, no square",
    ],
    [
      variant(split, (s) => {
        const parts = s.parts as unknown as Obj[];
        delete parts[0]!.area;
        parts[0]!.twin = "a";
        parts[3]!.twin = "a";
      }),
      "parts[3].twin: the facts make it 4 by 5 and parts[0] 2 by 3; twins are alike, turned as drawn",
    ],
    [part(0, { area: "?" }), 'parts[3].area: a picture asks one "?"; parts[0].area asks one too'],
    [
      variant(split, (s) => {
        delete (s.parts as unknown as Obj[])[0]!.area;
      }),
      'parts[3].area: the labels shown do not fix the "?"; show one more length or area',
    ],
    [
      {
        kind: "rects",
        frame: [16, 2],
        unit: "cm",
        parts: [
          { at: [0, 0, 1, 2], area: 1998 },
          { at: [1, 0, 15, 2], area: "?" },
        ],
        whole: { area: 2028 },
        facts: { widths: [999, ...Array(15).fill(1)], heights: [1, 1] },
      },
      "parts[0]: is drawn too small for its labels; give it more squares of the grid",
    ],
  );
  const fold = (change: Obj) => variant(sheet, (s) => Object.assign(s, change));
  const first = (change: Obj) =>
    variant(sheet, (s) => Object.assign((s.folds as unknown as Obj[])[0]!, change));
  cases.push(
    [fold({ parts: [] }), "parts: a folded sheet has no parts; give folds or parts, not both"],
    [fold({ frame: 3 }), "frame: the sheet, [w, h], its squares across and down, as [8, 3]"],
    [fold({ frame: [1, 2] }), "frame[0]: must be from 2 to 16"],
    [fold({ folds: [] }), "folds: must hold at least 1"],
    [fold({ folds: [1] }), 'folds[0]: must be a fold, as {"edge": "right", "depth": 2}'],
    [first({ at: 1 }), "folds[0].at: not a member of a fold"],
    [first({ edge: "middle" }), "folds[0].edge: must be one of left, right, top, bottom"],
    [
      fold({
        folds: [
          { edge: "right", depth: 1 },
          { edge: "top", depth: 1 },
        ],
        perimeters: [26, "?", null],
      }),
      "folds[1].edge: every fold is left or right, along one way",
    ],
    [first({ depth: 4 }), "folds[0].depth: must be from 1 to 3"],
    [
      fold({
        frame: [2, 2],
        marks: undefined,
        perimeters: undefined,
        folds: [
          { edge: "right", depth: 1 },
          { edge: "right", depth: 1 },
        ],
        facts: { widths: [1, 1], heights: [1, 1] },
      }),
      "folds[1]: the sheet is one square across by now, and folds no more",
    ],
    [
      fold({ back: "white" }),
      "back: must be a colour other than white, the colour of the back of the sheet",
    ],
    [
      fold({ perimeters: [26] }),
      "perimeters: one for each of the 2 stages, null for a stage that shows none",
    ],
    [fold({ perimeters: [26, 0] }), "perimeters[1]: must be from 1 to 99999"],
    [
      fold({ facts: { widths: [3, 2, 2, 3], heights: [2, 2] } }),
      "folds[0]: lays column 4 of the sheet on column 3, and facts.widths make them 3 and 2; a fold lays a square on one as wide",
    ],
    [fold({ perimeters: [26, 20] }), "perimeters[1]: shows 20, and the facts make it 22"],
    [
      fold({
        frame: [16, 12],
        marks: undefined,
        perimeters: undefined,
        folds: [
          { edge: "right", depth: 1 },
          { edge: "right", depth: 1 },
          { edge: "right", depth: 1 },
        ],
        facts: { widths: Array(16).fill(1), heights: Array(12).fill(1) },
      }),
      "folds: the stages are too many squares across to draw; use fewer squares or folds",
    ],
  );
  for (const [scene, problem] of cases) {
    const problems = refuse(JSON.parse(JSON.stringify(scene)));
    assert.equal(problems[0], problem, JSON.stringify(scene));
  }
  // A list of facts the wrong length says how many it wants, and the other list is not blamed.
  assert.deepEqual(
    refuse(variant(split, (s) => Object.assign(s.facts as unknown as Obj, { widths: [2] }))),
    [
      "facts.widths: must hold at least 2",
      "facts.widths: one for each column of the grid, 2 of them",
    ],
  );
});

const ru = new Tongue("ru");
const inRussian = (scene: Obj) => {
  assert.deepEqual(refuse(scene), []);
  return rects.describe(scene, ru);
};
/** beneath are the words a picture draws in Russian that hold a word. */
const beneath = (scene: Obj) =>
  drawnWords(render(scene, noto, { lang: "ru" }).svg).filter((w) => /[а-я]{4}/.test(w));

test("the words of rectangles in Russian say every part, square, mark, label and fold", () => {
  assert.equal(
    inRussian(split),
    "Прямоугольник, нарисованный не в масштабе, разрезан на 4 части. Линии разрезов образуют сетку из 2 столбцов и 2 рядов; она сохраняет порядок частей и места, где они касаются, но не их размеры; столбцы считаются слева, ряды — сверху. A — белый прямоугольник, столбец 1, ряд 1, площадь 6 квадратных сантиметров; B — белый прямоугольник, столбец 2, ряд 1, площадь 12 квадратных сантиметров; C — белый прямоугольник, столбец 1, ряд 2, площадь 10 квадратных сантиметров; D — белый прямоугольник, столбец 2, ряд 2, площадь «?».",
  );
  assert.equal(
    inRussian(figure),
    "Фигура из 2 частей, которые касаются сторонами, нарисована не в масштабе, контур жирный. Стороны частей образуют сетку из 2 столбцов и 2 рядов; она сохраняет порядок частей и места, где они касаются, но не их размеры; столбцы считаются слева, ряды — сверху. Белый квадрат, столбец 1, ряды 1 и 2; белый квадрат, столбец 2, ряд 2. У каждого квадрата на каждой стороне чёрточка: его стороны равны. Скобками отмечены длины: вдоль верхнего края ряда 1, столбец 1 — 6 сантиметров; вдоль правого края столбца 2, ряд 2 — 2 сантиметра. Внизу написано: периметр фигуры — «?».",
  );
  assert.equal(
    inRussian(floor),
    "Пол, на нём 2 полупрозрачных прямоугольника, которые могут лежать друг на друге; рисунок не в масштабе. Стороны прямоугольников и пола образуют сетку из 3 столбцов и 3 рядов; она сохраняет порядок частей и места, где они касаются, но не их размеры; столбцы считаются слева, ряды — сверху; пол занимает всю сетку. Синий прямоугольник, столбцы 1 и 2, ряды 1 и 2, площадь 16 квадратных метров; оранжевый прямоугольник, столбцы 2 и 3, ряды 2 и 3, площадь 16 квадратных метров. Внизу написано: площадь пола — 36 квадратных метров; площадь общей части, где прямоугольники лежат друг на друге, — «?»; непокрытая площадь пола — 8 квадратных метров.",
  );
  assert.equal(
    inRussian(sheet),
    "Лист бумаги, спереди белый, сзади серый, нарисован не в масштабе, на сетке 4 на 2 клетки, которая сохраняет порядок сгибов. Показаны 2 этапа слева направо, между соседними — стрелка. Этап 1: 4 на 2 клетки; столбцы слева направо: 4 белых; периметр 26 сантиметров. Пунктирная линия на расстоянии 1 столбца от правого края: по ней правую часть загибают поверх остального листа. Этап 2: 3 на 2 клетки; столбцы слева направо: 2 белых, 1 серый; периметр «?». Скобкой отмечена длина на первом этапе: вдоль верхнего края ряда 1, столбец 4 — 2 сантиметра.",
  );
  const down: Obj = {
    kind: "rects",
    frame: [2, 4],
    back: "blue",
    folds: [
      { edge: "top", depth: 1 },
      { edge: "bottom", depth: 1 },
    ],
    facts: { widths: [1, 1], heights: [1, 1, 1, 1] },
  };
  assert.match(
    inRussian(down),
    /Этап 1: 2 на 4 клетки; ряды сверху вниз: 4 белых\. Пунктирная линия на расстоянии 1 ряда от верхнего края: по ней верхнюю часть загибают .* от нижнего края: по ней нижнюю часть загибают/,
  );
  const lone: Obj = {
    kind: "rects",
    parts: [{ at: [0, 0, 1, 1], square: true, area: 9, perimeter: "?" }],
    marks: [{ from: [0, 1], to: [1, 1], length: 3 }],
    facts: { widths: [3], heights: [3] },
  };
  assert.match(
    inRussian(lone),
    /^Один квадрат, нарисован не в масштабе, .* Белый квадрат, площадь 9, периметр «\?»\. У квадрата на каждой стороне чёрточка: его стороны равны\. Скобкой отмечена длина: вдоль нижней стороны — 3\.$/,
  );
});

test("a picture in Russian writes its units and the lines beneath it in Russian, where the English stand", () => {
  assert.deepEqual(beneath(floor), [
    "Площадь пола: 36 м²",
    "Площадь общей части: ? м²",
    "Непокрытая площадь пола: 8 м²",
  ]);
  assert.deepEqual(beneath(figure), ["Периметр фигуры: ?"]);
  const drawn = drawnWords(render(split, noto, { lang: "ru" }).svg);
  assert.ok(drawn.includes("6 см²") && drawn.includes("? см²"), drawn.join(" "));
  assert.ok(drawnWords(render(sheet, noto, { lang: "ru" }).svg).includes("P = 26 см"));
  const covered = examples("rects")[11] as Obj;
  assert.deepEqual(beneath(covered), ["Все 3 квадрата одинаковы.", "Покрытая площадь: ? см²"]);
  const three = variant(floor, (s) => {
    (s.parts as unknown as Obj[]).push({ at: [0, 2, 1, 1], fill: "red" });
    Object.assign(s, { whole: { overlap: 4 } });
  });
  assert.deepEqual(beneath(three), ["Площадь общих частей: 4 м²"]);
  assert.match(inRussian(three), /площадь общих частей, где прямоугольники лежат друг на друге/);
});

test("base says what the parts lie on, in the picture and in the words", () => {
  const forms = {
    floor: ["on", "Пол, на нём", "пола", "его"],
    wall: ["on", "Стена, на ней", "стены", "её"],
    garden: ["in", "Сад, в нём", "сада", "его"],
    yard: ["in", "Двор, в нём", "двора", "его"],
    field: ["on", "Поле, на нём", "поля", "его"],
    board: ["on", "Доска, на ней", "доски", "её"],
    sheet: ["on", "Лист, на нём", "листа", "его"],
    stage: ["on", "Сцена, на ней", "сцены", "её"],
  } as const;
  assert.deepEqual(Object.keys(forms), [...bases]);
  const two: Obj = {
    kind: "rects",
    frame: [6, 6],
    overlap: true,
    parts: [{ at: [0, 1, 6, 1] }, { at: [2, 0, 1, 6] }],
    marks: [
      { from: [0, 6], to: [2, 6], length: 2 },
      { from: [2, 6], to: [3, 6], length: 1 },
      { from: [3, 6], to: [6, 6], length: 3 },
      { from: [0, 1], to: [0, 2], length: 1 },
    ],
    whole: { square: true, area: 36, bare: "?" },
    facts: { widths: [1, 1, 1, 1, 1, 1], heights: [1, 1, 1, 1, 1, 1] },
  };
  const one = variant(two, (s) => (s.parts as unknown as Obj[]).pop());
  for (const [base, [where, opens, of, its]] of Object.entries(forms)) {
    const scene = { ...two, base };
    assert.deepEqual(drawnWords(render(scene, noto).svg).slice(-3), [
      `The ${base} is a square.`,
      `Area of the ${base}: 36`,
      `Bare area of the ${base}: ?`,
    ]);
    assert.deepEqual(beneath(scene), [
      `${opens.split(",")[0]} — квадрат.`,
      `Площадь ${of}: 36`,
      `Непокрытая площадь ${of}: ?`,
    ]);
    const said = rects.describe(scene);
    assert.ok(said.startsWith(`A ${base} with 2 see-through rectangles`), said);
    assert.ok(said.includes(`, ${where} the ${base}. Their sides and the ${base}'s make`), said);
    assert.ok(said.includes(`the bare area of the ${base} is "?"`), said);
    assert.ok(
      rects.describe({ ...one, base }).startsWith(`A ${base} with 1 rectangle ${where} it,`),
    );
    assert.ok(base === "floor" || !said.includes("floor"), said);
    const ru = inRussian(scene);
    assert.ok(ru.startsWith(`${opens} 2 полупрозрачных прямоугольника`), ru);
    assert.ok(ru.includes(`У ${of} на каждой стороне чёрточка: ${its} стороны равны.`), ru);
    assert.ok(ru.includes(`непокрытая площадь ${of} — «?»`), ru);
    assert.ok(inRussian({ ...one, base }).startsWith(`${opens} 1 прямоугольник;`));
  }
  // Left out, it is a floor, to the byte.
  assert.deepEqual(render({ ...two, base: "floor" }, noto), render(two, noto));
  assert.match(refuse({ ...two, base: "sky" })[0]!, /^base: must be one of floor, wall, garden/);
  const lies = "base: names what parts lie on; give overlap: true and a frame";
  assert.deepEqual(refuse({ ...split, base: "wall" }), [lies]);
});

test("identical parts are said in Russian by name, as all of them, or by their fill", () => {
  const four = (parts: object[]): Obj => ({
    kind: "rects",
    frame: [2, 2],
    parts: (
      [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ] as const
    ).map(([x, y], i) => ({
      at: [x, y, 1, 1],
      ...parts[i],
    })),
    facts: { widths: [2, 2], heights: [3, 3] },
  });
  const a = { twin: "a" };
  const says = (parts: object[], words: string) => {
    assert.deepEqual(beneath(four(parts)), [words]);
    const start = `${words[0]!.toLowerCase()}${words.slice(1)}`;
    assert.ok(
      inRussian(four(parts)).endsWith(`Внизу написано: ${/^[A-Z]/.test(words) ? words : start}`),
    );
  };
  says([{ ...a, name: "A" }, {}, {}, { ...a, name: "D" }], "A и D одинаковы.");
  says([a, a, a, a], "Все 4 прямоугольника одинаковы.");
  const green = { ...a, fill: "green" };
  says([green, {}, {}, green], "Оба зелёных прямоугольника одинаковы.");
  says([green, green, {}, green], "3 зелёных прямоугольника одинаковы.");
  // The longest line there is keeps the picture's width.
  const row: Obj = {
    kind: "rects",
    frame: [12, 1],
    parts: Array.from({ length: 12 }, (_, i) => ({
      at: [i, 0, 1, 1],
      twin: "a",
      name: "ABCDEFGHIJKL"[i],
    })),
    facts: { widths: Array(12).fill(2), heights: [3] },
  };
  assert.ok(render(row, noto, { lang: "ru" }).width <= 640);
});

test("every example of rectangles has its words in Russian, in its text and in its picture", () => {
  for (const [i, scene] of examples("rects").entries()) {
    const drawn = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(drawn.alt), [], `example ${i}`);
    assert.deepEqual(latin(drawnWords(drawn.svg).join(" ")), [], `example ${i}`);
    assert.ok(drawn.width <= 650, `example ${i}`);
    const lines = (svg: string) => svg.split("<text").length;
    assert.equal(lines(drawn.svg), lines(render(scene, noto).svg), `example ${i}`);
  }
});

/** Four strips that make a square, and a carpet on a floor. */
const squareWhole: Obj = {
  kind: "rects",
  frame: [4, 4],
  unit: "cm",
  parts: [0, 1, 2, 3].map((y) => ({ at: [0, y, 4, 1], twin: "a", fill: "yellow" })),
  whole: { square: true },
  facts: { widths: [6, 6, 6, 6], heights: [6, 6, 6, 6] },
};
const room: Obj = {
  kind: "rects",
  frame: [5, 5],
  overlap: true,
  unit: "m",
  parts: [{ at: [1, 1, 3, 2] }],
  whole: { covered: 12 },
  facts: { widths: [1, 1, 1, 1, 1], heights: [1, 2, 2, 1, 1] },
};

/** ends are where the ticks of a picture begin, one for each tick. */
const ends = (svg: string) =>
  [...svg.matchAll(/<path d="([^"]*)"[^>]*class="tick"/g)].map((m) =>
    [...m[1]!.matchAll(/M([\d.-]+) ([\d.-]+)/g)].map((p) => [Number(p[1]), Number(p[2])]),
  );

test("a square whole has a tick on each side, clear of its cuts, and is said beneath", () => {
  const { svg } = paint(squareWhole);
  assert.equal(drawn(svg, "tick"), 1);
  assert.ok(drawnWords(svg).includes("The whole is a square."));
  const [left, top, side] = [
    ...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g),
  ][0]!
    .slice(1)
    .map(Number) as [number, number, number];
  // Across the top and the bottom at the middle; beside the cut at the middle of the left and right.
  assert.deepEqual(ends(svg)[0], [
    [left + side / 2, top - 6],
    [left - 6, top + (side * 3) / 8],
    [left + side / 2, top + side - 6],
    [left + side - 6, top + (side * 3) / 8],
  ]);
  assert.match(
    rects.describe(squareWhole),
    /Written beneath: all 4 rectangles are identical and the whole rectangle is a square\.$/,
  );
  assert.match(
    rects.describe(squareWhole),
    /The whole rectangle has a tick on each side, to show its sides are equal\./,
  );
  const ru = new Tongue("ru");
  assert.match(
    rects.describe(squareWhole, ru),
    /У всей фигуры на каждой стороне чёрточка: её стороны равны\. Внизу написано: все 4 прямоугольника одинаковы; вся фигура — квадрат\.$/,
  );
  const words = drawnWords(render(squareWhole, noto, { lang: "ru" }).svg);
  assert.ok(words.includes("Вся фигура — квадрат."));
});

test("a square whole that holds square parts has two ticks where their one stands clear", () => {
  const nine: Obj = {
    kind: "rects",
    frame: [3, 3],
    parts: [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => ({ at: [x, y, 1, 1], square: true }))),
    whole: { square: true },
    facts: { widths: [2, 2, 2], heights: [2, 2, 2] },
  };
  const { svg } = paint(nine);
  const all = ends(svg);
  assert.deepEqual(
    all.map((x) => x.length),
    [...Array(9).fill(4), 8],
  );
  const top = Math.min(...all[9]!.map((p) => p[1]!));
  const xs = (i: number) => all[i]!.filter((p) => p[1] === top).map((p) => p[0]!);
  const near = xs(9).flatMap((x) => [0, 1, 2].flatMap((i) => xs(i).map((y) => Math.abs(x - y))));
  assert.ok(Math.min(...near) > 6, String(Math.min(...near)));
  assert.match(rects.describe(nine), /The whole rectangle has two ticks on each side/);
  assert.match(
    rects.describe(nine, new Tongue("ru")),
    /У всей фигуры на каждой стороне две чёрточки: её стороны равны\./,
  );
});

test("a floor with one part on it says so, in English and in Russian", () => {
  assert.equal(drawn(paint(room).svg, "part"), 1);
  assert.equal(
    rects.describe(room),
    "A floor with 1 rectangle on it, not drawn to scale. The sides of the rectangle and of the floor make a grid of 3 columns and 3 rows, which keeps their order and where they touch, not their sizes; columns are counted from the left and rows from the top; the floor covers the whole grid. A blue rectangle at column 2, row 2. Written beneath: the area the rectangle covers is 12 square metres.",
  );
  assert.equal(
    rects.describe(room, new Tongue("ru")),
    "Пол, на нём 1 прямоугольник; рисунок не в масштабе. Стороны прямоугольника и пола образуют сетку из 3 столбцов и 3 рядов; она сохраняет порядок частей и места, где они касаются, но не их размеры; столбцы считаются слева, ряды — сверху; пол занимает всю сетку. Синий прямоугольник, столбец 2, ряд 2. Внизу написано: площадь, покрытая прямоугольником, — 12 квадратных метров.",
  );
  const square = {
    ...room,
    whole: { square: true },
    facts: { widths: [1, 1, 1, 1, 1], heights: [1, 1, 1, 1, 1] },
  };
  assert.ok(drawnWords(paint(square).svg).includes("The floor is a square."));
  assert.match(
    rects.describe(square),
    /The floor has a tick on each side.* the floor is a square\.$/,
  );
  assert.match(rects.describe(square, new Tongue("ru")), /У пола на каждой.* пол — квадрат\.$/);
  assert.ok(drawnWords(render(square, noto, { lang: "ru" }).svg).includes("Пол — квадрат."));
});

test("a square whole and one part on a floor refuse with their path", () => {
  const cases: [Obj, (s: Obj) => void, string][] = [
    [
      squareWhole,
      (s) => Object.assign(s, { whole: { square: false } }),
      "whole.square: must be true, or left out",
    ],
    [
      squareWhole,
      (s) => Object.assign(s.facts as Obj, { widths: [6, 6, 6, 5] }),
      "whole.square: the facts make it 23 by 24, no square",
    ],
    [
      squareWhole,
      (s) =>
        Object.assign(s, { frame: [4, 5], parts: [...(s.parts as Obj[]), { at: [0, 4, 4, 1] }] }),
      "whole.square: is drawn 4 by 5 squares of the grid; a square is drawn as many across as down",
    ],
    [
      squareWhole,
      (s) => {
        s.frame = undefined;
      },
      "whole.square: is said of the frame, a rectangle or a floor; give a frame",
    ],
    [
      room,
      (s) => Object.assign(s, { whole: { overlap: 3 } }),
      "whole.overlap: is where parts lie over one another, and there is one part",
    ],
    [
      room,
      (s) => Object.assign(s, { parts: [{ at: [0, 0, 5, 5] }] }),
      "parts[0].at: covers the whole floor; one part leaves some of the floor bare",
    ],
    [
      room,
      (s) => {
        s.frame = undefined;
      },
      "parts: must hold at least 2",
    ],
    [
      room,
      (s) => {
        s.overlap = undefined;
      },
      "parts: must hold at least 2",
    ],
  ];
  for (const [base, change, problem] of cases) {
    const s = structuredClone(base);
    change(s);
    assert.equal(refuse(s)[0], problem);
  }
});

test("the ticks beside an area that fills its square stand lower, in every square, and off the whole's", () => {
  const four = (area: number, more: Obj = {}): Obj => ({
    kind: "rects",
    unit: "cm",
    frame: [2, 2],
    parts: [0, 1].flatMap((y) =>
      [0, 1].map((x) => ({ at: [x, y, 1, 1], square: true, ...(x + y === 0 ? { area } : {}) })),
    ),
    facts: { widths: Array(2).fill(Math.sqrt(area)), heights: Array(2).fill(Math.sqrt(area)) },
    ...more,
  });
  // Where each tick of the sides stands down the picture, in sides of a square.
  const down = (scene: Obj) => {
    const { svg } = paint(scene);
    const frame = /class="outline"/.test(svg)
      ? /<rect x="[\d.]+" y="([\d.]+)" width="([\d.]+)"/.exec(svg)!
      : [];
    const [top, side] = [Number(frame[1]), Number(frame[2])];
    const flat = [...svg.matchAll(/<path d="([^"]*)"[^>]*class="tick"/g)].map((m) =>
      [...m[1]!.matchAll(/M[\d.-]+ ([\d.-]+)L[\d.-]+ ([\d.-]+)/g)].flatMap((p) =>
        p[1] === p[2] ? [Math.round(((Number(p[1]) - top) / side) * 100) / 100] : [],
      ),
    );
    return flat.map((ys) => [...new Set(ys)]);
  };
  assert.deepEqual(down(four(4)), [[0.5], [0.5], [1.5], [1.5]]);
  assert.deepEqual(down(four(36)), [[0.75], [0.75], [1.75], [1.75]]);
  // The two ticks of a square whole keep clear of the number too, and of the parts' own.
  const whole = down(four(36, { whole: { square: true } }));
  assert.deepEqual(whole.slice(0, 4), [[0.75], [0.75], [1.75], [1.75]]);
  assert.deepEqual(whole[4], [1.47, 1.53]);
});

/** A square of side 4 beside two of side 2, with the ticks given to the large one. */
const sized = (ticks?: number, more: Obj = {}): Obj => ({
  kind: "rects",
  parts: [
    { at: [0, 0, 4, 4], name: "A", square: true, area: 64, ...(ticks && { ticks }) },
    { at: [4, 0, 2, 2], name: "B", square: true, ...more },
    { at: [4, 2, 2, 2], name: "C", square: true },
  ],
  unit: "cm",
  facts: { widths: [2, 2, 2, 2, 2, 2], heights: [2, 2, 2, 2] },
});
const ticksIn = (svg: string): number[] =>
  [...svg.matchAll(/<path d="([^"]+)"[^>]*class="tick"/g)].map((m) => m[1]!.split("M").length - 1);

test("squares of different sizes may have different numbers of ticks", () => {
  assert.deepEqual(ticksIn(paint(sized()).svg), [4, 4, 4]);
  assert.deepEqual(ticksIn(paint(sized(2)).svg), [8, 4, 4]);
  assert.match(
    rects.describe(sized(2)),
    /two ticks on each side.* a tick on each side.*The ticks show that the sides of a square are equal, and squares with as many ticks on a side are equal too\./,
  );
  assert.match(
    rects.describe(sized(2), new Tongue("ru")),
    /на каждой стороне две чёрточки.* квадраты с одинаковым числом чёрточек на стороне равны\./,
  );
  // A square whole keeps one tick more than any of its parts.
  const whole = {
    kind: "rects",
    frame: [6, 6],
    parts: [
      { at: [0, 0, 4, 4], square: true, ticks: 2 },
      { at: [4, 0, 2, 2], square: true },
      { at: [4, 2, 2, 2], square: true },
      { at: [0, 4, 6, 2] },
    ],
    whole: { square: true },
    facts: { widths: [1, 1, 1, 1, 1, 1], heights: [1, 1, 1, 1, 1, 1] },
  };
  assert.match(paint(whole).svg, /class="/);
  assert.match(rects.describe(whole), /The whole rectangle has three ticks on each side/);
  assert.match(
    rects.describe(whole, new Tongue("ru")),
    /У всей фигуры на каждой стороне три чёрточки/,
  );
});

test("the ticks of the squares agree with the facts", () => {
  assert.deepEqual(refuse(sized(2, { ticks: 2 })), [
    "parts[1].ticks: as many as on parts[0], and the facts make the two squares different",
    "parts[2].ticks: not as many as on parts[1], and the facts make the two squares equal",
  ]);
  assert.deepEqual(refuse(sized(1)), [
    "parts[1].ticks: as many as on parts[0], and the facts make the two squares different",
    "parts[2].ticks: as many as on parts[0], and the facts make the two squares different",
  ]);
  assert.match(refuse(sized(4))[0]!, /^parts\[0\]\.ticks: must be from 1 to 3/);
  assert.deepEqual(refuse(sized(undefined, { square: undefined, ticks: 1 })).slice(0, 1), [
    "parts[1].ticks: are on the sides of a square part",
  ]);
});

test("squares with as many ticks are equal for the solver too", () => {
  const apart = (ticks: object): Obj => ({
    kind: "rects",
    parts: [
      { at: [0, 0, 2, 2], square: true, area: 9, ...ticks },
      { at: [2, 0, 1, 1], name: "M" },
      { at: [3, 0, 2, 2], name: "N", square: true, area: "?", ...ticks },
    ],
    facts: { widths: [1, 2, 1, 1, 2], heights: [1, 2] },
  });
  const { model, parts } = rectsOf(apart({ ticks: 2 }) as unknown as RectsScene);
  const told =
    model.equations.length - rectsOf(apart({}) as unknown as RectsScene).model.equations.length;
  assert.equal(told, 1);
  assert.equal(parts.length, 3);
});

test("a figure of one part is said as the rectangle it is, and a mark by the side it is along", () => {
  const lone = (part: Obj, more: Obj = {}): Obj => ({
    kind: "rects",
    parts: [{ at: [0, 0, 6, 2], ...part }],
    unit: "cm",
    facts: { widths: [1, 1, 1, 2, 1, 1], heights: [1, 2] },
    ...more,
  });
  const side = (from: number[], to: number[]) =>
    lone({}, { marks: [{ from, to, length: from[1] === to[1] ? 7 : 3 }] });
  const ru = new Tongue("ru");
  for (const [from, to, en, russian] of [
    [[0, 0], [6, 0], "top", "верхней"],
    [[0, 2], [6, 2], "bottom", "нижней"],
    [[0, 0], [0, 2], "left", "левой"],
    [[6, 0], [6, 2], "right", "правой"],
  ] as const) {
    const scene = side([...from], [...to]);
    assert.deepEqual(refuse(scene), []);
    assert.match(
      rects.describe(scene),
      new RegExp(`^One rectangle, not drawn to scale.* along its ${en} side: `),
    );
    assert.match(
      rects.describe(scene, ru),
      new RegExp(`^Один прямоугольник, .* вдоль ${russian} стороны — `),
    );
  }
  // A mark along a piece of a side cuts the figure, and only then are its columns told.
  const cut = lone({ perimeter: 20 }, { marks: [{ from: [0, 0], to: [4, 0], length: 5 }] });
  assert.match(rects.describe(cut), /^One rectangle, .* The marks along its sides make a grid of /);
  assert.match(rects.describe(cut, ru), /Отметки на его сторонах образуют сетку из /);
  assert.doesNotMatch(rects.describe(side([0, 0], [6, 0])), /grid|parts/);
});

test("the ticks of squares of two sizes keep apart on the side they share", () => {
  const beside: Obj = {
    kind: "rects",
    parts: [
      { at: [0, 0, 6, 6], square: true, ticks: 2 },
      { at: [6, 0, 2, 2], square: true },
      { at: [6, 2, 2, 2], square: true },
      { at: [6, 4, 2, 2], square: true },
    ],
    facts: { widths: [1, 1, 1, 1, 1, 1, 1, 1], heights: [1, 1, 1, 1, 1, 1] },
  };
  const nested: Obj = {
    kind: "rects",
    parts: [
      { at: [0, 0, 3, 3], square: true, ticks: 2 },
      { at: [3, 0, 2, 2], square: true },
      { at: [3, 2, 1, 1], square: true, ticks: 3 },
      { at: [4, 2, 1, 1], square: true, ticks: 3 },
    ],
    facts: { widths: [1, 1, 1, 1, 1], heights: [1, 1, 1] },
  };
  // On a phone no one place suits these, so each square finds its own.
  const long: Obj = {
    kind: "rects",
    parts: [
      { at: [0, 0, 4, 4], square: true, ticks: 2 },
      { at: [4, 0, 2, 2], square: true },
      { at: [4, 2, 2, 2], square: true },
      { at: [6, 0, 6, 4] },
    ],
    facts: { widths: Array.from({ length: 12 }, () => 1), heights: [1, 1, 1, 1] },
  };
  for (const scene of [beside, nested, long])
    for (const sheet of ["wide", "phone"] as const) {
      // The ticks down the left and the right of every square, a group for each side.
      const groups = ends(render(scene, noto, { sheet }).svg).flatMap((marks) => {
        const at = new Map<number, number[]>();
        for (const [x, y] of marks) at.set(x!, [...(at.get(x!) ?? []), y!]);
        return [...at].flatMap(([x, ys]) => {
          const near = ys.every((y) => Math.abs(y - ys[0]!) <= 10);
          return near ? [{ x, ys: ys.sort((a, b) => a - b) }] : [];
        });
      });
      assert.equal(groups.length, scene === long ? 6 : 8);
      for (const a of groups)
        for (const b of groups)
          if (a.x === b.x && a.ys.join() !== b.ys.join())
            assert.ok(
              a.ys.every((y) => b.ys.every((z) => Math.abs(y - z) >= 9)),
              `${sheet}: ${a.ys} and ${b.ys}`,
            );
    }
});
