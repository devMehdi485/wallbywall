// Turns the result of decide() into sentences, in French and English. No model needed.
// It explains numbers. It never says that someone lied.
import { capital, ITEMS, itemName } from "./method.js";
import { formatNumber, formatXof } from "./money.js";
import { formatPhone } from "./message-parser.js";

export const VERDICT_TEXT = {
  pay: { en: ["You can pay", "The quantities, the prices and the number all match."], fr: ["Vous pouvez payer", "Les quantités, les prix et le numéro concordent."] },
  ask: { en: ["Ask first", "Something does not match yet. There may be a good reason: ask before you send."], fr: ["Demandez d'abord", "Un point ne concorde pas encore. Il y a peut-être une bonne raison : demandez avant d'envoyer."] },
  wait: { en: ["Wait for a visit", "Nobody independent has seen the site since the last transfer."], fr: ["Attendez une visite", "Personne d'indépendant n'a vu le chantier depuis le dernier envoi."] },
  none: { en: ["No list to check yet", "Paste a message that names materials and quantities."], fr: ["Pas encore de liste à vérifier", "Collez un message avec des matériaux et des quantités."] },
};

const TITLES = {
  visit: { en: "Site visit", fr: "Visite du chantier" },
  balance: { en: "Blocks bought so far", fr: "Parpaings déjà achetés" },
  payee: { en: "Payment number", fr: "Numéro de paiement" },
  sum: { en: "Total", fr: "Total" },
};

export function formatDate(iso, lang) {
  return new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export function checkTitle(check, lang) {
  if (TITLES[check.id]) return TITLES[check.id][lang];
  const name = capital(itemName(check.item, lang));
  if (check.id.startsWith("price:")) return lang === "fr" ? `${name} : prix` : `${name}: price`;
  return lang === "fr" ? `${name} : quantité` : `${name}: quantity`;
}

/** One sentence for one check. */
export function checkSentence(check, lang) {
  const fr = lang === "fr";
  const n = (value) => formatNumber(value, lang);
  const f = (value) => formatXof(value, lang);
  const d = (iso) => formatDate(iso, lang);
  const [kind] = check.id.split(":");
  if (kind === "visit") {
    return {
      none: fr ? "Aucun rapport de visite pour ce chantier." : "There is no visit report for this site.",
      bad_signature: fr ? "La signature du rapport ne correspond pas à celle de l'ingénieur. Le rapport est ignoré." : "The report's signature is not the engineer's. The report is ignored.",
      before_transfer: fr ? `La dernière visite date du ${d(check.visitDate || "2000-01-01")}, avant l'envoi du ${d(check.transferDate || "2000-01-01")}.` : `The last visit was on ${d(check.visitDate || "2000-01-01")}, before the transfer of ${d(check.transferDate || "2000-01-01")}.`,
      signed: fr ? `${n(check.builtM2 || 0)} m² de mur mesurés le ${d(check.visitDate || "2000-01-01")}. Signature vérifiée.` : `${n(check.builtM2 || 0)} m² of wall measured on ${d(check.visitDate || "2000-01-01")}. Signature verified.`,
      typed: fr ? `${n(check.builtM2 || 0)} m² de mur au ${d(check.visitDate || "2000-01-01")}, saisis par vous. Aucune signature à vérifier.` : `${n(check.builtM2 || 0)} m² of wall on ${d(check.visitDate || "2000-01-01")}, typed by you. There is no signature to verify.`,
    }[check.why];
  }
  if (kind === "balance") {
    const share = Math.round(check.share * 100);
    const base = fr ? `${n(check.bought)} achetés : ${n(check.inWall)} dans le mur, ${n(check.onSite)} sur place, ${n(check.missing)} non retrouvés (${share} %).` : `${n(check.bought)} bought: ${n(check.inWall)} in the wall, ${n(check.onSite)} on site, ${n(check.missing)} not found (${share}%).`;
    const end = check.status === "ok" ? (fr ? " C'est une casse normale." : " That is normal breakage.") : (fr ? " C'est plus que la casse habituelle de 10 %." : " That is more than the usual 10% breakage.");
    return base + end;
  }
  if (kind === "quantity") {
    if (check.why === "truck_size") return fr ? `${n(check.trucks)} voyage(s) : la taille du camion n'est pas donnée, donc le volume ne peut pas être vérifié.` : `${n(check.trucks)} truckload(s): the truck's size is not given, so the volume cannot be checked.`;
    const { typical, high } = check.need;
    if (check.status === "ok") return fr ? `${n(check.asked)} demandés. Il en faut environ ${n(typical)}, ${n(high)} au maximum.` : `${n(check.asked)} requested. The work needs about ${n(typical)}, ${n(high)} at most.`;
    return fr ? `${n(check.asked)} demandés, mais il en faut ${n(high)} au maximum : ${n(check.extra)} de trop pour ce mur.` : `${n(check.asked)} requested, but the work needs ${n(high)} at most: ${n(check.extra)} too many for this wall.`;
  }
  if (kind === "price") {
    if (check.why === "no_price") return fr ? "Aucun prix dans le message." : "The message gives no price.";
    if (check.why === "not_compared") return fr ? `${f(check.asked)}. Aucun magasin n'a encore donné son prix.` : `${f(check.asked)}. No store has given its price yet.`;
    if (check.why === "above_cap") return fr ? `${f(check.asked)} le sac, au-dessus du prix plafond officiel de ${f(check.cap)}.` : `${f(check.asked)} a bag, above the official ceiling price of ${f(check.cap)}.`;
    if (check.why === "above_quote") return fr ? `${f(check.asked)} l'unité. ${check.best.name} vend à ${f(check.best.unitPrice)}.` : `${f(check.asked)} each. ${check.best.name} sells at ${f(check.best.unitPrice)}.`;
    if (check.why === "under_cap") return fr ? `${f(check.asked)}, sous le prix plafond officiel de ${f(check.cap)}.` : `${f(check.asked)}, within the official ceiling price of ${f(check.cap)}.`;
    return fr ? `${f(check.asked)}, proche du prix de ${check.best.name} (${f(check.best.unitPrice)}).` : `${f(check.asked)}, close to the price at ${check.best.name} (${f(check.best.unitPrice)}).`;
  }
  if (kind === "payee") {
    if (check.why === "says_new") return fr ? "Le message annonce un nouveau numéro. Appelez l'ancien numéro avant d'envoyer." : "The message announces a new number. Call the old number before you send.";
    if (check.why === "known_number") return fr ? "C'est le numéro habituel." : "This is the usual number.";
    return fr ? `${check.given.map(formatPhone).join(", ")} n'est pas le numéro habituel. Appelez l'ancien numéro avant d'envoyer.` : `${check.given.map(formatPhone).join(", ")} is not the usual number. Call the old number before you send.`;
  }
  if (check.status === "ok") return fr ? `Les lignes font bien ${f(check.computed)}.` : `The lines do add up to ${f(check.computed)}.`;
  return fr ? `Le message dit ${f(check.stated)}, mais les lignes font ${f(check.computed)}.` : `The message says ${f(check.stated)}, but the lines add up to ${f(check.computed)}.`;
}

/** A polite question for each point that does not match. */
function question(check, lang, result) {
  const fr = lang === "fr";
  const n = (value) => formatNumber(value, lang);
  const f = (value) => formatXof(value, lang);
  const [kind] = check.id.split(":");
  const name = check.item ? itemName(check.item, lang) : "";
  if (kind === "quantity" && check.why === "truck_size") return fr ? `Pour les ${n(check.trucks)} voyage(s) de ${ITEMS[check.item].family === "sand" ? "sable" : "gravier"} : c'est un camion de combien de m³ ?` : `For the ${n(check.trucks)} truckload(s) of ${ITEMS[check.item].family}: how many m³ does the truck hold?`;
  if (kind === "quantity") return fr ? `${capital(name)} : tu en demandes ${n(check.asked)}. Avec ${n(result.remaining.leftM2)} m² de mur à monter et ce qui est déjà sur place, j'arrive à ${n(check.need.high)} au maximum. Est-ce qu'il y a autre chose à construire, comme une clôture, ou de la casse à remplacer ?` : `${capital(name)}: you ask for ${n(check.asked)}. With ${n(result.remaining.leftM2)} m² of wall left and what is already on site, I get ${n(check.need.high)} at most. Is there something else to build, such as a fence, or breakage to replace?`;
  if (kind === "price" && check.why === "above_cap") return fr ? `${capital(name)} : ${f(check.asked)} le sac, alors que le prix plafond officiel est de ${f(check.cap)}. Est-ce que le transport est compris dedans ?` : `${capital(name)}: ${f(check.asked)} a bag, while the official ceiling price is ${f(check.cap)}. Does that include transport?`;
  if (kind === "price") return fr ? `${capital(name)} : ${f(check.asked)} l'unité. ${check.best.name} affiche ${f(check.best.unitPrice)}. Est-ce que le transport est compris dedans ?` : `${capital(name)}: ${f(check.asked)} each. ${check.best.name} shows ${f(check.best.unitPrice)}. Does that include transport?`;
  if (kind === "payee") return fr ? "Le numéro n'est pas celui que j'utilise d'habitude. Je t'appelle sur l'ancien pour vérifier avec toi." : "The number is not the one I usually use. I will call you on the old one to check with you.";
  if (kind === "sum") return fr ? `Le total annoncé est ${f(check.stated)}, mais j'arrive à ${f(check.computed)}. Peux-tu refaire l'addition avec moi ?` : `The total you give is ${f(check.stated)}, but I get ${f(check.computed)}. Can you add it up again with me?`;
  if (kind === "balance") return fr ? `Sur les ${n(check.bought)} parpaings déjà achetés, la visite en retrouve ${n(check.inWall + check.onSite)}. Où sont les ${n(check.missing)} autres ? Ont-ils servi ailleurs ?` : `Of the ${n(check.bought)} blocks already bought, the visit finds ${n(check.inWall + check.onSite)}. Where are the other ${n(check.missing)}? Were they used elsewhere?`;
  return "";
}

/** A short code to chalk on the wall, so a photo cannot be an old one or a neighbour's. */
export function chalkCode(random = Math.random) {
  const letters = "ACEFHJKLMNPRTUVWXY";
  const pick = () => letters[Math.floor(random() * letters.length)];
  return `${pick()}${pick()}-${String(Math.floor(random() * 90) + 10)}`;
}

/** The message to send back. Ready to paste into WhatsApp. */
export function replyMessage({ result, contact, lang, code = "" }) {
  const fr = lang === "fr";
  const hello = fr ? `Bonjour ${contact.name}, merci pour ta liste.` : `Hello ${contact.name}, thank you for the list.`;
  const photo = code ? (fr ? `Peux-tu m'envoyer une photo du mur aujourd'hui, avec le code ${code} écrit dessus à la craie ?` : `Can you send me a photo of the wall today, with the code ${code} written on it in chalk?`) : "";
  if (result.decision === "none") return "";
  if (result.decision === "pay") {
    const amount = result.amounts ? formatXof(result.amounts.asked, lang) : "";
    return fr ? `${hello} Tout concorde. J'envoie ${amount || "le montant"} sur ton numéro habituel.` : `${hello} Everything matches. I am sending ${amount || "the amount"} to your usual number.`;
  }
  const questions = result.checks.filter((c) => c.status === "ask").map((c) => question(c, lang, result)).filter(Boolean);
  const parts = [hello];
  if (result.decision === "wait") parts.push(fr ? "Avant le prochain envoi, j'attends la visite de l'ingénieur. C'est la règle que je me suis fixée pour tout le chantier." : "Before the next transfer, I am waiting for the engineer's visit. It is the rule I set for the whole build.");
  if (questions.length) parts.push(`${fr ? "J'ai besoin de comprendre avant d'envoyer :" : "I need to understand this before I send:"}\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`);
  if (result.decision === "ask" && result.amounts && result.amounts.difference > 0) parts.push(fr ? `Avec ces chiffres, j'arrive à ${formatXof(result.amounts.fair, lang)} au lieu de ${formatXof(result.amounts.asked, lang)}. Dis-moi si j'ai oublié quelque chose.` : `With these figures I get ${formatXof(result.amounts.fair, lang)} instead of ${formatXof(result.amounts.asked, lang)}. Tell me if I missed something.`);
  if (photo) parts.push(photo);
  return parts.join("\n\n");
}
