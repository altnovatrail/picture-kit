// node examples/gallery.ts <out folder>: renders every example scene of examples/scenes/, in the
// order of the kinds, into bundles <out>/p/k-<kind>.json, and writes <out>/data.json and the page
// that shows them, <out>/index.html. The skills a scene suits are a course's, from
// examples/skills.json: the gallery names them as examples, and the package knows no skills.
// The page fetches its data, so it is opened from a server, as just gallery does, not as a file.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { noto } from "../src/emoji.ts";
import { kinds } from "../src/kinds/index.ts";
import { objects } from "../src/objects.ts";
import { render } from "../src/render.ts";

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
  skills: Skill[];
};
// One grade per example, { grade, why, skills }; a range { grades } is read too.
type Grade = { grade?: number; grades?: number[]; why: string; skills?: string[] };

/** A skill of a grade's module. */
type Skill = { id: string; title: string };

/** A course of examples/skills.json: for each grade, its module and the module's skills. */
export type Course = {
  course: string;
  title: string;
  grades: { grade: number; module: string; skills: Skill[] }[];
};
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

/**
 * skillsOf names a scene's skills by its own grades' modules: grades share ids whose titles
 * differ. An id no such module has keeps the id as its title.
 */
export function skillsOf(course: Course | null, grades: number[], ids: string[]): Skill[] {
  const own = (course?.grades ?? []).filter((g) => grades.includes(g.grade));
  return ids.map((id) => ({
    id,
    title: own.flatMap((g) => g.skills).find((k) => k.id === id)?.title ?? id,
  }));
}

/** What the gallery holds: how many scenes it drew. */
export type Built = { scenes: number };

/** build writes the gallery into a folder, which it creates. */
export function build(out: string): Built {
  mkdirSync(join(out, "p"), { recursive: true });
  const scenes: Entry[] = [];
  const course = readList<Course | null>("skills.json", null);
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
        skills: skillsOf(course, gradesIn(g), g?.skills ?? []),
      });
    }
    if (Object.keys(bundle).length > 0)
      writeFileSync(join(out, "p", `k-${kind}.json`), JSON.stringify(bundle));
  }

  const data = {
    kinds: order.map((k) => ({ kind: k, count: files.get(k)?.length ?? 0 })),
    objects: Object.keys(objects).length,
    course,
    scenes,
  };
  writeFileSync(join(out, "data.json"), JSON.stringify(data));
  copyFileSync(resolve(import.meta.dirname, "gallery.html"), join(out, "index.html"));
  return { scenes: scenes.length };
}

if (import.meta.main) {
  const [out] = process.argv.slice(2);
  if (!out) throw new Error("usage: gallery.ts <out folder>");
  console.log(`${build(out).scenes} scenes`);
}
