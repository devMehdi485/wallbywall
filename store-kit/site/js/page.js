import { formatDate } from "../lib/core/explain.js";
import { formatPhone } from "../lib/core/message-parser.js";
import { capital, itemName } from "../lib/core/method.js";
import { formatNumber, formatXof } from "../lib/core/money.js";
import { applyLang, el, langSwitch, pickLang } from "../lib/ui/lang.js";
import { quoteNote } from "./quote-note.js";
import { CATALOGUE, PROFILE, Shop } from "./shop.js";

const $ = (id) => document.getElementById(id);

export class App {
  static lang = pickLang();
  static onLang = [];
  static wanted = {};

  static start() {
    $("lang").replaceWith(langSwitch(App.lang, (lang) => { App.lang = lang; App.show(); App.onLang.forEach((run) => run(lang)); }));
    $("order").addEventListener("submit", (event) => event.preventDefault());
    $("order").addEventListener("input", (event) => { App.wanted[event.target.name] = Math.max(0, Number(event.target.value) || 0); App.quote(); });
    App.show();
  }

  static show() {
    const { lang } = App;
    const fr = lang === "fr";
    applyLang(lang);
    $("notice").textContent = PROFILE.notice[lang];
    const { priceXof, freeFromXof } = PROFILE.delivery;
    const delivery = priceXof ? `${fr ? "Livraison" : "Delivery"} ${formatXof(priceXof, lang)}${freeFromXof ? (fr ? `, gratuite dès ${formatXof(freeFromXof, lang)}` : `, free from ${formatXof(freeFromXof, lang)}`) : ""}.` : (fr ? "Livraison gratuite." : "Free delivery.");
    $("facts").textContent = `${PROFILE.city}, ${PROFILE.hours[lang]}. ${fr ? "Prix du" : "Prices of"} ${formatDate(PROFILE.pricesDate, lang)}. ${delivery}`;
    const numbers = PROFILE.payment.numbers.map(formatPhone).join(", ");
    $("payment").textContent = fr ? `Paiement au comptoir${numbers ? ` ou au ${numbers}` : ""}. Nous n'annonçons jamais un nouveau numéro par message.` : `Payment at the counter${numbers ? ` or to ${numbers}` : ""}. We never announce another number by message.`;
    const head = el("tr");
    for (const [text, cls] of fr ? [["Matériau", ""], ["Prix", "n"], ["Stock", "n"], ["Quantité", "n"]] : [["Material", ""], ["Price", "n"], ["Stock", "n"], ["Quantity", "n"]]) head.append(el("th", text, cls, { scope: "col" }));
    const body = el("tbody");
    for (const { item, priceXof: price, stock } of CATALOGUE) {
      const row = el("tr");
      const cell = el("td", "", "n");
      const input = el("input", "", "", { type: "number", min: "0", name: item, inputmode: "decimal", "aria-label": `${fr ? "Quantité" : "Quantity"}, ${itemName(item, lang)}` });
      input.value = App.wanted[item] || "";
      cell.append(input);
      row.append(el("td", capital(itemName(item, lang))), el("td", formatXof(price, lang), "n"), el("td", formatNumber(stock, lang), "n"), cell);
      body.append(row);
    }
    const top = el("thead");
    top.append(head);
    $("catalogue").replaceChildren(top, body);
    App.quote();
  }

  static lines() {
    return Object.entries(App.wanted).filter(([, quantity]) => quantity > 0).map(([item, quantity]) => ({ item, quantity }));
  }

  static quote() {
    const { lang } = App;
    const fr = lang === "fr";
    const lines = App.lines();
    if (!lines.length) { $("quote").replaceChildren(el("p", fr ? "Tapez des quantités pour voir le total." : "Type quantities to see the total.", "muted")); return; }
    const quote = Shop.quote({ lines });
    const list = el("ul");
    const add = (name, amount, cls = "") => { const row = el("li", "", cls); row.append(el("span", name), el("span", formatXof(amount, lang))); list.append(row); };
    for (const line of quote.lines) add(`${formatNumber(line.quantity, lang)} ${itemName(line.item, lang, line.quantity)}`, line.lineTotal);
    add(fr ? "Livraison" : "Delivery", quote.delivery);
    add("Total", quote.total, "total");
    const hold = el("button", fr ? "Réserver pour trois jours" : "Hold for three days", "primary", { type: "button" });
    hold.addEventListener("click", () => App.reserve(lines));
    const short = quote.lines.filter((line) => !line.enough).map((line) => el("p", fr ? `Il reste ${formatNumber(line.available, lang)} ${itemName(line.item, lang)}.` : `${formatNumber(line.available, lang)} ${itemName(line.item, lang)} left.`, "short"));
    hold.disabled = short.length > 0;
    $("quote").replaceChildren(list, ...short, el("p", quoteNote(quote, PROFILE, lang), "small muted"), hold);
  }

  static dialog(args, lang = App.lang) {
    const fr = lang === "fr";
    const quote = Shop.quote(args);
    if (!quote.ok) return { refusal: quote.reason };
    return {
      title: fr ? "Réserver ces matériaux ?" : "Hold these materials?", sentence: fr ? "Nous les gardons trois jours. Rien n'est payé ici." : "We keep them for three days. Nothing is paid here.",
      confirm: fr ? "Réserver" : "Hold them", decline: fr ? "Ne pas réserver" : "Do not hold",
      details: Object.fromEntries([...quote.lines.map((l) => [capital(itemName(l.item, lang)), `${formatNumber(l.quantity, lang)} × ${formatXof(l.unitPrice, lang)}`]), ["Total", formatXof(quote.total, lang)]]),
    };
  }

  static async reserve(lines) {
    const args = { lines };
    if (!(await App.assistant.openDialog(App.dialog(args), { action: "reserve_materials", origin: location.origin, effect: "irreversible", arguments: args }))) return;
    const done = Shop.reserve(args);
    $("quote").append(el("p", done.ok ? `${App.lang === "fr" ? "Réservé. Référence à montrer au comptoir :" : "Held. Reference to show at the counter:"} ${done.reference}` : done.reason, "", { role: "status" }));
  }
}
