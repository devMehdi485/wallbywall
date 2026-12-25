// The sentence under each quote. The payment numbers are the ones published in store.json.
import { formatDate } from "../lib/core/explain.js";
import { formatPhone } from "../lib/core/message-parser.js";

export function quoteNote(quote, profile, lang = "en") {
  const numbers = profile.payment.numbers.map(formatPhone);
  if (lang === "fr") return `Paiement au comptoir${numbers.length ? ` ou au ${numbers.join(" ou ")}` : ""}. Prix du ${formatDate(profile.pricesDate, "fr")}.`;
  return `Payment at the counter${numbers.length ? ` or to ${numbers.join(" or ")}` : ""}. Prices of ${formatDate(profile.pricesDate, "en")}.`;
}
