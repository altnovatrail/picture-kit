import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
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
  assert.deepEqual(refused(one, { ask: "edge" }), [
    "givens: give the volume or the surface, one of the two",
  ]);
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
