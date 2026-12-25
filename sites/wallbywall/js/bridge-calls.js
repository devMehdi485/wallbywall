// Reads another site's shared data with the official action bridge, without any AI key.
// The other site decides what it shares: its code runs on its own origin, in a hidden
// frame, and only the answer comes back.
import { ActionBridgeClient } from "../runtime/action-transport.js";

export async function callBridge(networkUrl, name, args) {
  const base = networkUrl.replace(/\/[^/]*$/, "");
  const client = new ActionBridgeClient(`${base}/bridge/action-bridge.html`, new URL(networkUrl).host);
  try {
    await client.connect();
    return await client.request("execute", { name, args, requestId: crypto.randomUUID(), slyData: {} });
  } finally {
    client.dispose();
  }
}
