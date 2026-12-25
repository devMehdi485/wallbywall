import { METHOD, PRICE_CAPS } from "../lib/core/method.js";
import { formatNumber, formatXof } from "../lib/core/money.js";
import { applyLang, el, langSwitch, pickLang } from "../lib/ui/lang.js";

const NAMES = {
  blocksPerM2: { fr: "Parpaings par m²", en: "Blocks per m²" }, blockLoss: { fr: "Casse", en: "Breakage" },
  mortarPerM2: { fr: "Mortier de pose", en: "Laying mortar" }, mortarCement: { fr: "Ciment du mortier", en: "Cement in mortar" },
  mortarSand: { fr: "Sable du mortier", en: "Sand in mortar" }, concreteCement: { fr: "Ciment du béton", en: "Cement in concrete" },
  concreteSand: { fr: "Sable du béton", en: "Sand in concrete" }, concreteGravel: { fr: "Gravier du béton", en: "Gravel in concrete" },
  ringBeamSteel: { fr: "Acier du chaînage", en: "Steel in the ring beam" },
};
const UNITS = { "blocks/m²": { fr: "par m²", en: "per m²" }, share: { fr: "%", en: "%" } };

function show(lang) {
  applyLang(lang);
  document.title = lang === "fr" ? "La méthode · Mur par Mur" : "The method · Wall by Wall";
  const head = el("tr");
  for (const text of lang === "fr" ? ["Valeur", "Bas", "Courant", "Haut", "Unité", "Origine"] : ["Value", "Low", "Typical", "High", "Unit", "Origin"]) head.append(el("th", text, "", { scope: "col" }));
  const body = el("tbody");
  for (const [id, c] of Object.entries(METHOD.coefficients)) {
    const row = el("tr");
    const name = el("td", NAMES[id][lang]);
    name.append(el("br"), el("span", lang === "fr" ? c.noteFr : c.note, "small muted"));
    const number = (value) => new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US", { maximumFractionDigits: 3 }).format(c.unit === "share" ? value * 100 : value);
    const origin = el("td");
    if (c.source) origin.append(el("a", new URL(c.source).host.replace(/^www\./, ""), "", { href: c.source, rel: "noopener" }));
    else origin.textContent = lang === "fr" ? "Hypothèse" : "Assumption";
    if (c.basis === "margin") origin.append(el("br"), el("span", lang === "fr" ? "et notre marge" : "and our margin", "small muted"));
    row.append(name, el("td", number(c.low)), el("td", number(c.typical)), el("td", number(c.high)), el("td", UNITS[c.unit]?.[lang] || c.unit), origin);
    body.append(row);
  }
  const top = el("thead");
  top.append(head);
  document.getElementById("coefficients").replaceChildren(top, body);
  const { perBag } = PRICE_CAPS;
  const caps = document.getElementById("caps");
  caps.textContent = lang === "fr"
    ? `Le ciment a un prix plafond officiel au Burkina Faso : ${formatXof(perBag.cement45, lang)} le sac de CPA 45 et ${formatXof(perBag.cement35, lang)} le sac de CPJ 35 (${formatNumber(METHOD.bagKg, lang)} kg). `
    : `Cement has an official ceiling price in Burkina Faso: ${formatXof(perBag.cement45, lang)} for a ${METHOD.bagKg} kg bag of CPA 45 and ${formatXof(perBag.cement35, lang)} for CPJ 35. `;
  caps.append(el("a", lang === "fr" ? "Article de presse, juin 2026" : "Press article, June 2026", "", { href: PRICE_CAPS.source, rel: "noopener" }));
}

document.getElementById("lang").replaceWith(langSwitch(pickLang(), show));
show(pickLang());
