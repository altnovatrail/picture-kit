// The emoji of the list of objects: Noto Emoji's SVG files, from its folder 2D/svg at the commit
// of a tag, and of them only those that src/objects.ts names. It writes the module the renderer
// reads them from and NOTICE, which names what the package embeds:
//
//   just noto                      write src/noto.ts and NOTICE
//   node scripts/noto.ts --check   write nothing, and fail unless both are what it would write
//
// ci-lint runs the check: a module edited by hand, an object added without its emoji, or a file
// that is not byte for byte what Noto Emoji gives at the commit fails it. Both read the files from
// GitHub at the commit, so the network has to be reachable; the package, once built, reads
// nothing from anywhere. The license of the folder is held to its sha256, so that a commit whose
// SVGs came under other terms fails too. Run from the repository's root, as the recipes run it:
// the paths it writes are the root's.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { objects } from "../src/objects.ts";
import { isOwn } from "../src/own.ts";
import { byCodeUnit } from "../src/svg.ts";

/** Noto Emoji's repository, the tag the files are taken at and the commit the tag names. */
export const REPOSITORY = "googlefonts/noto-emoji";
export const TAG = "v2026-09-24-unicode18_0";
export const COMMIT = "e20cbc2bbec1926686be9f9bee7d1d2cfa1fea0e";
/** The folder of the SVGs, and its license: the Apache License 2.0's notice, by its sha256. */
export const FOLDER = "2D/svg";
export const LICENSE_SHA256 = "611ceab36dae96644ca84e8ace6873821790192bf6f73b0d0624a21b24b4b332";

/** What the script writes, from the repository's root. */
export const MODULE = "src/noto.ts";
export const NOTICE = "NOTICE";

/** The bytes of a file of the repository at the commit, by its path there. */
export type Get = (path: string) => Promise<Uint8Array>;

/** The codes of the emoji the list of objects names, each once, in order; the package's own drawings are none. */
export function codesOf(list: Readonly<Record<string, { code: string }>>): string[] {
  const codes = Object.values(list).map((entry) => entry.code);
  return [...new Set(codes.filter((code) => !isOwn(code)))].sort(byCodeUnit);
}

/** The path of an emoji's SVG file in the repository, as Noto Emoji names it. */
export function pathOf(code: string): string {
  return `${FOLDER}/emoji_u${code}.svg`;
}

/**
 * The text of a file as its bytes are: UTF-8, a byte order mark kept, and bytes that are no
 * UTF-8 refused, so that the module holds the file and nothing a decoder changed.
 */
export function textOf(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
}

/** The module the renderer reads the emoji from: each file's text by its code. */
export function module(files: ReadonlyMap<string, string>): string {
  const rows = [...files].map(
    ([code, text]) => `  ${JSON.stringify(code)}: ${JSON.stringify(text)},`,
  );
  return `// Written by scripts/noto.ts — \`just noto\` — from Noto Emoji, github.com/${REPOSITORY},
// ${FOLDER} at the tag ${TAG}, commit ${COMMIT}:
// by Google, under the Apache License 2.0.
// ci-lint fails unless it is what the script writes, so it is never edited by hand.

/** The SVG file of each emoji of the list of objects, by its code, as Noto Emoji gives it. */
export const NOTO: Readonly<Record<string, string>> = {
${rows.join("\n")}
};
`;
}

/** NOTICE: what the package embeds of others' work, beside its own license, the same Apache-2.0. */
export function notice(): string {
  return `@altnovatrail/picture-kit

The package embeds emoji of Noto Emoji, by Google, under the Apache License, Version 2.0,
the license in LICENSE: https://github.com/${REPOSITORY}. They are SVG files of its
folder ${FOLDER} at the tag ${TAG}, commit
${COMMIT}, and the package holds only the emoji of its list of
objects. The fonts of Noto Emoji are not taken.
`;
}

/** The files the script writes, by their paths, or the problems that keep it from writing them. */
export async function wanted(
  get: Get,
  codes: readonly string[] = codesOf(objects),
): Promise<{ files: Record<string, string>; problems: string[] }> {
  const license = createHash("sha256")
    .update(await get(`${FOLDER}/LICENSE`))
    .digest("hex");
  if (license !== LICENSE_SHA256) {
    return {
      files: {},
      problems: [
        `noto: ${FOLDER}/LICENSE at ${COMMIT} is not the license the emoji are taken under`,
      ],
    };
  }
  const texts = await inTurn(codes, async (code) => textOf(await get(pathOf(code))));
  const files = new Map(codes.map((code, i) => [code, texts[i] as string]));
  return { files: { [MODULE]: module(files), [NOTICE]: notice() }, problems: [] };
}

/** What differs between the files the script would write and the files there are. */
export function differences(
  files: Readonly<Record<string, string>>,
  read: (path: string) => string | undefined,
): string[] {
  return Object.entries(files)
    .filter(([path, text]) => read(path) !== text)
    .map(([path]) => `noto: ${path} is not what scripts/noto.ts writes; run just noto`);
}

/** How many files are fetched at once, and how often one is asked for before the script stops. */
const AT_ONCE = 8;
const TRIES = 4;

/** Each item worked on, at most AT_ONCE at a time, the results in the items' order. */
async function inTurn<T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < items.length; i = next++) results[i] = await work(items[i] as T);
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker));
  return results;
}

/**
 * The files of the commit from GitHub's raw files, by the commit, which no push can move. A
 * failed request is asked again, a little later each time, since one lost answer must not fail a
 * check; a file that is not there is not asked for again.
 */
export function fromGitHub(
  fetcher: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
): Get {
  return async (path) => {
    const url = `https://raw.githubusercontent.com/${REPOSITORY}/${COMMIT}/${path}`;
    for (let attempt = 1; ; attempt++) {
      let failure: string;
      try {
        const response = await fetcher(url);
        if (response.ok) return new Uint8Array(await response.arrayBuffer());
        if (response.status === 404) throw new Error(`noto: ${url} is not there`);
        failure = `HTTP ${response.status}`;
      } catch (error) {
        if ((error as Error).message.startsWith("noto:")) throw error;
        failure = (error as Error).message;
      }
      if (attempt === TRIES) throw new Error(`noto: ${url}: ${failure}`);
      await wait(500 * 2 ** attempt);
    }
  };
}

async function main(check: boolean): Promise<string[]> {
  const { files, problems } = await wanted(fromGitHub());
  if (problems.length > 0) return problems;
  if (check) {
    return differences(files, (path) => {
      try {
        return readFileSync(path, "utf8");
      } catch {
        return undefined;
      }
    });
  }
  for (const [path, text] of Object.entries(files)) writeFileSync(path, text);
  return [];
}

if (import.meta.main) {
  const problems = await main(process.argv.includes("--check"));
  for (const problem of problems) console.log(problem);
  console.log(problems.length === 0 ? "noto: ok" : `noto: ${problems.length} problems`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
