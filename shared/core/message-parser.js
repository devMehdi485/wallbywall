// Reads a money request the way it arrives on a phone, in French or English, and turns
// it into lines: item, quantity, unit price. Code does this, not a model, so the site
// works with no AI key and the same message always gives the same lines.
import { ITEMS } from "./method.js";

const WORDS = [
  { family: "block", re: /\b(parpaings?|agglos?|agglom[ée]r[ée]s?|briques?|blocs?|blocks?|bricks?)\b/i },
  { family: "cement", re: /\b(ciments?|cement)\b/i },
  { family: "steel", re: /\b(fers?|barres?|aciers?|rebars?|steel|bars?|rods?)\b/i },
  { family: "sand", re: /\b(sables?|sand)\b/i },
  { family: "gravel", re: /\b(graviers?|gravel|gravillons?)\b/i },
];
const TRUCK = /\b(voyages?|camions?|bennes?|chargements?|trips?|trucks?|loads?|lorr(?:y|ies))\b/i;
const NEW_NUMBER = /(nouveau|nouvelle|chang[ée]|autre|new|changed|different)[^.\n]{0,24}(num[ée]ro|ligne|sim|number|line)|(num[ée]ro|number)[^.\n]{0,24}(chang|nouveau|new)/i;
const HURRY = /\b(vite|urgent|urgence|ce soir|aujourd'?hui|imm[ée]diatement|tout de suite|tonight|today|now|asap|quickly|right away)\b/i;
// Eight digits in pairs, with or without the +226 prefix: a Burkina Faso phone number.
const PHONE = /(?:(?:\+|00)\s?226[\s.-]?)?\b\d{2}[\s.-]\d{2}[\s.-]\d{2}[\s.-]\d{2}\b|(?:\+|00)226\d{8}\b|\+\d{1,3}(?:[\s.-]?\d{2,4}){3,5}\b/g;

/** Keep digits only, and drop the country code, so two ways of writing a number match. */
export function normalizePhone(text) {
  const digits = String(text || "").replace(/\D/g, "").replace(/^00226/, "").replace(/^226(?=\d{8}$)/, "");
  return digits;
}

export function formatPhone(digits) {
  const clean = normalizePhone(digits);
  return clean.length === 8 ? `+226 ${clean.match(/../g).join(" ")}` : `+${clean}`;
}

/** Find the phone numbers in a text, and return the text without them. */
export function takePhones(text) {
  const phones = [];
  const rest = String(text).replace(PHONE, (match) => {
    const digits = normalizePhone(match);
    if (digits.length < 8) return match;
    if (!phones.includes(digits)) phones.push(digits);
    return " ";
  });
  return { phones, rest };
}

/** Join "1 200", "1.200" and "1,200" into 1200 so a thousands mark never splits a number. */
function joinThousands(text) {
  return text.replace(/\b\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?!\d)/g, (match) => match.replace(/[^\d]/g, ""));
}

const toNumber = (text) => Number(String(text).replace(",", "."));

function itemFor(family, segment) {
  if (family === "block") return /\b20\b(?!\s*(?:parpaings?|agglos?|blocks?|briques?|blocs?))/.test(segment.replace(/\d{3,}/g, "")) && !/\b15\b/.test(segment) ? "block20" : "block15";
  if (family === "cement") return /(cpj|32[.,]5|\b35\b)/i.test(segment) ? "cement35" : "cement45";
  if (family === "steel") {
    const size = segment.match(/(?:\bde|\bha|\bt|ø|⌀|\bfer|\bof)\s*-?(8|10|12)\b/i) || segment.match(/\b(8|10|12)\s*(?:mm|mil)/i);
    return `rebar${size ? size[1] : 10}`;
  }
  return family;
}

const PRICE = /(?:(?<![\p{L}\d])(?:à|a|at|pour|for)|@|[x×*]|=|:)\s*(\d{2,7})(?!\d)/giu;

/** Remove sizes and grades, so "parpaings de 15" does not read as fifteen blocks. */
function withoutSizes(segment) {
  return segment
    .replace(/\b(?:cpa|cpj|cem)\s*-?\s*\w*\s*(?:45|35|42[.,]5|32[.,]5)\b/gi, " ")
    .replace(/\b\d{1,2}\s*[x×*]\s*\d{2}\s*[x×*]\s*\d{2}\b/gi, " ")
    .replace(/(?:\bde|\bof|\bha|ø|⌀)\s*-?(?:8|10|12|15|20)\b(?!\s*(?:sacs?|bags?|barres?|bars?|parpaings?|blocks?))/gi, " ")
    .replace(/\b\d{1,2}\s*(?:mm|cm|kg|mil)\b/gi, " ");
}

function readSegment(segment) {
  const word = WORDS.map(({ family, re }) => ({ family, at: segment.search(re) })).filter((w) => w.at >= 0).sort((a, b) => a.at - b.at)[0];
  if (!word) return null;
  // "barres de fer" and "sacs de ciment": the family of the more specific word wins.
  const family = /\bciments?\b|\bcement\b/i.test(segment) ? "cement" : word.family;
  const item = itemFor(family, segment);
  const plain = withoutSizes(segment);
  // A price comes after a quantity: in "Parpaings : 600 à 400", 600 is not a price.
  const price = [...plain.matchAll(PRICE)].filter((match) => /\d/.test(plain.slice(0, match.index))).at(-1);
  const quantity = (price ? plain.slice(0, price.index) : plain).match(/\d+(?:[.,]\d+)?/);
  const line = { item, quantity: quantity ? toNumber(quantity[0]) : null, unitPrice: price ? toNumber(price[1]) : null };
  if ((family === "sand" || family === "gravel") && TRUCK.test(segment)) {
    // A truck can hold 3 or 14 m³. Guessing would invent a number.
    line.trucks = line.quantity || 1;
    line.quantity = null;
  }
  return line;
}

/**
 * Read one message.
 * Returns {lines, statedTotal, phones, saysNewNumber, hurry, unread}.
 */
export function parseMessage(text) {
  const source = String(text || "").slice(0, 4000);
  const { phones, rest } = takePhones(source);
  const clean = joinThousands(rest);
  const total = clean.match(/(?:total|somme|en tout|ça fait|ca fait|soit|montant|amount|altogether)\D{0,16}(\d{3,9})/i);
  const body = total ? clean.replace(total[0], " ") : clean;
  const segments = body.split(/[\n;•]+|,(?!\d)|\.(?=\s|$)|\s(?:et|and|plus|puis|then)\s|\+(?!\d)|\s-\s/i).map((s) => s.trim()).filter(Boolean);
  const lines = [];
  for (const segment of segments) {
    const line = readSegment(segment);
    if (line && (line.quantity || line.trucks)) {
      const same = lines.find((l) => l.item === line.item && l.unitPrice === line.unitPrice && !l.trucks && !line.trucks);
      if (same) same.quantity += line.quantity;
      else lines.push(line);
    }
  }
  return {
    lines,
    statedTotal: total ? Number(total[1]) : null,
    phones,
    saysNewNumber: NEW_NUMBER.test(source),
    hurry: HURRY.test(source),
    unread: lines.length === 0 && source.trim().length > 0,
  };
}

/** Clean lines given by a form or an agent. Unknown items and bad numbers are refused. */
export function cleanLines(lines) {
  const out = [];
  for (const line of lines || []) {
    if (!Object.hasOwn(ITEMS, line.item)) return { ok: false, reason: `Unknown material: ${line.item}.` };
    if (!(line.quantity > 0) || line.quantity > 100000) return { ok: false, reason: `Give a quantity between 1 and 100,000 for ${ITEMS[line.item].en}.` };
    const price = line.unitPrice ?? null;
    if (price !== null && !(price > 0 && price <= 10000000)) return { ok: false, reason: `Give a unit price above 0 for ${ITEMS[line.item].en}, or leave it out.` };
    out.push({ item: line.item, quantity: line.quantity, unitPrice: price });
  }
  return { ok: true, lines: out };
}
