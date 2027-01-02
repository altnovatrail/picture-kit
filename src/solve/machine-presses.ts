// The question of a machine with buttons, which the solver of number machines answers: the shortest
// way of presses from one number to another.

import { type Op, opOf, run, written } from "../kinds/machine.ts";
import { int, isObj, largestNumber, list, only, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/**
 * A machine shows one number, and each of its buttons does one operation to it.
 *
 * - `fewest-presses`: the fewest presses that bring the number givens.from to givens.to, a number. It
 *   takes no scene and no member beside ask. A press whose number would not be whole, or not from 0
 *   to 20 000, cannot be made. Every number that can be reached is tried, the nearest first. From 1
 *   to 287 by "+2" and "×5" it is 8, and from 4 to 17 by "-3" and "×2" it is 5. No answer where no
 *   presses lead there.
 */
export type PressesQuestion = { ask: "fewest-presses" };

export type PressesGivens = {
  /** The number at the start and the one to come to, different, each 1 to 10 000. */
  from: number;
  to: number;
  /**
   * Two or three operations as a box of a machine writes them: "+2", "-3", "×5", "÷2", "halve",
   * "double", "reverse", "digit sum" or "square". No two do the same, as "×2" and "double" do.
   */
  buttons: string[];
};

const mostShown = 20_000;

/** doing names what an operation does, so that two written in two ways are one: "double" is "×2". */
function doing(op: Op): string {
  if (op.kind === "double") return written({ kind: "multiply", by: 2 });
  if (op.kind === "halve") return written({ kind: "divide", by: 2 });
  return written(op);
}

/** checkPresses lists what is wrong with the givens of fewest-presses, and refuses a scene. */
export function checkPresses(givens: unknown, scene: unknown, problems: Problems): void {
  if (scene !== undefined)
    problems.push("scene: fewest-presses asks of a machine told in words; it takes no scene");
  if (!isObj(givens)) {
    problems.push('givens: must be an object, as {"from": 1, "to": 31, "buttons": ["+1", "×3"]}');
    return;
  }
  only(givens, ["from", "to", "buttons"], "givens", problems, "the givens of fewest-presses");
  int(givens.from, "givens.from", problems, 1, largestNumber);
  int(givens.to, "givens.to", problems, 1, largestNumber);
  if (givens.from === givens.to && typeof givens.to === "number")
    problems.push("givens.to: the machine shows this number already");
  const done: string[] = [];
  list(givens.buttons, "givens.buttons", problems, 2, 3).forEach((b, i) => {
    const op = typeof b === "string" ? opOf(b) : undefined;
    if (!op) {
      problems.push(
        `givens.buttons[${i}]: must be an operation as a box of a machine writes it, as "+2" or "×5"`,
      );
      return;
    }
    if (done.includes(doing(op)))
      problems.push(`givens.buttons[${i}]: ${b} does what another button does`);
    done.push(doing(op));
  });
}

/** solvePresses finds the shortest way from a number to another, every number reached once. */
export function solvePresses({ from, to, buttons }: PressesGivens): Proof {
  const ops = buttons.map((b) => opOf(b)!);
  const seen = new Set([from]);
  let row = [from];
  for (let presses = 1; row.length > 0; presses++) {
    const next: number[] = [];
    for (const shown of row)
      for (const op of ops) {
        const v = run(op, shown);
        if (v === to) return solved({ number: presses }, []);
        if (v === undefined || v > mostShown || seen.has(v)) continue;
        seen.add(v);
        next.push(v);
      }
    row = next;
  }
  return unsolved(`no presses lead from ${from} to ${to}`, []);
}
