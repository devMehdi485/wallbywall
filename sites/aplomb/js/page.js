import { formatDate } from "../lib/core/explain.js";
import { formatNumber, formatXof } from "../lib/core/money.js";
import { verifyReport } from "../lib/core/signature.js";
import { applyLang, el, langSwitch, pickLang } from "../lib/ui/lang.js";
import { FACTS, Office } from "./office.js";

const $ = (id) => document.getElementById(id);

export class App {
  static lang = pickLang();
  static onLang = [];

  static start() {
    $("lang").replaceWith(langSwitch(App.lang, (lang) => { App.lang = lang; App.show(); App.onLang.forEach((run) => run(lang)); }));
    $("find").addEventListener("submit", (event) => { event.preventDefault(); App.read(); });
    $("visit").addEventListener("submit", (event) => { event.preventDefault(); App.request(); });
    App.show();
  }

  static show() {
    applyLang(App.lang);
    const price = formatXof(FACTS.visitPriceXof, App.lang);
    $("price").textContent = App.lang === "fr" ? `${price} la visite, à Ouagadougou et 40 km autour. Rapport sous ${FACTS.reportDelayDays} jours.` : `${price} a visit, in Ouagadougou and 40 km around. Report within ${FACTS.reportDelayDays} days.`;
    if ($("report").childElementCount) App.read();
  }

  static async read() {
    const fr = App.lang === "fr";
    const answer = await Office.report({ projectCode: $("code").value });
    if (!answer.ok) { $("report").replaceChildren(el("p", fr ? "Aucun rapport pour ce code." : "No report for this code.", "error")); return; }
    const key = await (await fetch(new URL("../public-key.json", import.meta.url))).json();
    const { report, signature } = answer.sly_data.visit_report;
    const valid = await verifyReport(report, signature, key);
    const list = el("dl");
    const rows = [[fr ? "Visite du" : "Visit of", formatDate(answer.date, App.lang)], [fr ? "Mur monté" : "Wall built", `${formatNumber(answer.wallM2, App.lang)} m²`], [fr ? "Parpaings sur place" : "Blocks on site", formatNumber(answer.blocksOnSite, App.lang)], [fr ? "Sacs de ciment sur place" : "Cement bags on site", formatNumber(answer.cementBagsOnSite, App.lang)], [fr ? "Chaînage coulé" : "Ring beam poured", answer.ringBeamDone ? (fr ? "oui" : "yes") : (fr ? "non" : "no")], [fr ? "Ingénieur" : "Engineer", fr ? answer.engineer.replace("(fictional)", "(fictif)") : answer.engineer]];
    for (const [term, value] of rows) list.append(el("dt", term), el("dd", value));
    $("report").replaceChildren(list, el("p", answer.note[App.lang], "note"), el("p", valid ? (fr ? "Signature vérifiée." : "Signature verified.") : (fr ? "Signature incorrecte." : "Wrong signature."), valid ? "signed" : "error"));
  }

  static contact() {
    return { name: $("visit-name").value, phone: $("visit-phone").value };
  }

  /** The name and phone fields of the assistant's confirmation. No agent sees them. */
  static contactForm() {
    const fr = App.lang === "fr";
    const form = el("div");
    const fields = {};
    for (const [name, label, type] of [["name", fr ? "Votre nom" : "Your name", "text"], ["phone", fr ? "Votre téléphone" : "Your phone", "tel"]]) {
      const input = el("input", "", "", { id: `d-${name}`, type, autocomplete: type === "tel" ? "tel" : "name", maxlength: "80", "aria-describedby": `d-${name}-e` });
      input.value = App.contact()[name];
      fields[name] = { input, error: el("p", "", "error", { id: `d-${name}-e` }) };
      form.append(el("label", label, "", { for: input.id }), input, fields[name].error);
    }
    const validate = () => {
      const errors = Office.contactErrors({ name: fields.name.input.value, phone: fields.phone.input.value });
      for (const [name, { input, error }] of Object.entries(fields)) {
        error.textContent = errors[name] || "";
        input.setAttribute("aria-invalid", String(Boolean(errors[name])));
        $(`visit-${name}`).value = input.value;
      }
      const [first] = Object.keys(errors);
      if (first) fields[first].input.focus();
      return !first;
    };
    return { form, validate };
  }

  /** The assistant needs the contact form filled in: it never handles these details. */
  static contactProblem() {
    const [field] = Object.keys(Office.contactErrors(App.contact()));
    return field ? { field, reason: "Type your name and phone in the visit form on this page first. Do not give them in the chat." } : null;
  }

  static request() {
    const values = Object.fromEntries(new FormData($("visit")));
    const problem = Office.problem(values);
    const errors = { ...Office.contactErrors(values), ...(problem ? { [problem.field]: problem.reason } : {}) };
    for (const field of ["projectCode", "date", "name", "phone"]) {
      $(`e-${field}`).textContent = errors[field] || "";
      $("visit").elements[field].setAttribute("aria-invalid", String(Boolean(errors[field])));
    }
    const first = ["projectCode", "date", "name", "phone"].find((field) => errors[field]);
    if (first) { $("visit").elements[first].focus(); return; }
    const booking = Office.book(values, values);
    $("booked").textContent = App.lang === "fr" ? `Visite demandée. Référence : ${booking.reference}. Démonstration : personne ne viendra.` : `Visit requested. Reference: ${booking.reference}. Demonstration: nobody will come.`;
  }
}
