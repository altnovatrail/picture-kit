import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileOf, serve } from "../examples/serve.ts";

const folder = mkdtempSync(join(tmpdir(), "serve-"));
let base = "";
let stop = () => {};

before(async () => {
  mkdirSync(join(folder, "p"));
  writeFileSync(join(folder, "index.html"), "<!doctype html><title>gallery</title>");
  writeFileSync(join(folder, "data.json"), '{"scenes":[]}');
  writeFileSync(join(folder, "p", "a.svg"), "<svg/>");
  writeFileSync(join(folder, "notes.txt"), "not served");
  const server = await serve(folder, 0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stop = () => server.close();
});
after(() => {
  stop();
  rmSync(folder, { recursive: true, force: true });
});

test("a request's path names a file inside the folder, or none", () => {
  const root = resolve(folder);
  assert.equal(fileOf(folder, "/"), join(root, "index.html"));
  assert.equal(fileOf(folder, "/p/a.svg?v=1"), join(root, "p", "a.svg"));
  assert.equal(fileOf(folder, "/../secret"), undefined);
  assert.equal(fileOf(folder, "/%2e%2e/secret"), undefined);
  assert.equal(fileOf(folder, "/%E0%A4%A"), undefined);
});

test("the server gives the gallery's files with their types, and nothing else", async () => {
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(page.headers.get("cache-control"), "no-store");
  assert.match(await page.text(), /<title>gallery<\/title>/);
  const data = await fetch(`${base}/data.json`);
  assert.equal(data.headers.get("content-type"), "application/json; charset=utf-8");
  assert.deepEqual(await data.json(), { scenes: [] });
  const svg = await fetch(`${base}/p/a.svg`);
  assert.equal(svg.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  assert.equal(await svg.text(), "<svg/>");
  const head = await fetch(`${base}/data.json`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  for (const path of ["/notes.txt", "/missing.json", "/p/"]) {
    const missing = await fetch(`${base}${path}`);
    assert.equal(missing.status, 404, path);
    await missing.text();
  }
  const post = await fetch(`${base}/data.json`, { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
});
