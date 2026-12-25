import { App } from "./js/page.js";
import { FACTS, Office } from "./js/office.js";
import { READS, VISIT_INPUT } from "./js/shared-reads.js";

export function registerActions(actions) {
  for (const read of READS) actions.register(read);
  actions.register({
    name: "request_visit",
    description: "Ask for a visit of a building site on a date. The browser asks the visitor to confirm and to type their own name and phone there, so never ask for them in the chat. Returns the visit reference.",
    effect: "irreversible",
    inputSchema: VISIT_INPUT,
    execute: (args) => {
      const problem = Office.problem(args) || App.contactProblem();
      if (problem) return { ok: false, ...problem };
      return { ok: true, ...Office.book(args, App.contact()), payment: `${FACTS.visitPriceXof} CFA francs, paid to the engineer on site after the visit.` };
    },
  });
}
