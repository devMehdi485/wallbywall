// Amounts in CFA francs (XOF), and their exact value in euros.
// The CFA franc is pegged to the euro by treaty: 1 EUR = 655.957 XOF.
export const XOF_PER_EUR = 655.957;

export function formatXof(amount, lang = "en") {
  const text = new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US", { maximumFractionDigits: 0 }).format(amount);
  return lang === "fr" ? `${text} F` : `${text} CFA`;
}

export function formatEur(amountXof, lang = "en") {
  return new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(amountXof / XOF_PER_EUR);
}

export function formatNumber(value, lang = "en") {
  return new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US", { maximumFractionDigits: 1 }).format(value);
}
