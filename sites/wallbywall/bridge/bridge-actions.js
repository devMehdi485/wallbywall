// What this site shares with every other agent site: the counting method.
import { estimate } from "../lib/core/quantities.js";
import { METHOD, namesOf, PRICE_CAPS } from "../lib/core/method.js";

export function registerActions(actions) {
  actions.register({
    name: "estimate_materials",
    description: "Work out the blocks, cement, steel, sand and gravel for a wall area, with a low, typical and high value. Changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", additionalProperties: false, required: ["wallM2"], properties: { wallM2: { type: "number", minimum: 0.1, maximum: 20000 }, ringBeamM3: { type: "number", minimum: 0, maximum: 1000 } } },
    execute: ({ wallM2, ringBeamM3 = 0 }) => {
      const need = estimate({ wallM2, beamM3: ringBeamM3 });
      return { ok: true, wallM2, ringBeamM3, need, names: namesOf(Object.keys(need)), cementCeilingXofPerBag: PRICE_CAPS.perBag, reviewedByEngineer: METHOD.reviewedByEngineer, scope: METHOD.scope };
    },
  });
}
