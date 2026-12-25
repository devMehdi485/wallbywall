// A small local server that applies each site's own _headers file, as the host will. So a
// missing header shows up here, not after the deployment.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2" };

/** Read "path, then indented Name: value lines" blocks. Only exact paths and /* are used. */
export function parseHeaders(text) {
  const rules = [];
  for (const line of text.split("\n")) {
    if (/^\S/.test(line)) rules.push({ path: line.trim(), headers: {} });
    else if (line.includes(":")) rules.at(-1).headers[line.slice(0, line.indexOf(":")).trim()] = line.slice(line.indexOf(":") + 1).trim();
  }
  return rules;
}

export async function serveFolder(folder, port, host = "127.0.0.1") {
  const root = path.resolve(folder);
  const rules = parseHeaders(await readFile(path.join(root, "_headers"), "utf8"));
  const server = createServer(async (request, response) => {
    try {
      let name = decodeURIComponent(new URL(request.url, "http://x").pathname);
      if (name.endsWith("/")) name += "index.html";
      const file = path.join(root, name);
      if (!file.startsWith(root + path.sep) || name === "/_headers") throw new Error("outside");
      const body = await readFile(file);
      const headers = { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" };
      for (const rule of rules) if (rule.path === "/*" || rule.path === name) Object.assign(headers, rule.headers);
      response.writeHead(200, headers).end(request.method === "HEAD" ? undefined : body);
    } catch {
      response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
    }
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
  return server;
}
