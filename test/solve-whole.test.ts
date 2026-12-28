import assert from "node:assert/strict";
import { test } from "node:test";
import { someWhole } from "../src/solve/whole.ts";

const R = (value: number, ...by: number[]) => ({ by: by.map(BigInt), value: BigInt(value) });

test("someWhole agrees with trying every number of a box", () => {
  let x = 7;
  const roll = (n: number) => {
    x = (x * 48271) % 2147483647;
    return x % n;
  };
  const seen = { some: 0, none: 0 };
  const top = 9;
  const row = () => ({ by: [0, 1, 2].map(() => roll(3) * (roll(11) - 5)), value: roll(61) - 30 });
  const sum = (by: number[], v: number[]) => by.reduce((s, b, i) => s + b * v[i]!, 0);
  for (let k = 0; k < 400; k++) {
    const equal = Array.from({ length: roll(3) }, row);
    const least = Array.from({ length: roll(3) }, row);
    let some = false;
    for (let n = 0; n < top ** 3; n++) {
      const v = [1 + (n % top), 1 + (Math.floor(n / top) % top), 1 + Math.floor(n / top ** 2)];
      some ||=
        equal.every((r) => sum(r.by, v) === r.value) && least.every((r) => sum(r.by, v) >= r.value);
    }
    const walls = [0, 1, 2].flatMap((i) => {
      const one = [0, 1, 2].map((j) => (i === j ? 1 : 0));
      return [R(1, ...one), R(-top, ...one.map((v) => -v))];
    });
    const rows = (all: { by: number[]; value: number }[]) => all.map((r) => R(r.value, ...r.by));
    const got = someWhole(rows(equal), [...walls, ...rows(least)], 3, 10_000);
    const want = some ? "some" : "none";
    assert.equal(got, want, JSON.stringify({ equal, least }));
    seen[want]++;
  }
  assert.ok(seen.some > 50 && seen.none > 50, JSON.stringify(seen));
});

test("someWhole takes numbers with no bound, or one bound, on either side", () => {
  assert.equal(someWhole([R(1, 2, 3)], [], 2, 10), "some");
  assert.equal(someWhole([R(1, 2, 4)], [], 2, 10), "none");
  assert.equal(someWhole([], [R(5, 1), R(-4, -1)], 1, 10), "none");
  assert.equal(someWhole([], [R(5, -1)], 1, 10), "some");
  // Thirds between 1 and 2 leave room for no whole number, whatever the other is.
  assert.equal(someWhole([], [R(1, 3, -6), R(-2, -3, 6)], 2, 10), "none");
});

test("someWhole says that it stopped where its tries or its bounds run out", () => {
  assert.equal(someWhole([], [R(1, 1)], 1, 0), "stopped");
  // A 5 × a just above a 7 × b: the first numbers tried have none, and later ones do.
  const thin = [R(1, 5, -7), R(-2, -5, 7)];
  assert.equal(someWhole([], [...thin, R(0, 0, 1)], 2, 1), "stopped");
  assert.equal(someWhole([], [...thin, R(0, 0, 1)], 2, 100), "some");
  const many = Array.from({ length: 70 }, (_, i) => [R(1, 1, i + 1), R(-900, -1, -i - 1)]).flat();
  const both = Array.from({ length: 70 }, (_, i) => [R(1, i + 1, -1), R(-900, -i - 1, 1)]).flat();
  assert.equal(someWhole([], [...many, ...both], 2, 100), "stopped");
});
