// Builds one agent site: its files, the shared code, the pinned runtime, the manifest, the
// checked network and the host headers. build.mjs and build-store.mjs both use it.
import { execFile } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SKILL = path.join(ROOT, "vendor/skills/agentify-website");
const run = promisify(execFile);
const ROUTER = "https://api.otari.ai/api/v1";

/** The manifest every site of this project publishes, in the MVP Profile's format. */
function manifest(site, origins) {
  const peers = site.peers.map((id) => origins[id]);
  return {
    brand: site.brand,
    networks: [{ name: site.network, front_man: site.frontMan, hocon: `./${site.network}.network.json`, description: site.description, tags: site.tags, sample_queries: site.sampleQueries }],
    llm_router: { base_url: ROUTER, mock: false, byok_router: ROUTER },
    allowed_peers: peers,
    peer_policy: { mode: "closed", deny_origins: [], note: peers.length ? "Only the listed sites, each after the visitor agrees." : "This site calls no other site." },
    agent_mcp: { protocol: "nsdeploy-agent-mcp/v1", network: site.network, front_man: site.frontMan, available: false, reason: "This is a static site. A public MCP server needs an application host." },
    theme: { primary: site.primary },
    linking: { protocol: "nsdeploy-link/v1", exports: [{ network: site.network, front_man: site.frontMan, aliases: [...new Set([site.network, site.frontMan])], url: site.network }], imports: [], link_updates: { mode: "browser-local" } },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: site.agentTools },
  };
}

/** The headers other agent sites need, in the format of Cloudflare Pages and Netlify. */
function headers(site, publicFiles) {
  const open = ["/agent-manifest.json", `/${site.network}.network.json`, "/links.json", "/agent-mcp.json", "/.well-known/nsdeploy.json", "/.well-known/nsdeploy-agent.json", ...publicFiles.map((f) => `/${f}`)];
  return [
    "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n",
    ...open.map((file) => `${file}\n  Access-Control-Allow-Origin: *\n`),
    "/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'\n",
  ].join("\n");
}

async function textFiles(folder) {
  const entries = await readdir(folder, { withFileTypes: true, recursive: true });
  return entries.filter((e) => e.isFile() && /\.(?:html|js|json|css|hocon|txt|svg)$/.test(e.name)).map((e) => path.join(e.parentPath, e.name));
}

/**
 * site: site.json, plus {sources: [folders, later ones win], fill: {placeholder: text},
 * publicFiles: [names served to other sites], callers: [origins]}.
 */
export async function buildSite(site, origins, target) {
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  for (const source of site.sources) await cp(source, target, { recursive: true, filter: (file) => !/reports\.source\.json$|site\.json$/.test(file) });
  await cp(path.join(ROOT, "shared"), path.join(target, "lib"), { recursive: true });
  for (const [name, text] of Object.entries(site.files || {})) await writeFile(path.join(target, name), text);

  const fill = (text) => text
    .replace(/\{\{url:([\w-]+)\}\}/g, (_, id) => `${origins[id]}/${site.networks[id]}`)
    .replace(/\{\{origin:([\w-]+)\}\}/g, (_, id) => origins[id])
    .replace(/\{\{(\w+)\}\}/g, (all, key) => site.fill?.[key] ?? all)
    .replace("/* build:callers */ []", JSON.stringify(site.callers || []))
    .replace("/* build:config */ null", JSON.stringify(site.config ?? null, null, 2));
  for (const file of await textFiles(target)) {
    const before = await readFile(file, "utf8");
    const after = fill(before);
    if (after !== before) await writeFile(file, after);
  }

  await cp(path.join(SKILL, "runtime"), path.join(target, "runtime"), { recursive: true });
  const { parseHocon } = await import(pathToFileURL(path.join(SKILL, "runtime/hocon.js")).href);
  const hocon = path.join(target, `${site.network}.hocon`);
  await writeFile(hocon, await readFile(path.join(target, "network.hocon"), "utf8"));
  await rm(path.join(target, "network.hocon"));
  const complete = { ...site, sampleQueries: parseHocon(await readFile(hocon, "utf8")).metadata.sample_queries };
  await writeFile(path.join(target, "agent-manifest.json"), `${JSON.stringify(manifest(complete, origins), null, 2)}\n`);
  await writeFile(path.join(target, "links.json"), `${JSON.stringify({ version: 1, networks: { [site.network]: {} } }, null, 2)}\n`);
  try {
    const { stdout } = await run(process.execPath, [path.join(SKILL, "scripts/build_network.mjs"), hocon, "--manifest", path.join(target, "agent-manifest.json")]);
    const warnings = stdout.split("\n").filter((line) => /warn/i.test(line));
    await writeFile(path.join(target, "_headers"), headers(site, site.publicFiles || []));
    return { id: site.id, warnings };
  } catch (error) {
    throw new Error(`${site.id}: the official network check failed.\n${error.stdout || ""}${error.stderr || error.message}`);
  }
}
