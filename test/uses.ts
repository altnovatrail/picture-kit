// A test file that another one imported would run its own tests a second time in that file's
// process, so what the tests share lives here.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Task, turned } from "../src/solve/index.ts";

/** uses counts how many times a picture places an emoji. */
export function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

/** examples are the example scenes of a kind, as examples/scenes/<kind>.json lists them. */
export function examples(kind: string): unknown[] {
  return JSON.parse(
    readFileSync(resolve(import.meta.dirname, `../examples/scenes/${kind}.json`), "utf8"),
  );
}

/**
 * turns gives the task under every turn of its options, as the gate turns them: the key moved with
 * its option, and each picture option's scene with it, lettered anew by its place.
 */
export function turns(task: Task): Task[] {
  return task.options.map((_, by) => turned(task, by));
}

/**
 * pictures is what a task offers when every option is a picture option: a letter option for each
 * scene, A first, and the scenes as its choices.
 */
export function pictures(choices: readonly unknown[]): {
  options: { letter: string }[];
  choices: readonly unknown[];
} {
  return { options: choices.map((_, i) => ({ letter: "ABCDEF"[i]! })), choices };
}

/**
 * latin finds the words in Latin letters that a Russian text holds, two letters or more in a row:
 * words of the picture's own that were left in English. A label of letters, as a point AB, counts
 * too, so a test names those it expects.
 */
export function latin(text: string, expected: readonly string[] = []): string[] {
  return (text.match(/\p{Script=Latin}{2,}/gu) ?? []).filter((word) => !expected.includes(word));
}

/** drawnWords are the words a picture draws: the content of each of its text elements. */
export function drawnWords(svg: string): string[] {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!);
}
