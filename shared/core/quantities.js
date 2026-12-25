// How much material a piece of work needs. Pure arithmetic: no page, no network, no model.
import { ITEMS, METHOD } from "./method.js";

const C = METHOD.coefficients;
const LEVELS = ["low", "typical", "high"];

/** Build {low, typical, high} by running one formula at each level. */
const range = (formula) => Object.fromEntries(LEVELS.map((level) => [level, formula(level)]));

/** Round up to whole pieces, ignoring floating-point dust such as 610.0000000001. */
export const wholeUp = (value) => Math.max(0, Math.ceil(value - 1e-6));
const oneDecimalUp = (value) => Math.max(0, Math.ceil(value * 10 - 1e-6) / 10);

/** The wall area of a plan, in m², without doors and windows. */
export function wallArea(plan) {
  return Math.max(0, wallLength(plan) * plan.heightM - plan.openingsM2);
}

/** Outer walls once round the house, plus the inner walls. */
export function wallLength(plan) {
  return 2 * (plan.lengthM + plan.widthM) + plan.innerWallsM;
}

/** Concrete in the ring beam that runs on top of every wall, in m³. */
export function ringBeamVolume(plan) {
  return wallLength(plan) * plan.beamWidthM * plan.beamHeightM;
}

/** Mass of one 12 m bar, in kg. */
export function barMass(diameter) {
  return METHOD.barKgPerM[diameter] * METHOD.barLengthM;
}

/**
 * Raw needs for an amount of work, before stock and before rounding.
 * wallM2: wall still to lay. beamM3: ring beam still to pour.
 */
export function rawNeeds({ wallM2 = 0, beamM3 = 0 }) {
  return {
    block: range((l) => wallM2 * C.blocksPerM2[l] * (1 + C.blockLoss[l])),
    cement: range((l) => (wallM2 * C.mortarPerM2[l] * C.mortarCement[l] + beamM3 * C.concreteCement[l]) / METHOD.bagKg),
    steelKg: range((l) => beamM3 * C.ringBeamSteel[l]),
    sand: range((l) => wallM2 * C.mortarPerM2[l] * C.mortarSand[l] + beamM3 * C.concreteSand[l]),
    gravel: range((l) => beamM3 * C.concreteGravel[l]),
  };
}

/**
 * Whole pieces to buy for one item, after what is already on site.
 * stock: {block, cement, steelKg, sand, gravel} still unused on site.
 */
export function needForItem(itemId, needs, stock = {}) {
  const { family } = ITEMS[itemId];
  if (family === "steel") {
    const mass = barMass(Number(itemId.replace("rebar", "")));
    return range((l) => wholeUp((needs.steelKg[l] - (stock.steelKg || 0)) / mass));
  }
  const round = family === "sand" || family === "gravel" ? oneDecimalUp : wholeUp;
  return range((l) => round(needs[family][l] - (stock[family] || 0)));
}

/**
 * Everything the walls of a project still need.
 * builtM2 and beamDone come from the engineer's visit, stock from the same visit.
 */
export function remainingNeeds(plan, { builtM2 = 0, beamDone = false, stock = {} } = {}) {
  const totalM2 = wallArea(plan);
  const leftM2 = Math.max(0, totalM2 - builtM2);
  const beamM3 = beamDone ? 0 : ringBeamVolume(plan);
  const needs = rawNeeds({ wallM2: leftM2, beamM3 });
  return {
    totalM2, builtM2: Math.min(builtM2, totalM2), leftM2, beamM3, needs,
    forItem: (itemId) => needForItem(itemId, needs, stock),
  };
}

/** A stand-alone estimate, for "how many blocks for 60 m² of wall?". */
export function estimate({ wallM2 = 0, beamM3 = 0 }) {
  const needs = rawNeeds({ wallM2, beamM3 });
  const pick = ["block15", "cement45", "rebar10", "sand", "gravel"];
  return Object.fromEntries(pick
    .map((id) => [id, needForItem(id, needs)])
    .filter(([, need]) => need.high > 0));
}
