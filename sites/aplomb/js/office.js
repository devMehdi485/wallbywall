// The office's data and rules, used by the page, the agents and the visit window.
import { formatPhone, normalizePhone } from "../lib/core/message-parser.js";

export const FACTS = {
  name: "Cabinet Aplomb",
  notice: "Fictional office made for the Wall by Wall demonstration. / Bureau fictif créé pour la démonstration Mur par Mur.",
  area: "Ouagadougou and 40 km around / Ouagadougou et 40 km autour",
  visitPriceXof: 25000,
  reportDelayDays: 2,
  closedOn: "Sunday / dimanche",
  measures: ["wall area", "blocks on site", "cement bags on site", "ring beam poured or not", "photos dated on site"],
};

export class Office {
  /** Read the published reports, newest first. */
  static async reports() {
    const response = await fetch(new URL("../reports.json", import.meta.url));
    if (!response.ok) throw new Error(`The reports answered ${response.status}.`);
    return (await response.json()).reports.sort((a, b) => b.report.date.localeCompare(a.report.date));
  }

  /** The last report of one project. The signature travels as private data, not as text. */
  static async report({ projectCode }) {
    const code = String(projectCode).trim().toUpperCase();
    const own = (await Office.reports()).filter((entry) => entry.report.projectCode === code);
    if (!own.length) return { ok: false, field: "projectCode", reason: "No visit report has this project code." };
    const [last] = own;
    const { engineer, date, builtM2, ringBeamDone, stock, note } = last.report;
    return { ok: true, projectCode: code, date, engineer, wallM2: builtM2, ringBeamDone, blocksOnSite: stock.block, cementBagsOnSite: stock.cement, note, earlierVisits: own.slice(1).map((entry) => entry.report.date), signed: true, sly_data: { visit_report: last } };
  }

  /** The visit rules, the same for the page's form and for the agents. */
  static problem({ projectCode, date }, today = new Date()) {
    if (!/^[A-Z0-9][A-Z0-9-]{3,19}$/i.test(String(projectCode || "").trim())) return { field: "projectCode", reason: "Give a project code of 4 to 20 letters and digits, such as MUR-7K42." };
    const day = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(day.getTime())) return { field: "date", reason: "Give the visit date." };
    const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 2));
    const last = new Date(first.getTime() + 90 * 86400000);
    if (day < first || day > last) return { field: "date", reason: `Choose a date from ${first.toISOString().slice(0, 10)} to ${last.toISOString().slice(0, 10)}.` };
    if (day.getUTCDay() === 0) return { field: "date", reason: "The office is closed on Sunday." };
    return null;
  }

  static contactErrors({ name, phone }) {
    const errors = {};
    if (String(name || "").trim().length < 2) errors.name = "Type your name. / Tapez votre nom.";
    if (normalizePhone(phone).length < 8) errors.phone = "Type a phone number with its country code. / Tapez un numéro avec l'indicatif.";
    return errors;
  }

  /** Demo: the request is kept in this browser only. A real office would post it to its server. */
  static book(request, contact) {
    const reference = `VIS-${Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    const booking = { reference, projectCode: String(request.projectCode).trim().toUpperCase(), date: request.date, priceXof: FACTS.visitPriceXof };
    try {
      const all = JSON.parse(localStorage.getItem("aplomb.requests") || "[]");
      localStorage.setItem("aplomb.requests", JSON.stringify([...all, { ...booking, name: String(contact.name).trim(), phone: formatPhone(contact.phone) }].slice(-20)));
    } catch { /* Storage refused: the reference is still shown. */ }
    return booking;
  }
}
