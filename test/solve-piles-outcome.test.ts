import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const outcome = { ask: "outcome" };
const players = ["Ama", "Ben"];
const answer = (scene: unknown, givens?: unknown) => {
  const proof = prove("piles", scene, outcome, givens);
  assert.ok(proof.proved && "text" in proof.answer, JSON.stringify(proof));
  return proof.answer.text;
};
const refused = (givens: unknown, scene?: unknown) => {
  try {
    prove("piles", scene, outcome, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const always = (name: string) => `${name}, however they play`;
const careless = (name: string) => `${name}, but careless moves can change that`;
const heaps = (of: number, into: number, ...list: number[]) => ({ heaps: list, of, into, players });

test("outcome of heaps parted and joined, settled or not", () => {
  assert.equal(answer(undefined, heaps(2, 3, 5, 6, 7)), always("Ama"));
  assert.equal(answer(undefined, heaps(2, 4, 7, 8)), always("Ben"));
  assert.equal(answer(undefined, heaps(1, 2, 3, 4)), always("Ama"));
  assert.equal(
    answer(undefined, heaps(2, 1, ...Array.from({ length: 14 }, () => 2))),
    always("Ama"),
  );
  const { heaps: list, of, into } = heaps(1, 2, 3, 4);
  assert.equal(answer(undefined, { heaps: list, of, into }), always("first"));
  const options = [always("Ama"), careless("Ama"), always("Ben"), careless("Ben")];
  for (const turned of turns({
    solver: "piles",
    question: outcome,
    givens: heaps(2, 4, 7, 8),
    options: options.map((text) => ({ text })),
    key: 2,
  }))
    assert.deepEqual(checkTask(turned), []);
});

test("outcome of heaps is what playing every game out gives", () => {
  const part = (things: number, k: number): number[][] =>
    k === 1
      ? things > 0
        ? [[things]]
        : []
      : Array.from({ length: Math.max(0, things - 1) }, (_, i) => i + 1).flatMap((a) =>
          part(things - a, k - 1).map((rest) => [a, ...rest]),
        );
  const ends = (
    at: number[],
    of: number,
    into: number,
  ): { wins: boolean; lengths: Set<number> } => {
    const next: number[][] = [];
    for (let i = 0; i < at.length; i++)
      for (let j = of === 1 ? i : i + 1; j < (of === 1 ? i + 1 : at.length); j++)
        for (const made of part(of === 1 ? at[i]! : at[i]! + at[j]!, into))
          next.push([...at.filter((_, k) => k !== i && k !== j), ...made]);
    const then = next.map((n) => ends(n, of, into));
    return {
      wins: then.some((e) => !e.wins),
      lengths: new Set(
        next.length === 0 ? [0] : then.flatMap((e) => [...e.lengths].map((l) => 1 - l)),
      ),
    };
  };
  for (const list of [[5], [3, 4], [1, 2, 3], [2, 2, 2], [6, 1], [4, 1, 1]])
    for (const from of [1, 2])
      for (const into of [1, 2, 3, 4]) {
        if (from === into) continue;
        const { wins, lengths } = ends(list, from, into);
        const givens = heaps(from, into, ...list);
        if (lengths.size === 1 && lengths.has(0) && !wins) {
          // A game with no move at all is refused, and one of an even length is not.
          const over =
            from === 1 ? list.every((h) => h < into) : list.length < 2 || sumOfTwo(list) < into;
          if (over) {
            assert.deepEqual(refused(givens), [
              "givens.heaps: no move is left, and the game is over",
            ]);
            continue;
          }
        }
        const name = wins ? "Ama" : "Ben";
        assert.equal(
          answer(undefined, givens),
          lengths.size === 1 ? always(name) : careless(name),
          JSON.stringify(givens),
        );
      }
});

/** sumOfTwo is the most that two heaps hold. */
function sumOfTwo(list: number[]): number {
  const [a, b] = [...list].sort((x, y) => y - x);
  return a! + b!;
}

test("outcome reads the scene of every game of piles", () => {
  const bar = { kind: "piles", game: "bar", bar: { rows: 2, columns: 4 }, players };
  assert.equal(answer(bar), always("Ama"));
  assert.deepEqual(prove("piles", bar, outcome).reads, ["game", "bar", "players"]);
  const two = { kind: "piles", game: "piles", piles: [{ count: 3 }, { count: 3 }], players };
  assert.equal(answer(two), careless("Ben"));
  assert.equal(
    answer({ kind: "piles", game: "piles", piles: [{ count: 4 }], take: [1, 3] }),
    always("second"),
  );
  const king = { rows: 5, columns: 7, piece: "king", at: [7, 5] };
  assert.equal(answer({ kind: "piles", game: "board", board: king, players }), careless("Ben"));
});

test("givens that tell no game of heaps are refused with their path", () => {
  const refusals: [unknown, string][] = [
    [
      undefined,
      "scene: outcome reads a scene of piles, the game and its first position, and the task has none",
    ],
    [3, "givens: must be an object"],
    [{}, "givens.heaps: must be a list"],
    [{ ...heaps(1, 2, 3), take: [1] }, "givens.take: not a member of the givens of outcome"],
    [heaps(1, 2, ...Array.from({ length: 15 }, () => 1)), "givens.heaps: must hold at most 14"],
    [heaps(1, 2, 0), "givens.heaps[0]: must be from 1 to 30"],
    [heaps(1, 2, 16, 15), "givens.heaps: hold 31 in all, and at most 30 are worked out"],
    [heaps(3, 2, 5), "givens.of: must be from 1 to 2"],
    [heaps(1, 5, 5), "givens.into: must be from 1 to 4"],
    [heaps(2, 2, 5, 6), "givens.into: must not be givens.of, for the game would never have to end"],
    [heaps(1, 2, 1, 1), "givens.heaps: no move is left, and the game is over"],
    [{ ...heaps(1, 2, 3), players: ["Ama"] }, "givens.players: must hold at least 2"],
    [
      { ...heaps(1, 2, 3), players: ["Ama", "Ama"] },
      "givens.players[1]: is the same name as givens.players[0]",
    ],
  ];
  for (const [givens, problem] of refusals)
    assert.ok(refused(givens).includes(problem), `${problem}: ${JSON.stringify(refused(givens))}`);
  const bar = { kind: "piles", game: "bar", bar: { rows: 2, columns: 4 } };
  assert.ok(refused(heaps(1, 2, 3), bar).some((p) => p.startsWith("givens.heaps: not a member")));
  assert.equal(answer(undefined, heaps(1, 2, 15, 15)), always("Ben"));
});
