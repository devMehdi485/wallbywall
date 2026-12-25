// The counting method: every coefficient the site uses, with its range and where it
// comes from. This is the single source: the page, the agents, the public method.json
// and the method page all read it.
//
// Each quantity has a low, a typical and a high value. The site only questions a request
// above the HIGH value, so an honest builder with a wasteful site is not questioned.
// "guide": the value comes from the quantity-surveying guide linked beside it.
// "margin": the guide gives the lower values and the high one is our own safety margin.
// "assumption": our own estimate. See docs/SOURCES.md for what was read, and how.

export const METHOD = {
  version: "1.0",
  updated: "2026-12-25",
  reviewedByEngineer: false,
  // The guides were read through search extracts, not on the pages themselves.
  confirmedOnPage: false,
  scope: "Single-storey walls in 40 x 20 cm hollow blocks, with their mortar and ring beam. Pre-estimate only: it does not size a structure.",
  coefficients: {
    blocksPerM2: {
      low: 12.5, typical: 12.5, high: 12.5, unit: "blocks/m²", basis: "guide",
      note: "A 40 x 20 cm face covers 0.08 m². Joints are not deducted.",
      noteFr: "Une face de 40 x 20 cm couvre 0,08 m². Les joints ne sont pas déduits.",
      source: "https://www.f2cadacademy.com/2026/11/nombre-agglos-maison-3-chambres.html",
    },
    blockLoss: {
      low: 0, typical: 0.05, high: 0.1, unit: "share", basis: "margin",
      note: "Breakage and offcuts. The guide adds 5%; we accept up to 10%.",
      noteFr: "Casse et chutes. Le guide ajoute 5 % ; nous acceptons jusqu'à 10 %.",
      source: "https://www.f2cadacademy.com/2026/11/nombre-agglos-maison-3-chambres.html",
    },
    mortarPerM2: {
      low: 0.012, typical: 0.025, high: 0.035, unit: "m³/m²", basis: "margin",
      note: "Laying mortar for a 15 cm wall. Guides give from 0.012 to 0.030, so the range is wide.",
      noteFr: "Mortier de pose d'un mur de 15 cm. Les guides donnent de 0,012 à 0,030, d'où la fourchette large.",
      source: "https://www.axumix.com/articles/estimateur-materiaux-gros-oeuvre-ratios-beton-ferraillage",
    },
    mortarCement: {
      low: 300, typical: 300, high: 300, unit: "kg/m³", basis: "guide",
      note: "Cement in laying mortar.",
      noteFr: "Dosage en ciment du mortier de pose.",
      source: "https://www.axumix.com/articles/estimateur-materiaux-gros-oeuvre-ratios-beton-ferraillage",
    },
    mortarSand: {
      low: 1, typical: 1.05, high: 1.15, unit: "m³/m³", basis: "assumption",
      note: "Sand per cubic metre of mortar.",
      noteFr: "Sable par mètre cube de mortier.",
    },
    concreteCement: {
      low: 350, typical: 350, high: 350, unit: "kg/m³", basis: "guide",
      note: "Cement in reinforced concrete: seven bags per cubic metre.",
      noteFr: "Dosage en ciment du béton armé : sept sacs par mètre cube.",
      source: "https://www.axumix.com/articles/estimateur-materiaux-gros-oeuvre-ratios-beton-ferraillage",
    },
    concreteSand: {
      low: 0.4, typical: 0.42, high: 0.46, unit: "m³/m³", basis: "margin",
      note: "Sand per cubic metre of concrete. The guide gives 0.42.",
      noteFr: "Sable par mètre cube de béton. Le guide donne 0,42.",
      source: "https://www.axumix.com/articles/estimateur-materiaux-gros-oeuvre-ratios-beton-ferraillage",
    },
    concreteGravel: {
      low: 0.8, typical: 0.82, high: 0.9, unit: "m³/m³", basis: "margin",
      note: "Gravel per cubic metre of concrete. The guide gives 0.82.",
      noteFr: "Gravier par mètre cube de béton. Le guide donne 0,82.",
      source: "https://www.axumix.com/articles/estimateur-materiaux-gros-oeuvre-ratios-beton-ferraillage",
    },
    ringBeamSteel: {
      low: 80, typical: 100, high: 120, unit: "kg/m³", basis: "guide",
      note: "Steel in a ring beam.",
      noteFr: "Acier d'un chaînage.",
      source: "https://foidora.com/guides/ratio-acier-beton-arme",
    },
  },
  // Physical constants, not estimates.
  bagKg: 50,
  barLengthM: 12,
  // Mass per metre of a round steel bar: d² / 162 (d in mm).
  barKgPerM: { 8: 0.395, 10: 0.617, 12: 0.888 },
};

// Official ceiling prices, kept apart because they change by decree, not by site.
export const PRICE_CAPS = {
  country: "BF",
  currency: "XOF",
  legalText: "Arrêté n°2024-00523/MICA/SG/DGC, 13 December 2024",
  lastConfirmed: "2026-06-11",
  sources: ["https://www.lobspaalga.com/2026/04/15/85781/", "https://www.lobspaalga.com/2026/06/11/ciment-des-mesures-fortes-pour-juguler-la-penurie-au-burkina-faso/"],
  source: "https://www.yessouan.ci/Penurie-de-ciment-au-Burkina-Faso-l-Etat-saisit-les-camions-sans-documents_a8596.html",
  perTonne: { cement45: 115000, cement35: 100000 },
  perBag: { cement45: 5750, cement35: 5000 },
};

/** The materials the site knows how to check. */
export const ITEMS = {
  block15: { unit: "block", family: "block", en: "15 cm blocks", fr: "parpaings de 15", enOne: "15 cm block", frOne: "parpaing de 15" },
  block20: { unit: "block", family: "block", en: "20 cm blocks", fr: "parpaings de 20", enOne: "20 cm block", frOne: "parpaing de 20" },
  cement45: { unit: "bag", family: "cement", en: "bags of CPA 45 cement", fr: "sacs de ciment CPA 45", enOne: "bag of CPA 45 cement", frOne: "sac de ciment CPA 45" },
  cement35: { unit: "bag", family: "cement", en: "bags of CPJ 35 cement", fr: "sacs de ciment CPJ 35", enOne: "bag of CPJ 35 cement", frOne: "sac de ciment CPJ 35" },
  rebar8: { unit: "bar", family: "steel", en: "8 mm steel bars (12 m)", fr: "barres de fer de 8 (12 m)", enOne: "8 mm steel bar", frOne: "barre de fer de 8" },
  rebar10: { unit: "bar", family: "steel", en: "10 mm steel bars (12 m)", fr: "barres de fer de 10 (12 m)", enOne: "10 mm steel bar", frOne: "barre de fer de 10" },
  rebar12: { unit: "bar", family: "steel", en: "12 mm steel bars (12 m)", fr: "barres de fer de 12 (12 m)", enOne: "12 mm steel bar", frOne: "barre de fer de 12" },
  sand: { unit: "m3", family: "sand", en: "m³ of sand", fr: "m³ de sable", enOne: "m³ of sand", frOne: "m³ de sable" },
  gravel: { unit: "m3", family: "gravel", en: "m³ of gravel", fr: "m³ de gravier", enOne: "m³ of gravel", frOne: "m³ de gravier" },
};

export const ITEM_IDS = Object.keys(ITEMS);

/** Start a name with a capital, except a unit such as m³. */
export const capital = (text) => (text.startsWith("m³") ? text : text.charAt(0).toUpperCase() + text.slice(1));

/** Name an item for a reader, singular when the quantity is one. */
export function itemName(id, lang = "en", quantity = 2) {
  const item = ITEMS[id];
  if (!item) return id;
  return quantity === 1 ? item[`${lang}One`] : item[lang];
}

/** The printed name of each item in a result, so a model never guesses what "cement45" means. */
export const namesOf = (ids) => Object.fromEntries(ids.filter((id) => ITEMS[id]).map((id) => [id, { en: ITEMS[id].en, fr: ITEMS[id].fr }]));
