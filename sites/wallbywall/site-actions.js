// What the agents may do on this page. Each action calls the same desk as the buttons.
import { parseMessage } from "./lib/core/message-parser.js";
import { ITEM_IDS } from "./lib/core/method.js";
import { App } from "./js/app.js";

const NO_INPUT = { type: "object", properties: {}, additionalProperties: false };
const LINE = {
  type: "object", additionalProperties: false, required: ["item", "quantity"],
  properties: {
    item: { type: "string", enum: ITEM_IDS, description: "block15 and block20: hollow blocks. cement45: CPA 45, cement35: CPJ 35, in 50 kg bags. rebar8, rebar10, rebar12: 12 m steel bars. sand, gravel: m³." },
    quantity: { type: "number", minimum: 0.1, maximum: 100000 },
    unitPrice: { type: "number", minimum: 1, maximum: 10000000, description: "Price of one piece in CFA francs, if the message gives it." },
  },
};

/** The verdict as the agents read it. */
const answer = () => {
  const { version, verdict, visit, stores, remaining } = App.desk.summary();
  return { ok: true, version, verdict, visit, stores, remaining };
};

export function registerActions(actions) {
  actions.register({
    name: "get_desk",
    description: "Read the desk: the house plan, past transfers, the request being checked, the last visit, what each store said, the wall left to build with the materials it needs, the verdict with every check, page links and the version. Changes nothing. Call it first in each turn.",
    effect: "read",
    inputSchema: NO_INPUT,
    execute: () => App.desk.summary(),
  });
  actions.register({
    name: "check_message",
    description: "Put a new money request on the desk and check it. Use it only when the visitor pastes a message they received, never with the visitor's own question: the request already on the desk is in get_desk. Pass the message exactly as received, in French or English. Code reads the quantities and prices and gives the verdict: pay, ask or wait. Replaces the message on the desk. If the result says nothing was read, use check_lines.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["message"], properties: { message: { type: "string", minLength: 3, maxLength: 4000 } } },
    execute: ({ message }) => {
      // A question passed here by mistake must not wipe the request on the desk.
      if (parseMessage(message).unread) return { ok: false, field: "message", reason: "No material and quantity could be read in this text, so the desk is unchanged. If it is the visitor's own question, answer it from get_desk. If it is a request, use check_lines with the lines you understand." };
      const request = App.desk.setMessage(message);
      return { ...answer(), read: request.lines, statedTotalXof: request.statedTotal, announcesNewNumber: request.saysNewNumber, pressesForSpeed: request.hurry };
    },
  });
  actions.register({
    name: "check_lines",
    description: "Check a list of materials given line by line, when check_message could not read the text or the visitor corrects a line. Replaces the lines on the desk and returns the verdict.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["lines"], properties: { lines: { type: "array", minItems: 1, maxItems: 20, items: LINE } } },
    execute: ({ lines }) => {
      const done = App.desk.setLines(lines);
      return done.ok ? answer() : done;
    },
  });
  actions.register({
    name: "estimate_materials",
    description: "Work out the blocks, cement, steel, sand and gravel for a wall area, with a low, typical and high value. Changes nothing. For any question such as: how many blocks for 60 m² of wall?",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["wallM2"], properties: { wallM2: { type: "number", minimum: 0.1, maximum: 20000 }, ringBeamM3: { type: "number", minimum: 0, maximum: 1000, description: "Ring beam concrete in m³, or leave it out." } } },
    execute: (args) => App.desk.estimate(args),
  });
  actions.register({
    name: "draft_reply",
    description: "Write the polite message to send back to the person who asked for money, from the verdict on the desk. Changes nothing and sends nothing. Give it to the visitor word for word.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["language"], properties: { language: { type: "string", enum: ["fr", "en"] } } },
    execute: ({ language }) => {
      const text = App.desk.reply(language);
      return text ? { ok: true, text } : { ok: false, reason: "There is no request on the desk yet." };
    },
  });
  actions.register({
    name: "record_decision",
    description: "Write the visitor's own decision in the log. A line can never be edited or removed, and the browser asks the visitor first. It sends no money and contacts nobody. Call get_desk first for the version.",
    effect: "irreversible",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["decision", "expectedVersion"],
      properties: {
        decision: { type: "string", enum: ["pay", "ask", "wait"], description: "What the visitor decided, which can differ from the verdict." },
        expectedVersion: { type: "integer", minimum: 1, description: "The version from get_desk." },
      },
    },
    execute: (args) => App.desk.recordDecision(args),
  });
}
