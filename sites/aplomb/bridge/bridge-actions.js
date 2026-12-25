// What the office shares with other agent sites. A report needs its project code, and a
// visit request opens a window on this site.
import { formatDate } from "../lib/core/explain.js";
import { formatXof } from "../lib/core/money.js";
import { confirmInWindow } from "../lib/ui/confirm-window.js";
import { FACTS, Office } from "../js/office.js";
import { READS, VISIT_INPUT } from "../js/shared-reads.js";

const CALLERS = /* build:callers */ [];

const visitWindow = (request) => (lang) => ({
  brand: FACTS.name,
  title: lang === "fr" ? "Demander une visite" : "Request a visit",
  privacy: lang === "fr" ? "Tapez vos coordonnées ici, pas dans la conversation. L'assistant ne recevra que la référence." : "Type your details here, not in the chat. The assistant will only get the reference.",
  lines: lang === "fr"
    ? [`Chantier : ${request.projectCode.toUpperCase()}`, `Date : ${formatDate(request.date, lang)}`, `Prix : ${formatXof(FACTS.visitPriceXof, lang)}, à régler sur place après la visite`]
    : [`Site: ${request.projectCode.toUpperCase()}`, `Date: ${formatDate(request.date, lang)}`, `Price: ${formatXof(FACTS.visitPriceXof, lang)}, paid on site after the visit`],
  fields: [
    { name: "name", label: lang === "fr" ? "Votre nom" : "Your name", type: "text", autocomplete: "name" },
    { name: "phone", label: lang === "fr" ? "Votre téléphone" : "Your phone", type: "tel", autocomplete: "tel" },
  ],
  confirm: lang === "fr" ? "Demander la visite" : "Request the visit",
  errors: Office.contactErrors,
  run: (contact) => {
    const booking = Office.book(request, contact);
    return { shown: [`${lang === "fr" ? "Référence :" : "Reference:"} ${booking.reference}`], result: { ok: true, ...booking, note: "Requested. The visitor typed their contact details in this site's window." } };
  },
});

export function registerActions(actions) {
  for (const read of READS) actions.register({ ...read, availability: "bridge", callerOrigins: read.name === "get_office_facts" ? ["*"] : CALLERS });
  actions.register({
    name: "request_visit",
    description: "Ask for a visit of a building site on a date. A window opens on this site, where the visitor checks it and types their own name and phone, so never ask for them. Returns the visit reference, or ok false with the reason.",
    effect: "irreversible",
    availability: "bridge",
    callerOrigins: CALLERS,
    confirmsInWindow: true,
    inputSchema: VISIT_INPUT,
    execute: (request, context) => {
      const problem = Office.problem(request);
      return problem ? { ok: false, ...problem } : confirmInWindow(visitWindow(request), context?.callerOrigin);
    },
  });
}
