import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
import { blocksSolver } from "../src/solve/blocks.ts";
import { prove } from "../src/solve/index.ts";
import { drawnWords, texts } from "./uses.ts";

type Obj = Record<string, unknown>;
const ru = { lang: "ru", texts } as const;
const scene = (...cuboids: Obj[]) => ({ kind: "blocks", unit: "cm", cuboids });
const box = (size: number[], more: Obj = {}) => ({ size, ...more });
const answer = (s: unknown, question: Obj, givens?: Obj) => {
  const proof = prove("blocks", s, question, givens);
  return proof.proved ? proof.answer : proof;
};
const refused = (s: unknown, question: Obj, givens?: Obj) => {
  try {
    prove("blocks", s, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("a cuboid is one group of three faces with its lengths, or with none, and a mark where it asks", () => {
  const drawn = render(scene(box([50, 40, 30], { color: "blue" })), noto);
  assert.equal(drawn.svg.split('<g class="cuboid">').length - 1, 1);
  assert.deepEqual(drawnWords(drawn.svg), ["50 cm", "40 cm", "30 cm"]);
  const asked = render(scene(box([50, 40, 30], { ask: "depth" })), noto);
  assert.deepEqual(drawnWords(asked.svg), ["50 cm", "?", "30 cm"]);
  const bare = render(scene(box([5, 5, 5], { bare: true })), noto);
  assert.deepEqual(drawnWords(bare.svg), []);
  const plain = { kind: "blocks", cuboids: [box([7, 6, 5], { label: "Box" })] };
  assert.deepEqual(drawnWords(render(plain, noto, ru).svg), ["7", "6", "5", "Ящик"]);
  assert.ok(render(scene(box([1000, 900, 800])), noto).width <= 640);
});

test("the words say each cuboid's lengths, paint and question mark, and whether they share a scale", () => {
  assert.equal(
    describe(scene(box([3, 3, 3], { painted: true, color: "red" }))),
    "A red cube with edges of 3 centimetres, painted on all six faces.",
  );
  assert.equal(describe(scene(box([3, 3, 3])), ru), "Белый куб с ребром 3 сантиметра.");
  assert.equal(
    describe({ kind: "blocks", cuboids: [box([4, 2, 3], { ask: "width", color: "green" })] }),
    "A green block 2 deep and 3 high, with a question mark for its width.",
  );
  assert.equal(
    describe({ kind: "blocks", unit: "m", cuboids: [box([1, 2, 2], { color: "blue" })] }),
    "A blue block 1 metre wide, 2 metres deep and 2 metres high.",
  );
  assert.match(
    describe(scene(box([5, 4, 4]), box([4, 4, 4]))),
    /^2 blocks .* drawn to one scale\. /,
  );
  assert.match(describe(scene(box([5, 4, 4]), box([4, 4, 4])), ru), /, в одном масштабе\. /);
});

test("each wrong cuboid is refused with its path", () => {
  const one = (more: Obj) => check(scene(box([5, 4, 3], more)));
  assert.deepEqual(one({ color: "sky" }), ["cuboids[0].color: must be a colour"]);
  assert.deepEqual(one({ painted: true }), [
    "cuboids[0].painted: white paint does not show; give the cuboid a colour",
  ]);
  assert.deepEqual(one({ painted: 1 }).at(0), "cuboids[0].painted: must be true, or left out");
  assert.deepEqual(one({ bare: true }), [
    "cuboids[0].bare: only a cube stands with no lengths, as they would tell its shape",
  ]);
  assert.deepEqual(check(scene(box([5, 5, 5], { bare: true, ask: "width" }))), [
    "cuboids[0].ask: a cuboid with no lengths has no edge to ask of",
  ]);
  assert.match(one({ ask: "side" })[0]!, /^cuboids\[0\]\.ask: must be one of width, depth, height/);
  assert.match(one({ at: [0, 0, 0] })[0]!, /^cuboids\[0\]\.at: not a member of a cuboid/);
  assert.deepEqual(check({ kind: "blocks", cuboids: [3] }), [
    'cuboids[0]: must be a cuboid, as {"size": [40, 25, 10]}',
  ]);
  assert.match(check({ ...scene(box([5, 4, 3])), unit: "km" })[0]!, /^unit: must be one of mm/);
  assert.match(check({ ...scene(box([5, 4, 3])), blocks: [] })[0]!, /^scene\.blocks|^blocks/);
  assert.deepEqual(check(scene(box([5, 4, 1001]))), ["cuboids[0].size[2]: must be from 1 to 1000"]);
  assert.deepEqual(check(scene(box([1000, 4, 4]))), [
    "cuboids[0].size: it is too flat or too thin to draw; make its edges closer in length",
  ]);
  assert.deepEqual(
    check(scene(box([5, 4, 3], { ask: "width" }), box([5, 4, 3], { ask: "width" }))),
    ["cuboids: a picture shows one question mark at most, where its question asks"],
  );
  assert.deepEqual(check(scene(box([5, 4, 3], { label: "A" }), box([5, 4, 3], { label: "A" }))), [
    "cuboids[1].label: names another cuboid too",
  ]);
  const long = {
    A: "Очень длинное название коробки с книгами",
    B: "Ещё одно длинное название коробки",
  };
  const two = scene(box([5, 4, 3], { label: "A" }), box([5, 4, 3], { label: "B" }));
  assert.deepEqual(check(two), []);
  assert.deepEqual(check(two, { lang: "ru", texts: long }), [
    "cuboids: they do not fit side by side with their lengths; use fewer, closer in size",
  ]);
});

test("volume, surface and the asked edge come from the lengths, however long", () => {
  const two = scene(box([50, 40, 30], { label: "A" }), box([20, 20, 20], { label: "B" }));
  assert.deepEqual(answer(two, { ask: "volume" }), { number: 68000 });
  assert.deepEqual(answer(two, { ask: "volume", of: "B" }), { number: 8000 });
  assert.deepEqual(answer(two, { ask: "surface", of: 0 }), { number: 9400 });
  const tall = scene(box([12, 5, 9], { ask: "height" }));
  assert.deepEqual(answer(tall, { ask: "edge" }, { volume: 540 }), { number: 9 });
  assert.deepEqual(answer(tall, { ask: "edge" }, { surface: 426 }), { number: 9 });
  assert.deepEqual(prove("blocks", two, { ask: "volume" }).reads, ["cuboids[0]", "cuboids[1]"]);
});

test("a painted cuboid is sawn into cubes with a formula that agrees with counting them", () => {
  for (const along of [
    [1, 1, 1],
    [1, 2, 3],
    [4, 3, 2],
    [5, 1, 4],
    [3, 3, 3],
  ]) {
    const counts = Array.from({ length: 7 }, () => 0);
    for (let x = 0; x < along[0]!; x++)
      for (let y = 0; y < along[1]!; y++)
        for (let z = 0; z < along[2]!; z++) {
          const outer = [x, y, z].map((v, k) => Number(v === 0) + Number(v === along[k]! - 1));
          counts[outer.reduce((sum, v) => sum + v, 0)]!++;
        }
    const painted = scene(
      box(
        along.map((n) => 10 * n),
        { painted: true, color: "red" },
      ),
    );
    counts.forEach((number, faces) => {
      assert.deepEqual(
        answer(painted, { ask: "count-painted", faces }, { cube: 10 }),
        { number },
        `${along}: ${faces}`,
      );
    });
  }
});

test("a painted cube with no lengths is known by its small cubes, when one size fits them", () => {
  const cube = scene(box([5, 5, 5], { bare: true, painted: true, color: "green" }));
  const asks = (faces: number, known: Obj) =>
    answer(cube, { ask: "count-painted", faces }, { known });
  assert.deepEqual(asks(1, { faces: 0, count: 27 }), { number: 54 });
  assert.deepEqual(asks(0, { faces: 2, count: 24 }), { number: 8 });
  // Every cube of two or more along an edge has eight corners, so they tell no size.
  const open = asks(1, { faces: 3, count: 8 });
  assert.ok(
    "why" in open && open.why === "8 small cubes with 3 painted faces fit cubes of several sizes",
  );
  assert.deepEqual(open.candidates, [{ number: 0 }, { number: 6 }, { number: 24 }]);
  assert.deepEqual(
    refused(cube, { ask: "count-painted", faces: 1 }, { known: { faces: 0, count: 28 } }),
    ["givens.known: no cube has 28 small cubes with 0 painted faces"],
  );
  assert.deepEqual(refused(cube, { ask: "count-painted", faces: 1 }, {}), [
    'givens.known: must be a count of small cubes, as {"faces": 0, "count": 27}',
  ]);
  assert.deepEqual(refused(cube, { ask: "volume" }), [
    "cuboids[0]: volume reads all its lengths; leave bare out",
  ]);
});

test("equal cuboids fill another turned one way, or the count is refused", () => {
  const pack = (brick: number[], into: number[]) =>
    scene(box(into, { label: "Box" }), box(brick, { label: "Brick" }));
  const fit = { ask: "fit-count", of: "Brick", in: "Box" };
  for (const brick of [
    [5, 2, 4],
    [5, 4, 2],
    [2, 5, 4],
    [4, 5, 2],
    [2, 4, 5],
    [4, 2, 5],
  ])
    assert.deepEqual(answer(pack(brick, [35, 22, 24]), fit), { number: 462 }, `${brick}`);
  assert.match(refused(pack([5, 3, 4], [35, 22, 24]), fit)[0]!, /^question\.in: turned one way/);
  assert.deepEqual(refused(pack([5, 2, 4], [35, 22, 24]), { ...fit, in: "Brick" }), [
    "question.in: is the cuboid that fits; name the one it fits in",
  ]);
  assert.match(
    refused(pack([5, 2, 4], [35, 22, 24]), { ...fit, in: "Bag" })[0]!,
    /^question\.in: /,
  );
});

test("a question the lengths do not answer is refused with its path", () => {
  const two = scene(box([5, 4, 3]), box([5, 4, 4]));
  assert.deepEqual(refused(two, { ask: "surface" }), [
    "question.of: the scene has several cuboids; name one",
  ]);
  const one = scene(box([5, 4, 3], { ask: "height" }));
  assert.deepEqual(refused(one, { ask: "surface" }), [
    "cuboids[0]: surface reads all its lengths; leave ask out",
  ]);
  assert.deepEqual(refused(one, { ask: "volume" }), [
    "cuboids[0]: volume reads all its lengths; leave ask out",
  ]);
  assert.deepEqual(refused(one, { ask: "edge" }), ["givens: give one of volume, surface and as"]);
  assert.deepEqual(refused(one, { ask: "edge" }, { volume: 80 }), [
    "givens: they make the height 4, and it is drawn 3",
  ]);
  assert.deepEqual(refused(scene(box([5, 4, 3])), { ask: "edge" }, { volume: 60 }), [
    "cuboids: no edge shows a question mark; put ask on the one to find",
  ]);
  const painted = { ask: "count-painted", faces: 1 };
  assert.deepEqual(refused(scene(box([50, 40, 30])), painted, { cube: 10 }), [
    "cuboids[0].painted: count-painted reads a painted cuboid",
  ]);
  const red = scene(box([50, 40, 30], { painted: true, color: "red" }));
  assert.deepEqual(refused(red, painted, { cube: 20 }), [
    "givens.cube: 20 does not go into every edge, 50, 40, 30",
  ]);
  assert.match(refused(red, { ask: "view", from: "front" })[0]!, /^question\.ask: must be one of /);
  assert.ok(
    refused({ kind: "blocks", blocks: [{ at: [0, 0, 0] }] }, { ask: "edge" }, { volume: 3 })
      .length > 0,
  );
});

const drilled = (size: number[], through: string, hole: number[], more: Obj = {}) =>
  box(size, { hole: { through, size: hole }, color: "blue", ...more });

test("a hole is drawn on the face it opens in, with its lengths beside, and said in both languages", () => {
  const drawn = render(scene(drilled([10, 10, 10], "height", [4, 4])), noto);
  assert.equal(drawn.svg.split('<g class="hole">').length - 1, 1);
  assert.deepEqual(drawnWords(drawn.svg), ["10 cm", "10 cm", "10 cm", "4 cm × 4 cm"]);
  assert.equal(
    drawn.alt,
    "A blue cube with edges of 10 centimetres, with a hole right through its middle from top to bottom, 4 centimetres wide and 4 centimetres deep.",
  );
  assert.equal(
    describe(scene(drilled([12, 3, 9], "depth", [6, 4])), ru),
    "Синий брусок шириной 12 сантиметров, глубиной 3 сантиметра и высотой 9 сантиметров, в середине сквозное отверстие спереди назад, шириной 6 сантиметров и высотой 4 сантиметра.",
  );
  assert.match(
    describe(scene(drilled([12, 8, 9], "width", [6, 4]))),
    /from side to side, 6 centimetres deep and 4 centimetres high\.$/,
  );
  // The sheet shows through a hole shorter than its mouth is wide, and through no other.
  const parts = (s: unknown) => render(s, noto).svg.split('<g class="hole">')[1]!.split("</g>")[0]!;
  assert.match(parts(scene(drilled([30, 20, 5], "height", [12, 14]))), /fill="#ffffff"/);
  assert.doesNotMatch(parts(scene(drilled([30, 20, 14], "height", [12, 14]))), /fill="#ffffff"/);
  // Beside a larger one, a cuboid keeps its hole large enough to see.
  const two = scene(box([40, 40, 40]), drilled([10, 10, 10], "width", [2, 2]));
  assert.match(describe(two), /not drawn to one scale/);
  for (const sheet of ["wide", "narrow"] as const)
    assert.ok(render(two, noto, { ...ru, sheet }).width <= 640);
  // A phone's sheet widens rather than draw the 40 cm cube as small as the 10 cm one.
  for (const say of [{}, ru])
    for (const sheet of ["wide", "narrow"] as const) {
      const { svg, width } = render(two, noto, { ...say, sheet });
      const [large, small] = svg
        .split('<g class="cuboid">')
        .slice(1)
        .map((g) => {
          const xs = [...g.split("</g>")[0]!.matchAll(/[ML]\s*(-?[\d.]+)/g)].map((m) => +m[1]!);
          return Math.max(...xs) - Math.min(...xs);
        });
      assert.ok(large! > 1.2 * small!, `${sheet}: ${large} beside ${small}`);
      if (sheet === "narrow") assert.ok(width <= 594, `${width} px keeps the words 9 px high`);
    }
  // Two drawn apart, or one no width sets right, are drawn as before and never refused.
  for (const s of [
    scene(box([62, 74, 96]), box([9, 9, 9]), box([6, 6, 6])),
    scene(box([258, 258, 258]), box([39, 4, 26])),
  ])
    assert.ok(render(s, noto, { sheet: "narrow" }).width <= 640);
});

test("a hole that is no hole, or cannot be seen, is refused with its path", () => {
  const one = (hole: unknown, more: Obj = {}) => check(scene(box([10, 8, 6], { hole, ...more })));
  assert.deepEqual(one(4), [
    'cuboids[0].hole: must be a hole, as {"through": "height", "size": [4, 4]}',
  ]);
  assert.match(
    one({ through: "top", size: [4, 4] })[0]!,
    /^cuboids\[0\]\.hole\.through: must be one/,
  );
  assert.match(
    one({ through: "height", size: [4, 0] })[0]!,
    /^cuboids\[0\]\.hole\.size\[1\]: must/,
  );
  assert.match(one({ through: "height", size: [4, 4], at: 1 })[0]!, /^cuboids\[0\]\.hole\.at: not/);
  assert.deepEqual(one({ through: "width", size: [8, 6] }), [
    "cuboids[0].hole.size[0]: must be smaller than the depth, 8, which it runs along",
    "cuboids[0].hole.size[1]: must be smaller than the height, 6, which it runs along",
  ]);
  const thin =
    "cuboids[0].hole: it is too narrow to draw, or leaves too little beside it; make it nearer half the edges";
  assert.deepEqual(check(scene(drilled([100, 100, 100], "height", [1, 50]))), [thin]);
  assert.deepEqual(check(scene(drilled([100, 100, 100], "height", [50, 99]))), [thin]);
  const bare = box([5, 5, 5], { bare: true, hole: { through: "height", size: [2, 2] } });
  assert.deepEqual(check(scene(bare)), [
    "cuboids[0].hole: a cuboid with no lengths cannot tell those of its hole",
  ]);
});

test("volume takes a hole off, surface counts its walls, and no other question reads one", () => {
  const block = scene(drilled([10, 10, 10], "height", [4, 4]));
  assert.deepEqual(answer(block, { ask: "volume" }), { number: 840 });
  assert.deepEqual(answer(block, { ask: "surface" }), { number: 728 });
  // Counted cube by cube, for a hole each way.
  const size = [7, 5, 6];
  for (const [k, through] of ["width", "depth", "height"].entries()) {
    const over = [0, 1, 2].filter((i) => i !== k);
    const hole = over.map((i) => (size[i]! % 2 === 1 ? 3 : 2));
    const inside = (p: number[]) =>
      p.every((v, i) => v >= 0 && v < size[i]!) &&
      !over.every((i, j) => v2(p[i]!, size[i]!) < hole[j]!);
    // How far a cube lies from the middle, twice, tells whether the hole takes it.
    const v2 = (at: number, side: number) => Math.abs(2 * at + 1 - side);
    let [volume, surface] = [0, 0];
    for (let x = 0; x < size[0]!; x++)
      for (let y = 0; y < size[1]!; y++)
        for (let z = 0; z < size[2]!; z++) {
          if (!inside([x, y, z])) continue;
          volume++;
          for (const i of [0, 1, 2])
            for (const by of [-1, 1])
              if (!inside([x, y, z].map((v, j) => (i === j ? v + by : v)))) surface++;
        }
    const one = scene(drilled(size, through, hole));
    assert.deepEqual(answer(one, { ask: "volume" }), { number: volume }, through);
    assert.deepEqual(answer(one, { ask: "surface" }), { number: surface }, through);
  }
  const none = (ask: string) => `cuboids[0].hole: ${ask} reads a cuboid with no hole; leave it out`;
  const painted = scene(drilled([10, 10, 10], "height", [4, 4], { painted: true }));
  assert.deepEqual(refused(painted, { ask: "count-painted", faces: 1 }, { cube: 2 }), [
    none("count-painted"),
  ]);
  const asks = scene(drilled([10, 10, 10], "height", [4, 4], { ask: "width" }));
  assert.deepEqual(refused(asks, { ask: "edge" }, { volume: 1000 }), [none("edge")]);
  const pair = scene(drilled([10, 10, 10], "height", [4, 4]), box([2, 2, 2]));
  assert.deepEqual(refused(pair, { ask: "fit-count", of: 1, in: 0 }), [none("fit-count")]);
});

test("a painted cube with no lengths is as large as its small cubes tell", () => {
  const cube = scene(box([5, 5, 5], { bare: true, painted: true, color: "green" }));
  const side = (givens: Obj, want = "side") =>
    answer(cube, { ask: "side-from-painted", want }, givens);
  const known = { faces: 2, count: 168 };
  assert.deepEqual(side({ known }), { number: 16 });
  assert.deepEqual(side({ known }, "cubes"), { number: 4096 });
  assert.deepEqual(side({ alike: [0, 1] }), { number: 8 });
  assert.deepEqual(side({ alike: [1, 0] }, "cubes"), { number: 512 });
  assert.deepEqual(side({ known: { faces: 0, count: 998 ** 3 } }), { number: 1000 });
  for (const alike of [
    [0, 3],
    [1, 2],
  ])
    assert.deepEqual(side({ alike }), { number: 4 }, `${alike}`);
  const ask = { ask: "side-from-painted", want: "side" };
  for (const alike of [
    [0, 2],
    [1, 3],
    [2, 3],
  ])
    assert.deepEqual(refused(cube, ask, { alike }), [
      `givens.alike: no cube has as many small cubes with ${alike[0]} painted faces as with ${alike[1]}`,
    ]);
  const open = prove("blocks", cube, ask, { known: { faces: 3, count: 8 } });
  assert.ok(!open.proved && open.candidates.length === 10);
  assert.match(open.why, /fit cubes of several sizes: 2, 3, 4, .* and 989 more$/);
  assert.deepEqual(answer(cube, { ask: "count-painted", faces: 2 }, { alike: [0, 1] }), {
    number: 72,
  });
  assert.deepEqual(refused(cube, ask, { known: { faces: 2, count: 169 } }), [
    "givens.known: no cube has 169 small cubes with 2 painted faces",
  ]);
  assert.deepEqual(refused(cube, ask, { known, alike: [0, 1] }), [
    "givens: give one of known and alike",
  ]);
  assert.deepEqual(refused(cube, ask, { alike: [2, 2] }), [
    "givens.alike: names one number of painted faces twice; give two",
  ]);
  assert.deepEqual(refused(cube, ask, { alike: [0, 4] }), ["givens.alike[1]: must be from 0 to 3"]);
  assert.match(refused(cube, ask)[0]!, /^givens\.known: must be a count of small cubes/);
  assert.match(refused(cube, { ...ask, want: "edge" }, { known })[0]!, /^question\.want: must be/);
  assert.deepEqual(refused(scene(box([5, 5, 5])), ask, { known }), [
    "cuboids[0].painted: side-from-painted reads a painted cube",
    "cuboids[0].bare: its lengths tell its size; side-from-painted finds it",
  ]);
  assert.match(
    refused({ kind: "blocks", blocks: [{ at: [0, 0, 0] }] }, ask).join("\n"),
    /scene: side-from-painted reads cuboids measured by their edges/,
  );
});

test("a tray holds what its sheet folds into, whichever way it is laid", () => {
  const givens = { sheet: [30, 22], corner: 4 };
  const volume = { ask: "volume" };
  assert.deepEqual(answer(scene(box([22, 14, 4])), volume, givens), { number: 1232 });
  assert.deepEqual(answer(scene(box([14, 22, 4])), volume, givens), { number: 1232 });
  const two = scene(box([22, 14, 4], { label: "Tray" }), box([5, 5, 5]));
  assert.deepEqual(answer(two, { ...volume, of: "Tray" }, givens), { number: 1232 });
  assert.deepEqual(refused(two, volume, givens), [
    "question.of: the scene has several cuboids; name one",
  ]);
  assert.deepEqual(refused(two, { ...volume, of: "Bag" }, givens), [
    "question.of: none of cuboids is labelled Bag",
  ]);
  assert.deepEqual(refused(scene(box([22, 14, 5])), volume, givens), [
    "givens.sheet: folds into a tray 22 by 14 and 4 high, and cuboids[0] is 22 by 14 and 5 high",
  ]);
  assert.match(refused(scene(box([30, 22, 4])), volume, givens)[0]!, /^givens\.sheet: folds into/);
  assert.match(
    refused(scene(box([22, 14, 4])), volume, { sheet: [30, 22] })[0]!,
    /^givens\.corner/,
  );
  assert.match(refused(scene(box([22, 14, 4])), volume, { cube: 2 })[0]!, /^givens\.cube: not a/);
  assert.deepEqual(refused(scene(box([22, 14, 4])), volume, 3 as unknown as Obj), [
    "givens: must be an object",
  ]);
  assert.deepEqual(refused(scene(drilled([22, 14, 4], "height", [4, 4])), volume, givens), [
    "cuboids[0].hole: a sheet reads a cuboid with no hole; leave it out",
  ]);
});

test("a cuboid built from another keeps its volume, which gives the asked edge", () => {
  const cube = box([12, 12, 12], { label: "Cube" });
  const bar = (high: number) => box([24, 9, high], { label: "Bar", ask: "height" });
  const edge = { ask: "edge" };
  const proof = prove("blocks", scene(cube, bar(8)), edge, { as: "Cube" });
  assert.deepEqual(proof, {
    proved: true,
    answer: { number: 8 },
    reads: [
      "cuboids[1].size[0]",
      "cuboids[1].size[1]",
      "cuboids[1].label",
      "cuboids[1].ask",
      "cuboids[0]",
    ],
  });
  assert.deepEqual(refused(scene(cube, bar(9)), edge, { as: "Cube" }), [
    "givens: they make the height 8, and it is drawn 9",
  ]);
  assert.deepEqual(refused(scene(cube, bar(8)), edge, { as: "Bar" }), [
    "givens.as: is the cuboid with the question mark; name another",
  ]);
  assert.deepEqual(refused(scene(cube, bar(8)), edge, { as: "Bag" }), [
    "givens.as: none of cuboids is labelled Bag",
  ]);
  assert.deepEqual(refused(scene(cube, bar(8)), edge, { as: "Cube", volume: 1728 }), [
    "givens: give one of volume, surface and as",
  ]);
  assert.deepEqual(refused(scene(box([12, 12, 12], { bare: true }), bar(8)), edge, { as: 0 }), [
    "cuboids[0]: edge reads all its lengths; leave bare out",
  ]);
});

test("cubes fit a cuboid as often as they go whole along its edges, though room is left", () => {
  const pack = (brick: number[], into: number[]) => scene(box(into), box(brick));
  const fit = { ask: "fit-count", of: 1, in: 0 };
  assert.deepEqual(answer(pack([5, 5, 5], [23, 16, 11]), fit), { number: 24 });
  assert.deepEqual(answer(pack([5, 5, 5], [20, 15, 10]), fit), { number: 24 });
  assert.deepEqual(answer(pack([5, 5, 5], [5, 9, 9]), fit), { number: 1 });
  assert.deepEqual(refused(pack([5, 5, 5], [23, 16, 4]), fit), [
    "question.in: the cube is longer than one of its edges, so none fits",
  ]);
  assert.match(refused(pack([5, 5, 4], [23, 16, 11]), fit)[0]!, /^question\.in: turned one way/);
  // The most that the ruled box, searched square by square, takes.
  for (const [w, d, h] of [
    [5, 4, 3],
    [7, 5, 2],
    [3, 3, 3],
  ] as const) {
    const ruled = {
      kind: "blocks",
      box: [w, d, h],
      blocks: [{ at: [w + 4, 0, 0], size: [2, 2, 2], cubes: true }],
    };
    assert.deepEqual(
      answer(pack([2, 2, 2], [w, d, h]), fit),
      answer(ruled, { ask: "fit-count", of: 0 }),
      `${w} ${d} ${h}`,
    );
  }
});

test("a length that the picture hides is no fact and no read, and each one shown is", () => {
  const size = [12, 5, 9];
  for (const [k, ask] of ["width", "depth", "height"].entries()) {
    const s = scene(box(size, { ask }));
    const shown = [0, 1, 2].filter((i) => i !== k).map((i) => `cuboids[0].size[${i}]`);
    const { reads } = prove("blocks", s, { ask: "edge" }, { volume: 540 });
    assert.deepEqual(reads.toSorted(), blocksSolver.facts(s as never).toSorted());
    assert.deepEqual(
      reads.filter((r) => r.includes("size")),
      shown,
    );
    assert.ok(reads.includes("cuboids[0].ask"));
    // The words leave out just the length that no read names.
    const words = describe(s);
    const other = (i: number) =>
      describe(
        scene(
          box(
            size.map((v, j) => (j === i ? v + 1 : v)),
            { ask },
          ),
        ),
      );
    for (const i of [0, 1, 2]) assert.equal(other(i) === words, i === k, `${ask} ${i}`);
  }
  const bare = scene(box([4, 4, 4], { bare: true, painted: true, color: "red" }));
  const known = { faces: 1, count: 24 };
  for (const question of [
    { ask: "side-from-painted", want: "side" },
    { ask: "count-painted", faces: 2 },
  ]) {
    const { reads } = prove("blocks", bare, question, { known });
    assert.deepEqual(reads, blocksSolver.facts(bare as never));
    assert.deepEqual(
      reads.filter((r) => /size|\]$/.test(r)),
      [],
    );
  }
});

type P3 = [number, number, number];

/** ways is the shortest way over a box from point to point, near enough, along faces between places on the edges. */
function walked([w, d, h]: P3, from: P3, to: P3, step: number): number {
  const box = [w, d, h];
  const places: P3[] = [from, to];
  for (const k of [0, 1, 2])
    for (const a of [0, 1])
      for (const b of [0, 1])
        for (let i = 0; i <= box[k]! * step; i++) {
          const p = [0, 0, 0];
          p[k] = i / step;
          p[(k + 1) % 3] = a * box[(k + 1) % 3]!;
          p[(k + 2) % 3] = b * box[(k + 2) % 3]!;
          places.push(p as P3);
        }
  const faced = (p: P3, r: P3) => p.some((v, k) => v === r[k] && (v === 0 || v === box[k]));
  const far = places.map((_, i) => (i === 0 ? 0 : Number.POSITIVE_INFINITY));
  const open = new Set(places.keys());
  while (open.size > 0) {
    let at = -1;
    for (const i of open) if (at < 0 || far[i]! < far[at]!) at = i;
    open.delete(at);
    if (at === 1) break;
    for (const i of open)
      if (faced(places[at]!, places[i]!)) {
        const gap = Math.hypot(...places[at]!.map((v, k) => v - places[i]![k]!));
        far[i] = Math.min(far[i]!, far[at]! + gap);
      }
  }
  return far[1]!;
}

test("shortest-surface is the shortest of the straight lines over the faces laid flat", () => {
  const ask = { ask: "shortest-surface" };
  const way = (size: P3, from: P3, to: P3) => answer(scene(box(size)), ask, { from, to });
  assert.deepEqual(way([12, 5, 4], [0, 0, 0], [12, 5, 4]), { number: 15 });
  for (const size of [
    [3, 5, 15],
    [15, 3, 5],
    [5, 15, 3],
  ] as P3[])
    assert.deepEqual(way(size, [0, 0, 0], size), { number: 17 }, String(size));
  assert.deepEqual(way([12, 5, 4], [12, 0, 4], [0, 5, 0]), { number: 15 });
  // On one face the way is the line itself, and halves and decimals come out as they are.
  assert.deepEqual(way([12, 5, 4], [0, 0, 4], [12, 5, 4]), { number: 13 });
  assert.deepEqual(way([6, 4, 4], [1.5, 0, 0], [3, 2, 0]), { number: 2.5 });
  assert.deepEqual(way([6, 4, 4], [0.1, 0, 0], [0.4, 0.4, 0]), { number: 0.5 });
  // The well-known room: the way crosses five faces.
  assert.deepEqual(way([30, 12, 12], [0, 6, 1], [30, 6, 11]), { number: 40 });

  // Of many boxes and points, no way walked from edge to edge is shorter, and one is as short.
  let seed = 7;
  const next = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  for (let run = 0; run < 60; run++) {
    const size = [1 + next(3), 1 + next(3), 1 + next(3)] as P3;
    const point = () => {
      const p = size.map((v) => next(2 * v + 1) / 2) as P3;
      const k = next(3);
      p[k] = next(2) * size[k]!;
      return p;
    };
    const [from, to] = [point(), point()];
    if (String(from) === String(to)) continue;
    let square: number;
    try {
      const got = prove("blocks", scene(box(size)), ask, { from, to });
      assert.ok(got.proved && "number" in got.answer);
      square = got.answer.number ** 2;
    } catch (error) {
      square = Number(/shortest way is ([\d.]+),/.exec(String(error))![1]);
    }
    const near = walked(size, from, to, 8);
    const at = `${size}: ${from} to ${to}`;
    assert.ok(near >= Math.sqrt(square) - 1e-9, `${at}: ${near} is shorter than √${square}`);
    assert.ok(near <= Math.sqrt(square) + 0.03, `${at}: ${near} is longer than √${square}`);
  }
});

test("shortest-surface refuses points off the surface, a length with no root and a box not told", () => {
  const ask = { ask: "shortest-surface" };
  const plain = scene(box([12, 5, 4]));
  const ends = { from: [0, 0, 0], to: [12, 5, 4] };
  assert.deepEqual(refused(plain, ask, { from: [0, 0, 0], to: [12, 4, 4] }), [
    "givens: the square of the shortest way is 208, of no whole number or decimal",
  ]);
  assert.deepEqual(refused(plain, ask, { from: [1, 1, 1], to: [12, 5] }), [
    "givens.from: is inside the cuboid; give a point of its surface",
    "givens.to: must be [x, y, z], from 0 to 12, 5, 4 from the left, the back and the bottom, with at most two decimals",
  ]);
  for (const to of [[12, 5, 5], [12, -1, 4], [0.123, 0, 0], ["12", 5, 4], undefined])
    assert.match(refused(plain, ask, { from: [0, 0, 0], to })[0]!, /^givens\.to: must be/);
  assert.deepEqual(refused(plain, ask, { from: [0, 0, 0], to: [0, 0, 0] }), [
    "givens.to: is the point from; give two points",
  ]);
  assert.deepEqual(refused(plain, ask, { ...ends, by: 2 }), [
    "givens.by: not a member of the givens of shortest-surface",
  ]);
  assert.deepEqual(refused(scene(box([12, 5, 4], { ask: "height" })), ask, ends), [
    "cuboids[0]: shortest-surface reads all its lengths; leave ask out",
  ]);
  const holed = box([12, 5, 4], { hole: { through: "height", size: [4, 2] } });
  assert.deepEqual(refused(scene(holed), ask, ends), [
    "cuboids[0].hole: shortest-surface reads a cuboid with no hole; leave it out",
  ]);
  const two = scene(box([12, 5, 4], { label: "A" }), box([6, 5, 4], { label: "B" }));
  assert.deepEqual(refused(two, ask, ends), [
    "question.of: the scene has several cuboids; name one",
  ]);
  assert.deepEqual(answer(two, { ...ask, of: "A" }, ends), { number: 15 });
  assert.deepEqual(prove("blocks", plain, ask, ends).reads, ["cuboids[0]"]);
});
