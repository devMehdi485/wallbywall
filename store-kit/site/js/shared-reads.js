import { LINES_INPUT, Shop } from "./shop.js";

export const READS = [
  {
    name: "get_catalogue",
    description: "Read the store's materials, prices in CFA francs, stock, price date, hours, delivery and published payment numbers. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: Shop.catalogue,
  },
  {
    name: "quote_materials",
    description: "Price a list of materials: unit price, line totals, stock, delivery and total in CFA francs. Changes nothing and reserves nothing.",
    effect: "read",
    slyData: { reads: [], writes: ["quote"] },
    inputSchema: LINES_INPUT,
    execute: Shop.quote,
  },
];
