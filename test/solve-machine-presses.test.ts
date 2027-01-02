import assert from "node:assert/strict";
import { test } from "node:test";
import { opOf, run } from "../src/kinds/machine.ts";
import { refusals, told } from "./uses.ts";

const ask = { ask: "fewest-presses" };
const presses = (from: number, to: number, ...buttons: string[]) =>
  told("machine", ask, { from, to, buttons });

test("fewest-presses finds the shortest way between two numbers", () => {
  assert.equal(presses(1, 287, "+2", "×5"), 8);
  assert.equal(presses(1, 84, "+1", "×2"), 8);
  assert.equal(presses(4, 17, "-3", "×2"), 5);
  assert.equal(presses(1, 31, "+1", "×3"), 5);
  assert.equal(presses(1, 2, "+1", "×3"), 1);
  assert.equal(presses(12, 21, "reverse", "halve", "+5"), 1);
  assert.equal(presses(2, 7, "+2", "×2"), "no presses lead from 2 to 7");
  // 3 comes of 6 alone, and 5 is odd, so it cannot be halved.
  assert.equal(presses(5, 3, "÷2", "+1"), 2);
});

test("a number stays from 0 to 20 000 on the way", () => {
  // 5000 comes by 20 000 to 10 000; 5003 would come by 20 012 to 5, and goes by 8 and 32.
  assert.equal(presses(5000, 10_000, "×4", "-10000"), 2);
  assert.equal(presses(5003, 5, "×4", "digit sum"), 3);
  assert.equal(presses(1, 10_000, "+9999", "×2"), 1);
});

test("fewest-presses is what letting the numbers spread press by press gives", () => {
  const buttons = ["-3", "×2", "+5"];
  for (const from of [1, 4, 10]) {
    // Every way is walked, a number again and again too, as far as six presses go.
    const first = new Map<number, number>();
    let shown = [from];
    for (let k = 1; k <= 6; k++) {
      shown = shown.flatMap((v) => buttons.flatMap((b) => run(opOf(b)!, v) ?? []));
      for (const v of shown) if (!first.has(v)) first.set(v, k);
    }
    for (const [to, k] of first)
      if (to >= 1 && to !== from) assert.equal(presses(from, to, ...buttons), k, `${from} ${to}`);
  }
});

test("fewest-presses refuses what it cannot read", () => {
  const good = { from: 1, to: 31, buttons: ["+1", "×3"] };
  const scene = { kind: "machine", chains: [{ ops: ["+3"], values: [5, "?"] }] };
  assert.deepEqual(refusals("machine", ask, good, scene), [
    "scene: fewest-presses asks of a machine told in words; it takes no scene",
  ]);
  assert.deepEqual(refusals("machine", ask), [
    'givens: must be an object, as {"from": 1, "to": 31, "buttons": ["+1", "×3"]}',
  ]);
  assert.deepEqual(refusals("machine", ask, { from: 3, to: 3, buttons: ["×2", "double"], by: 1 }), [
    "givens.by: not a member of the givens of fewest-presses",
    "givens.to: the machine shows this number already",
    "givens.buttons[1]: double does what another button does",
  ]);
  assert.deepEqual(refusals("machine", ask, { from: 0, to: 20_000, buttons: ["halve", "÷2"] }), [
    "givens.from: must be from 1 to 10000",
    "givens.to: must be from 1 to 10000",
    "givens.buttons[1]: ÷2 does what another button does",
  ]);
  const button = 'must be an operation as a box of a machine writes it, as "+2" or "×5"';
  assert.deepEqual(refusals("machine", ask, { ...good, buttons: ["+0", 5] }), [
    `givens.buttons[0]: ${button}`,
    `givens.buttons[1]: ${button}`,
  ]);
  assert.deepEqual(refusals("machine", ask, { ...good, buttons: ["+1"] }), [
    "givens.buttons: must hold at least 2",
  ]);
});
