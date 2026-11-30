// node examples/serve.ts <folder> [port]: serves the files of a folder — the gallery that
// examples/gallery.ts builds — at http://127.0.0.1:<port>/, 5180 unless told otherwise, until it
// is stopped. It answers only on the loopback address, only GET and HEAD, and only files inside
// the folder, so it serves nothing else of the machine. Inside VS Code's devcontainer, VS Code
// forwards the port and $BROWSER opens the address in a browser outside the container.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { extname, resolve, sep } from "node:path";

/** The port the gallery is served on when none is given. */
export const PORT = 5180;
const HOST = "127.0.0.1";

/** The type of each file the gallery holds, by its extension. */
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
};

/** fileOf is the path of the file a request's path names inside the folder, or none outside it. */
export function fileOf(folder: string, path: string): string | undefined {
  let name: string;
  try {
    name = decodeURIComponent(path.split("?")[0] ?? "");
  } catch {
    return undefined;
  }
  if (name.endsWith("/")) name += "index.html";
  const root = resolve(folder);
  const file = resolve(root, `.${name}`);
  return file.startsWith(root + sep) ? file : undefined;
}

/** serve answers with the files of a folder on the loopback address; port 0 takes a free one. */
export function serve(folder: string, port: number = PORT): Promise<Server> {
  const server = createServer(async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const file = fileOf(folder, request.url ?? "/");
    const type = file === undefined ? undefined : TYPES[extname(file)];
    let body: Buffer | undefined;
    if (file !== undefined && type !== undefined)
      body = await readFile(file).catch(() => undefined);
    if (body === undefined || type === undefined) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found\n");
      return;
    }
    // A gallery built again is seen at once, not a copy the browser kept.
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    response.end(request.method === "HEAD" ? undefined : body);
  });
  return new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(port, HOST, () => done(server));
  });
}

if (import.meta.main) {
  const [folder, port] = process.argv.slice(2);
  if (!folder) throw new Error("usage: serve.ts <folder> [port]");
  const server = await serve(folder, port === undefined ? PORT : Number(port));
  const address = server.address();
  const url = `http://${HOST}:${typeof address === "object" && address ? address.port : port}/`;
  console.log(`The gallery is at ${url} — Ctrl+C stops the server.`);
  const browser = process.env.BROWSER;
  if (browser) {
    // A browser that does not start leaves the address above to open by hand.
    const opener = spawn(browser, [url], { stdio: "ignore", detached: true });
    opener.on("error", () => {});
    opener.unref();
  }
}
