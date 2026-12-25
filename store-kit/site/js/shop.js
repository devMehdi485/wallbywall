// The store's rules, used by its page, its agents and the sites that ask it for a quote.
import { ITEMS, ITEM_IDS } from "../lib/core/method.js";
import { quoteNote } from "./quote-note.js";
import { PROFILE, CATALOGUE } from "./data.js";

export { PROFILE, CATALOGUE };

export const LINES_INPUT = {
  type: "object", additionalProperties: false, required: ["lines"],
  properties: {
    lines: {
      type: "array", minItems: 1, maxItems: 20,
      items: {
        type: "object", additionalProperties: false, required: ["item", "quantity"],
        properties: {
          item: { type: "string", enum: ITEM_IDS, description: "block15 and block20: hollow blocks. cement45: CPA 45, cement35: CPJ 35, 50 kg bags. rebar8, rebar10, rebar12: 12 m steel bars. sand, gravel: m³." },
          quantity: { type: "number", minimum: 0.1, maximum: 100000 },
        },
      },
    },
  },
};

export class Shop {
  static catalogue() {
    return { store: PROFILE.name, city: PROFILE.city, demo: PROFILE.demo, pricesDate: PROFILE.pricesDate, hours: PROFILE.hours, delivery: PROFILE.delivery, payment: PROFILE.payment, items: CATALOGUE.map((entry) => ({ ...entry, unit: ITEMS[entry.item].unit })) };
  }

  /** Price a list. What the store does not sell is listed apart, never guessed. */
  static quote({ lines }) {
    const priced = [];
    const notSold = [];
    for (const { item, quantity } of lines) {
      const entry = CATALOGUE.find((candidate) => candidate.item === item);
      if (!entry) { notSold.push(item); continue; }
      priced.push({ item, quantity, unitPrice: entry.priceXof, lineTotal: Math.round(quantity * entry.priceXof), available: entry.stock, enough: entry.stock >= quantity });
    }
    if (!priced.length) return { ok: false, reason: "This store sells none of these materials.", notSold };
    const goods = priced.reduce((total, line) => total + line.lineTotal, 0);
    const { priceXof, freeFromXof } = PROFILE.delivery;
    const delivery = freeFromXof && goods >= freeFromXof ? 0 : priceXof;
    const quote = { ok: true, store: PROFILE.name, pricesDate: PROFILE.pricesDate, currency: "XOF", lines: priced, notSold, goods, delivery, total: goods + delivery };
    quote.note = quoteNote(quote, PROFILE);
    // The same quote as private data, so the calling site can check it by code.
    quote.sly_data = { quote: { lines: priced, total: quote.total, pricesDate: PROFILE.pricesDate } };
    return quote;
  }

  /** Demo: a reservation is a reference to show at the counter. No name is asked. */
  static reserve({ lines }) {
    const quote = Shop.quote({ lines });
    if (!quote.ok) return quote;
    const short = quote.lines.filter((line) => !line.enough);
    if (short.length) return { ok: false, field: "lines", reason: `Not enough stock: ${short.map((l) => `${l.available} ${ITEMS[l.item].en} left`).join(", ")}.` };
    const reference = `${PROFILE.id.slice(0, 3).toUpperCase()}-${Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    return { ok: true, reference, total: quote.total, lines: quote.lines.map(({ item, quantity, unitPrice }) => ({ item, quantity, unitPrice })), heldForDays: 3, note: "Show this reference at the counter. Nothing has been paid." };
  }
}
