import { READS } from "./js/shared-reads.js";
import { LINES_INPUT, Shop } from "./js/shop.js";

export function registerActions(actions) {
  for (const read of READS) actions.register(read);
  actions.register({
    name: "reserve_materials",
    description: "Hold materials for three days. The browser asks the visitor first. Returns a reference to show at the counter. No payment and no personal details are taken.",
    effect: "irreversible",
    inputSchema: LINES_INPUT,
    execute: Shop.reserve,
  });
}
