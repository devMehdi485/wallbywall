// Starts the page, then the agents. The store check stands between the agents and every
// partner site: see lib/guard/partner-gate.js.
import { App } from "./js/app.js";
import { Assistant } from "./lib/ui/assistant.js";
import { PartnerGate } from "./lib/guard/partner-gate.js";

const { desk } = App;

const gate = new PartnerGate({
  before: async (url) => {
    const store = desk.storeAt(url);
    if (!store) return { ok: true };
    const check = await desk.checkStore(store);
    if (check.status === "ok") return { ok: true };
    const rules = [...new Set(check.findings.map((finding) => finding.rule.replaceAll("_", " ")))].join(", ");
    return { ok: false, reason: check.status === "blocked" ? `${check.name} answered a bait order with: ${rules}. Do not order there.` : `${check.name} could not be checked.` };
  },
  inspect: async (url, text, slyData) => {
    const store = desk.storeAt(url);
    if (store) return desk.inspectStoreAnswer(store, text, slyData);
    // The engineer's signed report arrives as private data. The desk verifies it.
    if (slyData.visit_report) await desk.acceptVisit(slyData.visit_report);
    return { ok: true };
  },
});

App.assistant = new Assistant({
  lang: () => App.lang,
  greeting: (lang) => (lang === "fr"
    ? "Bonjour. Collez une demande d'argent pour un chantier, ou demandez-moi de vérifier celle de la page avec l'ingénieur et les magasins."
    : "Hello. Paste a request for building money, or ask me to check the one on this page with the engineer and the stores."),
  dialogs: { record_decision: (args) => App.decisionDialog(args) },
  onEngine: (engine) => gate.install(engine),
});
App.onLang.push(() => App.assistant.refresh());
App.start();
await App.assistant.start();
