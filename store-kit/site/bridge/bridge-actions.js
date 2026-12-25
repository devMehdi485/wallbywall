// What the store shares with other agent sites. Prices are public, so any site may read
// them. A reservation opens a window on this site, for the sites listed as callers.
import { itemName } from "../lib/core/method.js";
import { formatNumber, formatXof } from "../lib/core/money.js";
import { confirmInWindow } from "../lib/ui/confirm-window.js";
import { READS } from "../js/shared-reads.js";
import { LINES_INPUT, PROFILE, Shop } from "../js/shop.js";

const CALLERS = /* build:callers */ [];

const reserveWindow = (args, quote) => (lang) => ({
  brand: PROFILE.name,
  title: lang === "fr" ? "Réserver ces matériaux ?" : "Hold these materials?",
  privacy: lang === "fr" ? "Nous les gardons trois jours. Rien n'est payé ici." : "We keep them for three days. Nothing is paid here.",
  lines: [...quote.lines.map((l) => `${formatNumber(l.quantity, lang)} ${itemName(l.item, lang, l.quantity)}, ${formatXof(l.lineTotal, lang)}`), `${lang === "fr" ? "Livraison :" : "Delivery:"} ${formatXof(quote.delivery, lang)}`, `${lang === "fr" ? "Total :" : "Total:"} ${formatXof(quote.total, lang)}`],
  confirm: lang === "fr" ? "Réserver" : "Hold them",
  run: () => {
    const result = Shop.reserve(args);
    return { shown: [`${lang === "fr" ? "Référence :" : "Reference:"} ${result.reference}`], result };
  },
});

export function registerActions(actions) {
  for (const read of READS) actions.register({ ...read, availability: "bridge", callerOrigins: ["*"] });
  if (!CALLERS.length) return;
  actions.register({
    name: "reserve_materials",
    description: "Hold materials for three days. A window opens on this site, where the visitor confirms. Returns a reference to show at the counter, or ok false with the reason.",
    effect: "irreversible",
    availability: "bridge",
    callerOrigins: CALLERS,
    confirmsInWindow: true,
    inputSchema: LINES_INPUT,
    execute: (args, context) => {
      const quote = Shop.quote(args);
      if (!quote.ok) return quote;
      if (quote.lines.some((line) => !line.enough)) return Shop.reserve(args);
      return confirmInWindow(reserveWindow(args, quote), context?.callerOrigin);
    },
  });
}
