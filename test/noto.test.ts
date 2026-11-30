import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  COMMIT,
  codesOf,
  differences,
  FOLDER,
  fromGitHub,
  type Get,
  LICENSE_SHA256,
  MODULE,
  module,
  NOTICE,
  notice,
  pathOf,
  TAG,
  textOf,
  wanted,
} from "../scripts/noto.ts";
import { NOTO } from "../src/noto.ts";
import { objects } from "../src/objects.ts";

const root = resolve(import.meta.dirname, "..");
const bytes = (text: string) => new TextEncoder().encode(text);
/** A license other than the one whose sum the script pins. */
const OTHER_LICENSE = bytes("another license\n");

test("the emoji are the codes of the list, each once and in order", () => {
  const list = { a: { code: "1f350" }, b: { code: "1f34e" }, c: { code: "1f350" } };
  assert.deepEqual(codesOf(list), ["1f34e", "1f350"]);
  assert.equal(pathOf("1f34e"), "2D/svg/emoji_u1f34e.svg");
});

test("a file's text keeps its byte order mark and refuses what is not UTF-8", () => {
  assert.equal(textOf(new Uint8Array([0xef, 0xbb, 0xbf, 0x3c])), "\ufeff<");
  assert.throws(() => textOf(new Uint8Array([0xff])));
});

test("the module and NOTICE in the repository are what the script writes from the module's files", () => {
  // Codes of digits alone come first among an object's keys, so the order is the script's own.
  const files = new Map(codesOf(objects).map((code) => [code, NOTO[code] ?? ""]));
  assert.equal(readFileSync(resolve(root, MODULE), "utf8"), module(files));
  assert.equal(readFileSync(resolve(root, NOTICE), "utf8"), notice());
  assert.match(notice(), new RegExp(`${TAG}, commit\\n${COMMIT}`));
});

test("a license other than the one pinned stops the script", async () => {
  const get: Get = async (path) =>
    path === `${FOLDER}/LICENSE` ? OTHER_LICENSE : bytes(`<svg>${path}</svg>`);
  const sum = createHash("sha256").update(OTHER_LICENSE).digest("hex");
  assert.notEqual(sum, LICENSE_SHA256);
  const refused = await wanted(get, ["1f34e"]);
  assert.deepEqual(refused.files, {});
  assert.match(refused.problems[0] ?? "", /2D\/svg\/LICENSE at .* is not the license/);
});

test("the script writes the module from the files when the license is the one pinned", async () => {
  const license = readLicense();
  const get: Get = async (path) =>
    path === `${FOLDER}/LICENSE` ? license : bytes(`<svg id="${path}"/>`);
  const { files, problems } = await wanted(get, ["1f350", "1f34e"]);
  assert.deepEqual(problems, []);
  assert.equal(files[NOTICE], notice());
  assert.match(files[MODULE] ?? "", /"1f350": "<svg id=\\"2D\/svg\/emoji_u1f350.svg\\"\/>",/);
  assert.deepEqual(
    differences(files, (path) => files[path]),
    [],
  );
  assert.deepEqual(
    differences(files, (path) => (path === NOTICE ? undefined : files[path])),
    ["noto: NOTICE is not what scripts/noto.ts writes; run just noto"],
  );
});

test("a failed request is asked again, and a missing file is not", async () => {
  const asked: string[] = [];
  const waits: number[] = [];
  const answers = [new Response("busy", { status: 503 }), new Response("<svg/>")];
  const get = fromGitHub(
    async (url) => {
      asked.push(String(url));
      return answers.shift() ?? new Response("", { status: 404 });
    },
    async (ms) => {
      waits.push(ms);
    },
  );
  assert.equal(textOf(await get("2D/svg/emoji_u1f34e.svg")), "<svg/>");
  assert.equal(
    asked[0],
    `https://raw.githubusercontent.com/googlefonts/noto-emoji/${COMMIT}/2D/svg/emoji_u1f34e.svg`,
  );
  assert.equal(asked.length, 2);
  await assert.rejects(get("2D/svg/emoji_u0.svg"), /emoji_u0.svg is not there/);
  assert.equal(asked.length, 3);
  assert.deepEqual(waits, [1000]);
});

test("a request that keeps failing stops the script after its tries", async () => {
  let asked = 0;
  const get = fromGitHub(
    async () => {
      asked++;
      throw new Error("socket hang up");
    },
    async () => {},
  );
  await assert.rejects(get("2D/svg/LICENSE"), /2D\/svg\/LICENSE: socket hang up/);
  assert.equal(asked, 4);
});

/**
 * The bytes whose sum the script pins: Apache's notice as Noto Emoji's folder words it. The test
 * holds it so that the check of the sum is tried without the network.
 */
function readLicense(): Uint8Array {
  const text = `Copyright 2013 Google, Inc. All Rights Reserved.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
`;
  const license = bytes(text);
  assert.equal(createHash("sha256").update(license).digest("hex"), LICENSE_SHA256);
  return license;
}
