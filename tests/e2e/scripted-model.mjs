// A stand-in for the visitor's AI provider. A script decides each answer, so the test
// checks the site around the model: consent, the store check, private data, dialogs.
import { createServer } from "node:http";

/** Sort a request into what a script needs: which agent, which tools, what came back. */
export function readRequest(body) {
  const system = body.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
  const lastUser = body.messages.findLastIndex((m) => m.role === "user");
  const results = body.messages.slice(lastUser + 1).filter((m) => m.role === "tool").map((m) => String(m.content));
  return { system, results, step: results.length, tools: (body.tools || []).map((t) => t.function.name), text: JSON.stringify(body) };
}

const chunk = (delta, finish = null) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;

function stream(answer) {
  if (typeof answer === "string") return `${chunk({ role: "assistant", content: answer })}${chunk({}, "stop")}data: [DONE]\n\n`;
  const [name, args] = answer;
  return `${chunk({ role: "assistant", tool_calls: [{ index: 0, id: `call_${Math.random().toString(36).slice(2)}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] })}${chunk({}, "tool_calls")}data: [DONE]\n\n`;
}

/**
 * Start a provider on this computer for one browser context.
 * script(request) returns a text, or [tool name, arguments]. Returns every request seen.
 */
export async function useScriptedModel(context, script) {
  const seen = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const server = createServer(async (request, response) => {
    if (request.method !== "POST") { response.writeHead(200, { ...headers, "content-type": "application/json" }).end('{"data":[]}'); return; }
    const parts = [];
    for await (const part of request) parts.push(part);
    const read = readRequest(JSON.parse(Buffer.concat(parts).toString("utf8")));
    seen.push(read);
    response.writeHead(200, { ...headers, "content-type": "text/event-stream" }).end(stream(script(read)));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.on("close", () => server.close());
  await context.addInitScript((router) => {
    sessionStorage.setItem("nsweb-byok-tab-key", "test-key");
    sessionStorage.setItem("nsweb-byok-router", router);
    sessionStorage.setItem("nsweb-byok-model", "scripted");
  }, `http://127.0.0.1:${server.address().port}/v1`);
  return seen;
}
