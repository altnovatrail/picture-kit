// What the tests of a solver's questions ask of it: the answer, the numbers it leaves open, or why it
// refused.

import assert from "node:assert/strict";
import { SceneError } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import type { Value } from "../src/solve/proof.ts";

/** What a task offers beside its question. */
type Offers = { options?: unknown[]; choices?: unknown[] };

/** asks gives the ways a test asks one solver. */
export function asks(solver: string) {
  const ask = (scene: unknown, question: unknown, givens?: unknown, offered?: Offers) =>
    prove(solver, scene, question, givens, offered);
  return {
    ask,
    /** The value proved. */
    answer: (scene: unknown, question: unknown, givens?: unknown, offered?: Offers): Value => {
      const proof = ask(scene, question, givens, offered);
      assert.ok(proof.proved, JSON.stringify(proof));
      return proof.answer;
    },
    /** The candidates of a question that is not proved: none where nothing fits. */
    open: (scene: unknown, question: unknown, givens?: unknown, offered?: Offers): Value[] => {
      const proof = ask(scene, question, givens, offered);
      assert.ok(!proof.proved, JSON.stringify(proof));
      return proof.candidates;
    },
    /** The problems of a question that the solver refuses, one a line. */
    refused: (scene: unknown, question: unknown, givens?: unknown, offered?: Offers): string => {
      try {
        ask(scene, question, givens, offered);
      } catch (error) {
        assert.ok(error instanceof SceneError, String(error));
        return error.problems.join("\n");
      }
      assert.fail("the question was not refused");
    },
  };
}

export const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
