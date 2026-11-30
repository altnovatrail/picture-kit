// A test file that another one imported would run its own tests a second time in that file's
// process, so what the tests share lives here.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Task } from "../src/solve/index.ts";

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
 * turns gives the task under every rotation of its options, the key moved with its option, so
 * that a test holds a task's key whatever the order the options are shown in.
 */
export function turns(task: Task): Task[] {
  const n = task.options.length;
  return task.options.map((_, r) => ({
    ...task,
    options: task.options.map((_, i) => task.options[(i + r) % n]),
    key: (task.key - r + n) % n,
  }));
}
