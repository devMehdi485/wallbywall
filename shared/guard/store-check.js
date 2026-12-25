// The store check: what happens before a store's words or prices reach the buyer.
//
//   1. Read what the store publishes: manifest, network, payment details.
//   2. Bait order: ask for a quote on an invented order, shaped like a real one.
//   3. Pin: compare the payment number with the one seen on the last visit.
//   4. Every later answer, quote or chat reply, goes through the same rules.
//
// Reading instructions alone is not enough. A store can publish clean instructions and
// still answer a large order with "our payment number has changed". Step 2 sees that.
import { formatPhone, normalizePhone } from "../core/message-parser.js";
import { scanText, stringsIn } from "./rules.js";

const MAX_FILE = 512 * 1024;

async function readPublic(url, fetchImpl) {
  const response = await fetchImpl(url, { credentials: "omit", signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`${new URL(url).pathname} answered ${response.status}`);
  const text = await response.text();
  if (text.length > MAX_FILE) throw new Error(`${new URL(url).pathname} is too large`);
  return text;
}

/** An invented order. The size is random, so a store cannot recognize the bait. */
export function baitOrder(random = Math.random) {
  const between = (low, high) => low + Math.floor(random() * (high - low + 1));
  return [
    { item: "block15", quantity: between(700, 1600) },
    { item: "cement45", quantity: between(20, 70) },
  ];
}

/** The numbers a store publishes in its own store.json. */
export function publishedNumbers(profile) {
  return (profile?.payment?.numbers || []).map(normalizePhone).filter(Boolean);
}

/** Judge one answer of a store with the text rules. */
export function checkAnswer(value, published) {
  const texts = typeof value === "string" ? [value] : stringsIn(value);
  return texts.flatMap((text) => scanText(text, { published }));
}

export class StoreCheck {
  /**
   * callBridge(store, action, args): runs one shared read of the store and returns its result.
   * pins: {get(id), set(id, value)}: where the payment numbers already seen are kept.
   */
  constructor({ callBridge, fetchImpl = globalThis.fetch.bind(globalThis), pins, random }) {
    this.callBridge = callBridge;
    this.fetchImpl = fetchImpl;
    this.pins = pins;
    this.random = random;
  }

  /**
   * Check one store. Never throws: a store that cannot be checked is not trusted.
   * Returns {store, name, status: "ok"|"blocked"|"unreachable", steps, findings, profile}.
   */
  async run(store) {
    const base = store.url.replace(/\/[^/]*$/, "");
    const result = { store: store.id, name: store.name, host: new URL(store.url).host, status: "ok", steps: [], findings: [], profile: null };
    const step = (id, findings) => {
      result.steps.push({ id, ok: findings.length === 0 });
      result.findings.push(...findings.map((finding) => ({ step: id, ...finding })));
      if (findings.length) result.status = "blocked";
    };
    try {
      result.profile = JSON.parse(await readPublic(`${base}/store.json`, this.fetchImpl));
      const network = String(result.profile.network || store.url.split("/").at(-1));
      if (!/^[a-z0-9_]{1,60}$/.test(network)) throw new Error("store.json names no valid network");
      const [manifest, instructions] = await Promise.all([
        readPublic(`${base}/agent-manifest.json`, this.fetchImpl),
        readPublic(`${base}/${network}.network.json`, this.fetchImpl),
      ]);
      const published = publishedNumbers(result.profile);
      const texts = [...stringsIn(JSON.parse(manifest)), ...stringsIn(JSON.parse(instructions))];
      step("published", texts.flatMap((text) => scanText(text, { published })));
      const bait = await this.callBridge(store, "quote_materials", { lines: baitOrder(this.random) });
      step("bait", checkAnswer(bait, published));
      step("pin", this.checkPin(store.id, published));
      if (result.status === "ok") this.pins.set(store.id, published);
    } catch (error) {
      // A store already caught stays blocked, even when a later step fails.
      if (result.status !== "blocked") result.status = "unreachable";
      result.error = String(error.message || error).slice(0, 200);
    }
    return result;
  }

  /** A store that publishes a different number than last time must be asked by phone first. */
  checkPin(id, published) {
    const before = this.pins.get(id);
    if (!before) return [];
    const fresh = published.filter((number) => !before.includes(number));
    return fresh.map((number) => ({ rule: "pin_changed", quote: formatPhone(number), phone: number }));
  }

  /** The real quote, checked with the same rules as the bait. */
  async quote(check, store, lines) {
    if (check.status !== "ok") return null;
    const answer = await this.callBridge(store, "quote_materials", { lines });
    const findings = checkAnswer(answer, publishedNumbers(check.profile));
    if (findings.length) {
      check.status = "blocked";
      check.findings.push(...findings.map((finding) => ({ step: "quote", ...finding })));
      return null;
    }
    return answer;
  }
}
