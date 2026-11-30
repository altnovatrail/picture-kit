// After just build: the package the way a consumer takes it.
//
//   node scripts/package.ts
//
// package.json names one entry point, in lib/, and ships the build and NOTICE alone; npm pack
// takes the build and nothing of the sources, the tests or the tools; the package's name resolves
// to the entry point; what the entry point loads, at any depth, is the build's own modules and no
// built-in module of Node or other package, so that it draws in a browser as in Node; and the
// build draws a scene to the same bytes as the sources do. Run from the repository's root, inside
// the package, where Node resolves the package's own name.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { noto } from "../src/emoji.ts";
import { render } from "../src/render.ts";

/** The entry point, as package.json's exports names it. */
export const ENTRY = { types: "./lib/index.d.ts", default: "./lib/index.js" };
/** The paths npm pack takes besides the build: package.json, the files npm always adds, NOTICE. */
const ALWAYS = new Set(["package.json", "README.md", "LICENSE", "NOTICE"]);
/** A file of the build: JavaScript or a declaration, at any depth under lib/. */
const BUILT = /^lib\/(?:[^/]+\/)*[^/]+\.(js|d\.ts)$/;
/** A scene the build and the sources both draw: an emoji, a shape and a label. */
const SCENE = {
  kind: "balance",
  scales: [{ left: ["fruit.pear"], right: [{ ball: "red", label: "A" }], tilt: "left" }],
};

/** Every problem with what package.json says of the entry point and of what ships. */
export function manifestProblems(manifest: {
  exports?: unknown;
  files?: unknown;
  sideEffects?: unknown;
}): string[] {
  const problems: string[] = [];
  if (JSON.stringify(manifest.exports) !== JSON.stringify({ ".": ENTRY })) {
    problems.push(`package.json's exports is not one entry point, ${JSON.stringify(ENTRY)}`);
  }
  if (JSON.stringify(manifest.files) !== JSON.stringify(["lib", "NOTICE"])) {
    problems.push(`package.json's files is not ["lib", "NOTICE"]`);
  }
  // Importing the package draws nothing and registers nothing, so a bundler may drop what a
  // consumer does not use, the emoji too.
  if (manifest.sideEffects !== false) problems.push("package.json's sideEffects is not false");
  return problems;
}

/** Every problem with the files npm pack takes. */
export function packProblems(paths: readonly string[]): string[] {
  const problems = paths
    .filter((path) => !ALWAYS.has(path) && !BUILT.test(path))
    .map((path) => `npm pack takes ${path}, which is not part of the build`);
  for (const path of [...ALWAYS, ENTRY.default.slice(2), ENTRY.types.slice(2), "lib/noto.js"]) {
    if (!paths.includes(path)) problems.push(`npm pack leaves out ${path}`);
  }
  return problems;
}

/** Every module the entry point loaded that is not a file of the build under lib. */
export function outsideProblems(loaded: readonly string[], lib: string): string[] {
  return loaded
    .filter((url) => !url.startsWith(lib))
    .map((url) => `the package loads ${url}, which is not its own build`);
}

async function main(): Promise<string[]> {
  const manifest = JSON.parse(readFileSync("package.json", "utf8")) as {
    name: string;
    exports?: unknown;
    files?: unknown;
    sideEffects?: unknown;
  };
  const problems = manifestProblems(manifest);
  for (const file of [ENTRY.default, ENTRY.types]) {
    if (!existsSync(file)) problems.push(`${file} is not built`);
  }
  if (problems.length > 0) return problems;

  // The npm that comes with this very Node, by its path in Node's distribution and run by this
  // Node: no program is looked up in PATH.
  const npm = join(
    dirname(process.execPath),
    "..",
    "lib",
    "node_modules",
    "npm",
    "bin",
    "npm-cli.js",
  );
  if (!existsSync(npm)) return [...problems, `npm is not at ${npm}, beside this Node`];
  const packed = JSON.parse(
    execFileSync(process.execPath, [npm, "pack", "--dry-run", "--json", "--ignore-scripts"], {
      encoding: "utf8",
    }),
  ) as { files: { path: string }[] }[];
  problems.push(...packProblems((packed[0]?.files ?? []).map((file) => file.path)));

  const lib = pathToFileURL(`${process.cwd()}/lib/`).href;
  const loaded: string[] = [];
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const resolved = nextResolve(specifier, context);
      if (context.parentURL?.startsWith(lib) || specifier === manifest.name) {
        loaded.push(resolved.url);
      }
      return resolved;
    },
  });
  try {
    const built = (await import(manifest.name)) as typeof import("../src/index.ts");
    problems.push(...outsideProblems(loaded, lib));
    if (built.render(SCENE, built.noto).svg !== render(SCENE, noto).svg) {
      problems.push("the build draws a scene otherwise than the sources do");
    }
  } catch (error) {
    problems.push(`${manifest.name} does not load: ${(error as Error).message}`);
  }
  return problems;
}

if (import.meta.main) {
  const problems = await main();
  for (const problem of problems) console.log(problem);
  console.log(problems.length === 0 ? "package: ok" : `package: ${problems.length} problems`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
