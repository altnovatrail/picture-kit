// The bag of false coins that one weighing on scales that show grams finds, a different number of
// coins taken from each bag.

import { int, isObj, largestNumber, list, only, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/**
 * The question of the bags, which the solver of balances answers: every coin of one bag is false,
 * every other coin is true, and coins of each bag lie together on scales that show grams, once.
 *
 * - `false-bag`: which bag holds the false coins, by its number from 1. It reads no scene. The
 *   total the scales show is what true coins would weigh, less or more by the difference of the
 *   coins taken from one bag; nothing is proved when that is no bag's number of coins.
 */
export type BagsQuestion = { ask: "false-bag" };

export type BagsGivens = {
  /** How many coins of bag 1, bag 2 and so on lie on the scales: 2 to 12 different numbers, 0 to 20. */
  take: number[];
  /** What a true coin weighs and what a false one does, in grams: 1 to 100, and different. */
  real: number;
  false: number;
  /** What the scales show, in grams, 1 to 10 000. */
  shows: number;
};

/** checkBags lists what is wrong with the givens of false-bag, and refuses a scene. */
export function checkBags(givens: unknown, scene: unknown, problems: Problems): void {
  if (scene !== undefined)
    problems.push("scene: false-bag asks of scales that show grams; it takes no scene");
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object, as {"take": [1, 2, 3], "real": 10, "false": 9, "shows": 58}',
    );
    return;
  }
  only(givens, ["take", "real", "false", "shows"], "givens", problems, "the givens of false-bag");
  const take = list(givens.take, "givens.take", problems, 2, 12);
  take.forEach((k, i) => {
    int(k, `givens.take[${i}]`, problems, 0, 20);
    const twin = take.indexOf(k);
    if (twin < i)
      problems.push(
        `givens.take[${i}]: as many coins as from bag ${twin + 1}, so the scales could not tell the two bags apart`,
      );
  });
  const real = int(givens.real, "givens.real", problems, 1, 100);
  const wrong = int(givens.false, "givens.false", problems, 1, 100);
  if (real === wrong && givens.real === givens.false)
    problems.push("givens.false: a false coin weighs otherwise than a true one");
  int(givens.shows, "givens.shows", problems, 1, largestNumber);
}

/** solveBags finds the bag whose false coins make the total the scales show. */
export function solveBags({ take, real, false: wrong, shows }: BagsGivens): Proof {
  const total = take.reduce((sum, k) => sum + k * real, 0);
  const at = take.findIndex((k) => total + k * (wrong - real) === shows);
  if (at < 0) return unsolved(`no bag of false coins makes the scales show ${shows} g`, []);
  return solved({ number: at + 1 }, []);
}
