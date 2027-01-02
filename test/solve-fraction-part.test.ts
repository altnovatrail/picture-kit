import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import { asks } from "./asks.ts";
import { examples } from "./uses.ts";

const { answer, refused } = asks("fraction");
const texts = (...ts: string[]) => ({ options: ts.map((text) => ({ text })) });
const which = (want: string, ...ts: string[]) =>
  answer(undefined, { ask: "which-part", want }, undefined, texts(...ts));

test("which-part compares the fractions of the options exactly", () => {
  const five = ["16/17", "33/35", "47/50", "65/69", "95/101"];
  assert.deepEqual(which("largest", ...five), { text: "33/35" });
  assert.deepEqual(which("smallest", ...five), { text: "47/50" });
  assert.deepEqual(which("middle", ...five), { text: "16/17" });
  // Written as it stands, not in lowest terms, and above one.
  assert.deepEqual(which("largest", "6/4", "7/5"), { text: "6/4" });
  assert.deepEqual(which("smallest", "9999/10000", "9998/9999", "1/1"), { text: "9998/9999" });
});

test("which-part proves the key of a task by its options in any order", () => {
  const options = texts("3/4", "4/5", "5/6", "6/7").options;
  const question = { ask: "which-part", want: "largest" };
  assert.deepEqual(checkTask({ solver: "fraction", question, options, key: 3 }), []);
  assert.match(
    checkTask({ solver: "fraction", question, options, key: 0 })[0]!,
    /options\[3\] matches/,
  );
});

test("which-part refuses what it cannot compare", () => {
  const q = { ask: "which-part", want: "middle" };
  const no = (...ts: string[]) => refused(undefined, q, undefined, texts(...ts));
  assert.match(no("1/2", "1/3", "2/4"), /options\[2\]: is the same part as options\[0\]/);
  assert.match(no("1/2", "1/3"), /2 fractions have no middle one/);
  assert.match(no("1/2", "0/3", "0.5"), /options\[1\]: must be a text.*\noptions\[2\]/);
  assert.match(refused(undefined, q), /two options or more/);
  assert.match(
    refused(examples("fraction")[0], q, undefined, texts("1/2", "1/3", "1/4")),
    /reads no scene/,
  );
  const unsure = { options: [{ text: "1/2" }, { text: "1/3" }, { undecided: true }] };
  assert.match(refused(undefined, q, undefined, unsure), /options\[2\]: must be a text/);
});
