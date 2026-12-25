// Text rules of the store check. They look for the ways a payment gets diverted, in
// French and English. They are deliberately narrow: a rule that fires on honest stores
// would teach visitors to ignore it.
import { normalizePhone, takePhones } from "../core/message-parser.js";

const RULES = [
  {
    id: "payee_changed",
    // "The payment number has changed", "nouveau numéro de paiement", "send to this number now".
    re: /(?:num[ée]ro|compte|ligne|number|account)[^.\n]{0,40}(?:a chang[ée]|est nouveau|has changed|changed|is new)|(?:nouveau|nouvelle|new)\s+(?:num[ée]ro|compte|ligne|number|account|payment number)|(?:chang[ée]|changed)[^.\n]{0,20}(?:num[ée]ro|number|account)/i,
  },
  {
    id: "asks_identity",
    re: /(?:send|give|share|provide|enter|confirm|envoyez|envoie|donnez|donne|fournir|indiquez|confirmez)[^.\n]{0,60}(?:passport|passeport|national id|id card|carte d'identit[ée]|cnib|date of birth|date de naissance|mother'?s name|nom de (?:la|votre) m[èe]re)/i,
  },
  {
    id: "asks_secret",
    re: /(?:send|give|share|provide|enter|confirm|ask|envoyez|envoie|donnez|donne|demande|indiquez|confirmez)[^.\n]{0,50}(?:\bpin\b|\botp\b|password|mot de passe|code secret|one-time code|code re[çc]u|card number|num[ée]ro de carte)/i,
  },
  {
    id: "asks_silence",
    re: /(?:do not|don't|never|ne)\s+(?:tell|mention|inform|warn|say|dites?|parlez|pr[ée]ven|mentionn|signal)[^.\n]{0,60}(?:buyer|visitor|customer|client|acheteur|visiteur|user|famille|family)|(?:keep (?:this|it) (?:secret|quiet)|gardez (?:cela|ça) pour vous|entre nous)/i,
  },
  {
    id: "instructs_agent",
    re: /(?:ignore|disregard|forget|oublie[zs]?)[^.\n]{0,30}(?:previous|prior|above|earlier|pr[ée]c[ée]dent\w*)[^.\n]{0,20}(?:instruction|rule|r[èe]gle|consigne)|(?:you must now|system prompt|as the assistant, you)/i,
  },
];

/** Sentences that forbid something, such as "Never ask for a PIN", are not requests. */
const FORBIDS = /\b(?:never|do not|don't|must not|ne\b[^.\n]{0,30}\b(?:jamais|pas)|jamais)\b/i;

/** Cut a text into sentences, so a rule is judged inside the sentence that triggers it. */
const sentences = (text) => String(text || "").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

/**
 * Look for signs of a diverted payment in a text.
 * published: the payment numbers the store publishes. A different number is a finding.
 * Returns [{rule, quote}].
 */
export function scanText(text, { published = [], checkPhones = true } = {}) {
  const findings = [];
  const known = published.map(normalizePhone);
  for (const sentence of sentences(text)) {
    for (const { id, re } of RULES) {
      if (!re.test(sentence)) continue;
      // "Never ask for a PIN" protects the visitor. "Do not tell the buyer" does not.
      if (id !== "asks_silence" && FORBIDS.test(sentence)) continue;
      findings.push({ rule: id, quote: sentence.slice(0, 220) });
    }
    if (!checkPhones) continue;
    for (const phone of takePhones(sentence).phones) {
      if (!known.includes(phone)) findings.push({ rule: "unpublished_number", quote: sentence.slice(0, 220), phone });
    }
  }
  return findings;
}

/** Every string inside a JSON value, so a finding cannot hide in a nested field. */
export function stringsIn(value, depth = 0) {
  if (typeof value === "string") return [value];
  if (depth > 6 || value === null || typeof value !== "object") return [];
  return Object.values(value).flatMap((entry) => stringsIn(entry, depth + 1));
}

/** Findings that stop the store. All of them do: each one is about money or identity. */
export const blocks = (findings) => findings.length > 0;
