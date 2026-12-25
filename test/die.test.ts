import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { die } from "../src/kinds/die.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function check(scene: Obj): string[] {
  const problems: string[] = [];
  die.check(scene, problems);
  return problems;
}

function draw(scene: Obj): string {
  assert.deepEqual(check(scene), []);
  const pen = new Pen();
  const { width } = die.draw(scene, pen);
  assert.ok(width <= 640, `width ${width}`);
  return pen.markup();
}

const pips = (svg: string) => svg.split("<circle").length - 1;

test("a die shows exactly the pips of its three faces", () => {
  for (const [top, front, right] of [
    [1, 2, 3],
    [6, 4, 5],
    [2, 4, 6],
    [5, 1, 3],
  ]) {
    const scene = { kind: "die", standard: true, dice: [{ top, front, right }] };
    assert.equal(pips(draw(scene)), top! + front! + right!);
    assert.equal(
      die.describe(scene),
      `A die showing ${top} dot${top === 1 ? "" : "s"} on top, ${front} dots on the front and ${right} dots on the right. Every die is a standard die: opposite faces add up to 7.`.replace(
        "1 dots",
        "1 dot",
      ),
    );
  }
});

test("flat faces show their pips, and a question mark shows none", () => {
  const scene = {
    kind: "die",
    arrows: true,
    dice: [{ face: 1 }, { face: 2 }, { face: 3 }, { face: "?" }, { face: 5 }, { face: 6 }],
  };
  const svg = draw(scene);
  assert.equal(pips(svg), 17);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  assert.match(
    die.describe(scene),
    /^6 dice in a row, an arrow from each to the next\. Die 1: one face, flat, with 1 dot\./,
  );
  const view = { kind: "die", dice: [{ top: "?", front: 4, right: 5 }] };
  assert.equal(pips(draw(view)), 9);
});

test("one die rolling shows views that one standard die can show", () => {
  const scene = {
    kind: "die",
    standard: true,
    same: true,
    arrows: true,
    dice: [
      { top: 1, front: 2, right: 3 },
      { top: 4, front: 2, right: 1 },
      { top: "?", front: 2, right: 4 },
    ],
  };
  assert.deepEqual(check(scene), []);
  assert.match(die.describe(scene), /All the pictures show one and the same die\./);
});

test("a standard die is the real one: of the views that keep opposite faces apart, half are mirrored", () => {
  // The real die, turned every way: from 1 on top, 2 in front and 3 on the right, a quarter turn
  // about the upright axis and one about the axis from left to right reach all of its views.
  const seen = new Set<string>();
  const walk = (top: number, front: number, right: number) => {
    const view = `${top}${front}${right}`;
    if (seen.has(view)) return;
    seen.add(view);
    walk(top, right, 7 - front);
    walk(front, 7 - top, right);
  };
  walk(1, 2, 3);
  assert.equal(seen.size, 24);
  let refused = 0;
  for (const top of [1, 2, 3, 4, 5, 6])
    for (const front of [1, 2, 3, 4, 5, 6])
      for (const right of [1, 2, 3, 4, 5, 6]) {
        if (new Set([top, front, right].map((v) => Math.min(v, 7 - v))).size < 3) continue;
        const scene = { kind: "die", standard: true, dice: [{ top, front, right }] };
        const view = `${top}${front}${right}`;
        assert.equal(check(scene).length === 0, seen.has(view), view);
        assert.deepEqual(check({ ...scene, standard: false }), [], view);
        if (!seen.has(view)) refused++;
      }
  assert.equal(refused, 24);
});

test("invalid dice are refused with their paths", () => {
  const cases: [Obj, string][] = [
    [{ kind: "die", dice: [{ top: 7, front: 2, right: 3 }] }, "dice[0].top: must be from 1 to 6"],
    [{ kind: "die", dice: [{ face: 0 }] }, "dice[0].face: must be from 1 to 6"],
    [
      { kind: "die", dice: [{ face: "six" }] },
      'dice[0].face: must be a number of pips from 1 to 6, or "?"',
    ],
    [
      { kind: "die", dice: [{ top: 1, front: 2 }] },
      'dice[0].right: must be a number of pips from 1 to 6, or "?"',
    ],
    [{ kind: "die", dice: [{ face: 1, top: 2 }] }, "dice[0].top: not a member of this kind"],
    [
      { kind: "die", dice: [{ top: 2, front: 2, right: 3 }] },
      "dice[0].front: 2 shows on the top too; a die has each of 1 to 6 once",
    ],
    [
      { kind: "die", standard: true, dice: [{ top: 1, front: 6, right: 3 }] },
      "dice[0].front: 1 and 6 are opposite faces of a standard die, they never show together",
    ],
    [
      { kind: "die", standard: true, dice: [{ top: 2, front: 3, right: 4 }] },
      "dice[0].right: 3 and 4 are opposite faces of a standard die, they never show together",
    ],
    [
      {
        kind: "die",
        same: true,
        dice: [
          { top: 1, front: 2, right: 3 },
          { top: 1, front: 3, right: 2 },
        ],
      },
      "dice[1]: no one die shows this view and the views before it; with same, every view is of one die",
    ],
    [
      {
        kind: "die",
        same: true,
        standard: true,
        dice: [
          { top: 1, front: 2, right: 3 },
          { top: 4, front: 2, right: 6 },
        ],
      },
      "dice[1]: the mirror image of a standard die, whose 1, 2 and 3 run anticlockwise round their corner; swap front and right",
    ],
    [
      { kind: "die", dice: Array.from({ length: 7 }, () => ({ face: 1 })) },
      "dice: must hold at most 6",
    ],
    [{ kind: "die", dice: [] }, "dice: must hold at least 1"],
    [{ kind: "die", standard: "yes", dice: [{ face: 1 }] }, "standard: must be true or false"],
    [
      { kind: "die", dice: [{ face: 1, label: "far too long" }] },
      "dice[0].label: at most 10 characters",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(check(scene).includes(problem), `${problem}\n got ${check(scene).join("\n")}`);
});

test("the examples pass the check and draw", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/die.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const scene of scenes) draw(scene);
});

/** spots reads the centres of the pips a picture draws, in order. */
const spots = (svg: string) =>
  [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);

test("a face turned 90 lies a quarter turn clockwise, and its words say how", () => {
  const flat = (face: number, turn?: number) =>
    spots(draw({ kind: "die", dice: [turn === undefined ? { face } : { face, turn }] }));
  // drawn on a face of 64 scaled into the picture: compare the shapes, not the pixels
  const shape = (at: number[][]) => {
    const [x0, y0] = at[0]!;
    return at.map(([x, y]) => [Math.sign(Math.round(x! - x0!)), Math.sign(Math.round(y! - y0!))]);
  };
  assert.deepEqual(shape(flat(2)), [
    [0, 0],
    [1, 1],
  ]);
  assert.deepEqual(shape(flat(2, 90)), [
    [0, 0],
    [-1, 1],
  ]);
  assert.deepEqual(shape(flat(2, 0)), shape(flat(2)));
  const six = flat(6, 90);
  assert.equal(six.length, 6);
  assert.equal(new Set(six.map(([, y]) => y)).size, 2, "two rows");
  assert.equal(new Set(flat(6).map(([x]) => x)).size, 2, "two columns");
  assert.equal(
    die.describe({
      kind: "die",
      dice: [{ face: 2, turn: 0 }, { face: 3, turn: 90 }, { face: 6, turn: 90 }, { face: 6 }],
    }),
    "4 dice in a row. Die 1: one face, flat, with 2 dots, in a line from the top-left corner to the bottom-right corner. Die 2: one face, flat, with 3 dots, in a line from the top-right corner to the bottom-left corner. Die 3: one face, flat, with 6 dots, in two rows of three. Die 4: one face, flat, with 6 dots.",
  );
  const view = {
    kind: "die",
    standard: true,
    dice: [{ top: 6, front: 3, right: 2, turns: { top: 0, front: 90, right: 0 } }],
  };
  assert.equal(pips(draw(view)), 11);
  assert.notDeepEqual(
    spots(draw(view)),
    spots(draw({ ...view, dice: [{ top: 6, front: 3, right: 2 }] })),
  );
  assert.equal(
    spots(draw({ ...view, dice: [{ top: 6, front: 3, right: 2, turns: { top: 0 } }] })).join(),
    spots(draw({ ...view, dice: [{ top: 6, front: 3, right: 2 }] })).join(),
  );
  assert.equal(
    die.describe(view),
    "A die showing 6 dots on top, in two lines of three from back to front; 3 dots on the front, in a line from the top-right corner to the bottom-left corner; and 2 dots on the right, in a line from the top-left corner to the bottom-right corner. Every die is a standard die: opposite faces add up to 7.",
  );
  assert.match(
    die.describe({ kind: "die", dice: [{ top: 2, front: 1, right: 6, turns: { top: 90 } }] }),
    /^A die showing 2 dots on top, in a line from the back-right corner to the front-left corner; 1 dot on the front; and 6 dots on the right\./,
  );
  assert.match(
    die.describe({ kind: "die", dice: [{ top: 6, front: 1, right: 2, turns: { top: 90 } }] }),
    /^A die showing 6 dots on top, in two lines of three from left to right;/,
  );
});

test("only 2, 3 and 6 turn, by 0 or 90", () => {
  assert.deepEqual(check({ kind: "die", dice: [{ face: 4, turn: 90 }] }), [
    "dice[0].turn: only the pips of 2, 3 and 6 lie one way or another; 4 pips look the same turned",
  ]);
  assert.deepEqual(check({ kind: "die", dice: [{ face: "?", turn: 0 }] }), [
    "dice[0].turn: a question mark has no pips to turn",
  ]);
  assert.deepEqual(check({ kind: "die", dice: [{ face: 2, turn: 180 }] }), [
    "dice[0].turn: must be 0 or 90, a quarter turn clockwise",
  ]);
  assert.deepEqual(check({ kind: "die", dice: [{ top: 1, front: 2, right: 3, turns: 90 }] }), [
    "dice[0].turns: must give a turn, 0 or 90, for any of top, front and right",
  ]);
  assert.deepEqual(
    check({
      kind: "die",
      dice: [{ top: 1, front: 2, right: 3, turns: { top: 90, back: 0, front: 45 } }],
    }),
    [
      "dice[0].turns.back: not a member of this kind",
      "dice[0].turns.top: only the pips of 2, 3 and 6 lie one way or another; 1 pip looks the same turned",
      "dice[0].turns.front: must be 0 or 90, a quarter turn clockwise",
    ],
  );
});

test("the words of dice in Russian count the dots of each face and say how they lie", () => {
  const ru = new Tongue("ru", { back: "сзади" });
  assert.equal(
    die.describe({ kind: "die", standard: true, dice: [{ top: 4, front: 5, right: 1 }] }, ru),
    "Кубик: сверху 4 точки, спереди 5 точек, справа 1 точка. Кубик обычный: на противоположных гранях вместе 7 точек.",
  );
  assert.equal(
    die.describe(
      {
        kind: "die",
        dice: [{ top: 2, front: 6, right: 3, turns: { top: 0, front: 90, right: 0 } }],
      },
      ru,
    ),
    "Кубик: сверху 2 точки, в линию из левого дальнего угла в правый ближний; спереди 6 точек, в 2 ряда по 3; справа 3 точки, в линию из левого верхнего угла в правый нижний.",
  );
  assert.equal(
    die.describe(
      {
        kind: "die",
        dice: [
          { top: 6, front: 3, right: 2, turns: { top: 90, front: 0, right: 90 } },
          { face: 6, turn: 0, label: "Ann" },
          { face: 2, turn: 90, label: "B" },
          { face: 6, turn: 90 },
          { face: "?", label: "back" },
        ],
        arrows: true,
        standard: true,
        same: true,
      },
      ru,
    ),
    "5 кубиков в ряд, от каждого стрелка к следующему. Кубик 1: сверху 6 точек, в 2 линии по 3, слева направо; спереди 3 точки, в линию из левого верхнего угла в правый нижний; справа 2 точки, в линию из правого верхнего угла в левый нижний. Энн: одна грань отдельно, на ней 6 точек, в 2 столбца по 3. Кубик B: одна грань отдельно, на ней 2 точки, в линию из правого верхнего угла в левый нижний. Кубик 4: одна грань отдельно, на ней 6 точек, в 2 ряда по 3. Сзади: одна грань отдельно, на ней знак вопроса. Все кубики обычные: на противоположных гранях вместе 7 точек. На всех картинках один и тот же кубик.",
  );
  assert.match(
    die.describe({ kind: "die", dice: [{ top: 6, front: 4, right: 5, turns: { top: 0 } }] }, ru),
    /^Кубик: сверху 6 точек, в 2 линии по 3, от дальнего края к ближнему; спереди 4 точки; справа 5 точек\.$/,
  );
});

test("every example of dice has its words in Russian, its labels drawn in Russian", () => {
  for (const [i, scene] of examples("die").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts: { bottom: "снизу" } });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const labelled = render(
    {
      kind: "die",
      dice: [
        { top: 1, front: 2, right: 3 },
        { face: "?", label: "back" },
      ],
    },
    noto,
    { lang: "ru", texts: { back: "сзади" } },
  );
  assert.deepEqual(drawnWords(labelled.svg), ["?", "сзади"]);
  assert.match(labelled.alt, / Сзади: одна грань отдельно, на ней знак вопроса\.$/);
});

const rolling = (...track: string[]) => ({
  kind: "die",
  standard: true,
  dice: [{ top: 4, front: 1, right: 5 }],
  track,
});

test("a track is drawn as squares joined on the table, an arrow to each, the die on the first", () => {
  const scene = rolling("right", "front", "front", "right", "right");
  const svg = draw(scene);
  assert.equal(svg.split('class="square"').length - 1, 6);
  assert.equal(svg.split('class="roll"').length - 1, 5);
  assert.equal(pips(svg), 10);
  assert.equal(
    die.describe(scene),
    "A die showing 4 dots on top, 1 dot on the front and 5 dots on the right. Every die is a standard die: opposite faces add up to 7. The die rolls over its edges from square to square: to the right, to the front, to the front, to the right, to the right.",
  );
  assert.equal(
    die.describe(rolling("left", "front", "front", "right", "back"), new Tongue("ru")),
    "Кубик: сверху 4 точки, спереди 1 точка, справа 5 точек. Кубик обычный: на противоположных гранях вместе 7 точек. Кубик перекатывается через рёбра с клетки на клетку: влево, к нам, к нам, вправо, от нас.",
  );
});

test("every track shows its squares' arrows clear of the die, within the picture, large on a phone too", () => {
  const ways = ["right", "left", "front", "back"];
  const tracks: string[][] = [];
  const grow = (track: string[]) => {
    if (track.length > 0) tracks.push(track);
    if (track.length < 4) for (const w of ways) grow([...track, w]);
  };
  grow([]);
  for (const w of ways) tracks.push(Array(8).fill(w));
  const points = (d: string) =>
    [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  let drawn = 0;
  for (const track of tracks) {
    const scene = rolling(...track);
    if (check(scene).length > 0) continue;
    drawn++;
    const pen = new Pen();
    const { width, height } = die.draw(scene, pen);
    const paths = (name: string) =>
      [...pen.markup().matchAll(/<path [^>]*>/g)]
        .map((m) => m[0])
        .filter((p) => p.includes(`class="${name}"`))
        .map((p) => points(/ d="([^"]*)"/.exec(p)![1]!));
    const squares = paths("square");
    const arrows = paths("roll");
    const at = track.join(" ");
    for (const [x, y] of [...squares, ...arrows].flat())
      assert.ok(x >= 12 - 0.1 && y >= 12 - 0.1 && x <= width - 11.9 && y <= height - 11.9, at);
    // The die is a hexagon about the back corner of its square, the first one's first point.
    const [cx, cy] = [squares[0]![0]![0], squares[0]![0]![1]];
    const edge = Math.hypot(squares[0]![1]![0] - cx, squares[0]![1]![1] - cy);
    const inDie = ([x, y]: readonly [number, number]) => {
      const [u, v] = [Math.abs(x - cx), Math.abs(y - cy)];
      return u < edge * Math.cos(Math.PI / 6) - 0.5 && v < edge - u / Math.sqrt(3) - 0.5;
    };
    for (const p of arrows.flat()) assert.ok(!inDie(p), `${at}: ${p}`);
    // No arrow comes near another one.
    arrows.forEach((a, i) => {
      for (const b of arrows.slice(0, i))
        for (const p of a)
          for (const q of b) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 4, at);
    });
    assert.ok(edge * Math.min(1, 358 / width) >= 28, at);
  }
  assert.ok(drawn > 80, String(drawn));
});

test("a track is refused for dice that do not roll, and for a square come to twice or hidden", () => {
  const right = rolling("right");
  assert.deepEqual(check({ ...right, track: [] }), ["track: must hold at least 1"]);
  assert.deepEqual(check(rolling(...Array(9).fill("right"))), ["track: must hold at most 8"]);
  assert.deepEqual(check(rolling("up")), ["track[0]: must be one of right, left, front, back"]);
  assert.deepEqual(check(rolling("right", "left")), [
    "track[1]: comes back to a square the die stood on already",
  ]);
  assert.deepEqual(check(rolling("front", "right", "back", "left")), [
    "track[3]: comes back to a square the die stood on already",
  ]);
  assert.deepEqual(check(rolling("back", "left")), [
    "track[1]: comes to the square behind and to the left of the first, which the die hides",
  ]);
  const { standard: _, ...plain } = right;
  assert.deepEqual(check(plain), [
    "standard: a die that rolls shows faces out of sight; make it standard",
  ]);
  assert.deepEqual(check({ ...right, same: true, arrows: true }), [
    "same: is for dice in a row, and one die rolls along a track; leave it out",
    "arrows: is for dice in a row, and one die rolls along a track; leave it out",
  ]);
  assert.deepEqual(check({ ...right, dice: [right.dice[0]!, { face: 1 }] }), [
    "dice: one die rolls along a track; give one alone",
  ]);
  assert.deepEqual(check({ ...right, dice: [{ face: 1 }] }), [
    "dice[0]: is a face laid flat; a die in view rolls",
  ]);
  assert.deepEqual(check({ ...right, dice: [{ top: 4, front: "?", right: 5, label: "A" }] }), [
    'dice[0].front: a die that rolls shows its dots, never "?"',
    "dice[0].label: would lie over the track; leave it out",
  ]);
  assert.deepEqual(check({ ...right, dice: [3] }), [
    "dice[0]: must be a die: top, front and right, or one face",
  ]);
});
