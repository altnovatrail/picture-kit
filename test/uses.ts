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
