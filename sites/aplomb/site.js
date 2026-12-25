import { App } from "./js/page.js";
import { FACTS, Office } from "./js/office.js";
import { formatDate } from "./lib/core/explain.js";
import { formatXof } from "./lib/core/money.js";
import { Assistant } from "./lib/ui/assistant.js";

App.start();
const assistant = new Assistant({
  lang: () => App.lang,
  greeting: (lang) => (lang === "fr" ? "Bonjour. Donnez-moi un code de chantier et je lis le dernier rapport de visite." : "Hello. Give me a project code and I will read the last visit report."),
  dialogs: {
    request_visit: (args, lang) => {
      const problem = Office.problem(args);
      if (problem) return { refusal: problem.reason };
      const fr = lang === "fr";
      return {
        ...App.contactForm(),
        title: fr ? "Demander cette visite ?" : "Request this visit?", sentence: fr ? "Vos coordonnées vont au bureau, pas à l'assistant." : "Your contact details go to the office, not to the assistant.",
        confirm: fr ? "Demander la visite" : "Request the visit", decline: fr ? "Ne pas demander" : "Do not request",
        details: { [fr ? "Chantier" : "Site"]: args.projectCode, Date: formatDate(args.date, lang), [fr ? "Prix" : "Price"]: formatXof(FACTS.visitPriceXof, lang) },
      };
    },
  },
});
App.onLang.push(() => assistant.refresh());
await assistant.start();
