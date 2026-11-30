// node examples/gallery.ts <out folder> [tasks.json]: renders every example scene of
// examples/scenes/, in the order of the kinds, into bundles <out>/p/k-<kind>.json, and the tasks
// of a topic with their options and the solver's verdict, by default the balance tasks of
// examples/tasks/, and writes <out>/data.json and the page that shows them, <out>/index.html.
// The page fetches its data, so it is opened from a server, as just gallery does, not as a file.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { noto } from "../src/emoji.ts";
import type { BalanceScene } from "../src/kinds/balance.ts";
import { kinds } from "../src/kinds/index.ts";
import { objects } from "../src/objects.ts";
import { render } from "../src/render.ts";
import { type Question, solve } from "../src/solve/balance.ts";
import { sameThing, type Thing, wordOf } from "../src/things.ts";

/** The topic whose tasks the gallery shows when it is given none. */
export const TASKS = resolve(import.meta.dirname, "tasks/balance.tasks.json");

type Entry = {
  n: string;
  kind: string;
  alt: string;
  w: number;
  h: number;
  bytes: number;
  scene: unknown;
  grades: number[];
  why: string;
};
// One grade per example, { grade, why }; a range { grades } is read too.
type Grade = { grade?: number; grades?: number[]; why: string };
const gradesIn = (g: Grade | undefined): number[] =>
  g?.grade !== undefined ? [g.grade] : (g?.grades ?? []);

/** readList reads a JSON file of the examples, or gives none when the kind has no file. */
function readList<T>(path: string, none: T): T {
  try {
    return JSON.parse(readFileSync(resolve(import.meta.dirname, path), "utf8")) as T;
  } catch {
    return none;
  }
}

type Option = Thing | { text: string };
type Task = {
  id: string;
  statement: string;
  picture: BalanceScene;
  question: Question;
  givens?: { weights: number[] };
  options: Option[];
  key: number;
  open?: boolean;
  traps?: Record<string, string>;
};

/** What the gallery holds: how many scenes it drew, its tasks, and the keys the solver proved. */
export type Built = { scenes: number; tasks: number; proved: number };

/** build writes the gallery into a folder, which it creates. */
export function build(out: string, tasksFile: string = TASKS): Built {
  mkdirSync(join(out, "p"), { recursive: true });
  const scenes: Entry[] = [];
  const files = new Map<string, unknown[]>();
  for (const kind of kinds) files.set(kind.kind, readList(`scenes/${kind.kind}.json`, []));
  const order = [...kinds.map((k) => k.kind).filter((k) => k !== "choices"), "choices"];
  // The pictures of the scenes go in one bundle per kind, p/k-<kind>.json, number → SVG, so that
  // the page fetches a file for each kind rather than one for each of hundreds of scenes.
  for (const kind of order) {
    const bundle: Record<string, string> = {};
    const grades = readList<Grade[]>(`grades/${kind}.json`, []);
    for (const [i, scene] of (files.get(kind) ?? []).entries()) {
      const n = String(scenes.length + 1).padStart(3, "0");
      const r = render(scene, noto);
      bundle[n] = r.svg;
      const g = grades[i];
      scenes.push({
        n,
        kind,
        alt: r.alt,
        w: r.width,
        h: r.height,
        bytes: r.svg.length,
        scene,
        grades: gradesIn(g),
        why: g?.why ?? "",
      });
    }
    if (Object.keys(bundle).length > 0)
      writeFileSync(join(out, "p", `k-${kind}.json`), JSON.stringify(bundle));
  }

  const tasks: unknown[] = [];
  let keys = 0;
  let taskGrades: Record<string, Grade> = {};
  try {
    taskGrades = JSON.parse(
      readFileSync(tasksFile.replace(/\.tasks\.json$/, ".grades.json"), "utf8"),
    );
  } catch {}
  for (const task of JSON.parse(readFileSync(tasksFile, "utf8")) as Task[]) {
    const picture = render(task.picture, noto);
    writeFileSync(join(out, "p", `task-${task.id}.svg`), picture.svg);
    const pictured = task.options.every((o) => !(typeof o === "object" && "text" in o));
    if (pictured) {
      const options = render({ kind: "choices", options: task.options }, noto);
      writeFileSync(join(out, "p", `task-${task.id}-options.svg`), options.svg);
    }
    const answer = solve(task.picture, task.question, task.givens ?? {});
    const key = task.options[task.key] as Option;
    const proved = answer.proved
      ? typeof key === "object" && "text" in key
        ? key.text === String(answer.answer)
        : sameThing(key as Thing, answer.answer as Thing)
      : task.open === true;
    if (proved) keys++;
    tasks.push({
      id: task.id,
      statement: task.statement,
      alt: picture.alt,
      pictured,
      options: task.options.map((o) => (typeof o === "object" && "text" in o ? o.text : wordOf(o))),
      key: task.key,
      traps: task.traps ?? {},
      verdict: answer.proved
        ? `solver: ${typeof answer.answer === "object" || typeof answer.answer === "string" ? wordOf(answer.answer as Thing) : answer.answer}`
        : "solver: the picture does not decide",
      agrees: proved,
      question: task.question,
      grades: gradesIn(taskGrades[task.id]),
      why: taskGrades[task.id]?.why ?? "",
      scene: task.picture,
    });
  }

  const data = {
    kinds: order.map((k) => ({ kind: k, count: files.get(k)?.length ?? 0 })),
    objects: Object.keys(objects).length,
    scenes,
    tasks,
  };
  writeFileSync(join(out, "data.json"), JSON.stringify(data));
  copyFileSync(resolve(import.meta.dirname, "gallery.html"), join(out, "index.html"));
  return { scenes: scenes.length, tasks: tasks.length, proved: keys };
}

if (import.meta.main) {
  const [out, tasksFile] = process.argv.slice(2);
  if (!out) throw new Error("usage: gallery.ts <out folder> [tasks.json]");
  const built = build(out, tasksFile);
  console.log(`${built.scenes} scenes, ${built.tasks} tasks, ${built.proved} keys proved`);
}
