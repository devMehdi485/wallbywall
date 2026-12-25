// The demo case. People, stores and the engineer are invented; phone numbers start with
// 00, which no operator uses. The cement ceiling price is real (see PRICE_CAPS).
export const DEMO_PROJECT = {
  id: "demo",
  code: "MUR-7K42",
  name: { en: "Awa's house in Ouagadougou", fr: "La maison d'Awa à Ouagadougou" },
  contact: { name: "Issa", payees: ["+226 00 00 00 01"] },
  plan: { lengthM: 10, widthM: 8, innerWallsM: 14, heightM: 3, openingsM2: 18, beamWidthM: 0.15, beamHeightM: 0.2 },
  transfers: [
    { date: "2026-09-14", amount: 1450000, blocks: 0, what: { en: "Foundations", fr: "Fondations" } },
    { date: "2026-11-02", amount: 742000, blocks: 1200, what: { en: "1,200 blocks, cement, sand", fr: "1 200 parpaings, ciment, sable" } },
  ],
};

export const DEMO_MESSAGES = {
  first: {
    fr: "Bonsoir grande sœur ! Les murs montent bien. Pour finir il faut 1200 parpaings de 15 à 400, 18 sacs de ciment CPA 45 à 7500 et 16 barres de fer de 10 à 3900. Total 677 400 F. Envoie ce soir stp, sur mon nouveau numéro : 00 00 00 09",
    en: "Good evening big sister! The walls are going up well. To finish we need 1200 blocks of 15 at 400, 18 bags of CPA 45 cement at 7500 and 16 steel bars of 10 at 3900. Total 677,400 CFA. Please send it tonight, to my new number: 00 00 00 09",
  },
  corrected: {
    fr: "Tu as raison, j'avais compté le mur de clôture dedans. Pour la maison : 600 parpaings de 15 à 400, 18 sacs de ciment CPA 45 à 5750 et 16 barres de fer de 10 à 3900. Total 405 900 F, sur mon numéro habituel 00 00 00 01",
    en: "You are right, I had counted the fence wall too. For the house: 600 blocks of 15 at 400, 18 bags of CPA 45 cement at 5750 and 16 steel bars of 10 at 3900. Total 405,900 CFA, to my usual number 00 00 00 01",
  },
};
