import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import type { Kind } from "../src/kind.ts";
import { angles, clock } from "../src/kinds/clock.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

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

/** turns reads the angle each hand of a class is drawn at, in order. */
function turns(svg: string, hand: string): number[] {
  return [
    ...svg.matchAll(new RegExp(`transform="rotate\\(([-\\d.]+) [^"]*" class="${hand}"`, "g")),
  ].map((m) => Number(m[1]));
}

test("the hands follow the time, the hour hand moving between the hours", () => {
  const times: [string, number, number][] = [
    ["12:00", 0, 0],
    ["3:00", 90, 0],
    ["3:30", 105, 180],
    ["9:45", 292.5, 270],
    ["6:05", 182.5, 30],
    ["15:30", 105, 180],
    ["0:20", 10, 120],
    ["11:59", 359.5, 354],
  ];
  for (const [time, hour, minute] of times) {
    assert.deepEqual(angles(time), { hour, minute }, time);
    const { svg } = drawn(clock, { kind: "clock", clocks: [{ time }] });
    assert.deepEqual(turns(svg, "hour"), [hour], `${time}: hour hand`);
    assert.deepEqual(turns(svg, "minute"), [minute], `${time}: minute hand`);
  }
});

test("every clock has 60 marks and its numbers; an asked clock has no hands", () => {
  for (const k of [1, 3, 4, 5, 6]) {
    const clocks = Array.from({ length: k }, (_, i) =>
      i === k - 1 ? { ask: true } : { time: `${i + 1}:00` },
    );
    const { svg, width } = drawn(clock, { kind: "clock", clocks });
    assert.ok(width <= 660, `${k} clocks: ${width} wide`);
    assert.equal(parts(svg, "tick"), 60 * k);
    assert.equal(parts(svg, "hour"), k - 1);
    assert.equal(parts(svg, "minute"), k - 1);
    assert.equal(svg.split('<g class="numbers">').length - 1, k);
  }
  const numbers = (face: string) =>
    drawn(clock, { kind: "clock", face, clocks: [{ time: "1:00" }] }).svg.split("</text>").length -
    1;
  assert.equal(numbers("numbers"), 12);
  assert.equal(numbers("quarters"), 4);
  assert.equal(numbers("ticks"), 0);
});

test("the examples pass and give the same bytes each time", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/clock.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const s of scenes) assert.equal(drawn(clock, s).svg, drawn(clock, structuredClone(s)).svg);
});

test("every limit refuses with its path", () => {
  const one = (c: Obj, more: Obj = {}): Obj => ({ kind: "clock", clocks: [c], ...more });
  const time = 'must be a time "H:MM", hours 0 to 23, minutes 00 to 59, or ask: true';
  const cases: [Obj, string][] = [
    [one({ time: "3:60" }), `clocks[0].time: ${time}`],
    [one({ time: "24:00" }), `clocks[0].time: ${time}`],
    [one({ time: "3:5" }), `clocks[0].time: ${time}`],
    [one({ time: 3 }), `clocks[0].time: ${time}`],
    [one({}), `clocks[0].time: ${time}`],
    [one({ ask: true, time: "3:00" }), "clocks[0].time: an asked clock shows no time"],
    [one({ ask: false, time: "3:00" }), "clocks[0].ask: must be true, or left out"],
    [one({ time: "3:00", digital: "yes" }), "clocks[0].digital: must be true or false"],
    [one({ time: "3:00", label: "breakfast" }), "clocks[0].label: at most 8 characters"],
    [
      one({ time: "3:00", color: "teal" }),
      "clocks[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [one({ time: "3:00", hands: 2 }), "clocks[0].hands: not a member of this kind"],
    [one({ time: "3:00" }, { face: "roman" }), "face: must be one of numbers, quarters, ticks"],
    [{ kind: "clock", clocks: [] }, "clocks: must hold at least 1"],
    [
      { kind: "clock", clocks: Array.from({ length: 7 }, () => ({ time: "1:00" })) },
      "clocks: must hold at most 6",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(
      checked(clock, s).includes(problem),
      `${problem}\n got: ${checked(clock, s).join(" | ")}`,
    );
});

test("the words say where each hand points", () => {
  assert.equal(
    clock.describe({ kind: "clock", clocks: [{ time: "3:30" }] }),
    "A clock with the numbers 1 to 12, showing 3:30: the minute hand points at 6, the hour hand is halfway between 3 and 4.",
  );
  assert.equal(
    clock.describe({
      kind: "clock",
      clocks: [
        { time: "12:07", label: "A" },
        { ask: true, label: "B" },
      ],
    }),
    "2 clocks in a row, each with the numbers 1 to 12. Clock A: 12:07: the minute hand points between 1 and 2, at minute 7, the hour hand is between 12 and 1. Clock B: no hands, a question mark in the middle.",
  );
});
