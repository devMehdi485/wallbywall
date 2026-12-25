// The visitor's language for the small sites and their windows: French or English.
export function pickLang() {
  try {
    const saved = localStorage.getItem("lang");
    if (saved === "fr" || saved === "en") return saved;
  } catch { /* Storage refused: use the browser's language. */ }
  return (navigator.languages || [navigator.language || "en"]).some((l) => l.toLowerCase().startsWith("fr")) ? "fr" : "en";
}

export function saveLang(lang) {
  try { localStorage.setItem("lang", lang); } catch { /* This visit only. */ }
}

/** Printed apostrophes, and no line break before a French ":" or "?". Copied messages stay as typed. */
export const typo = (text) => String(text).replaceAll("'", "\u2019").replace(/ (?=[:;?!»])/g, "\u00a0").replace(/« /g, "«\u00a0");

/** Show the texts marked data-fr / data-en, and set the page's language. */
export function applyLang(lang, root = document) {
  document.documentElement.lang = lang;
  for (const node of root.querySelectorAll("[data-fr]")) node.textContent = typo(node.dataset[lang]);
  for (const node of root.querySelectorAll("[data-fr-label]")) node.setAttribute("aria-label", lang === "fr" ? node.dataset.frLabel : node.dataset.enLabel);
}

/** Make an element with text. Text is never read as HTML. */
export function el(tag, text = "", className = "", attributes = {}) {
  const node = document.createElement(tag);
  if (text !== "") node.textContent = typo(text);
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/** The FR / EN switch used in every header. */
export function langSwitch(current, onChange) {
  const group = el("div", "", "lang", { role: "group", "aria-label": "Langue / Language" });
  for (const lang of ["fr", "en"]) {
    const button = el("button", lang.toUpperCase(), "", { type: "button", lang, "aria-pressed": String(lang === current), "aria-label": lang === "fr" ? "FR, français" : "EN, English" });
    button.addEventListener("click", () => {
      for (const other of group.children) other.setAttribute("aria-pressed", String(other === button));
      saveLang(lang);
      onChange(lang);
    });
    group.append(button);
  }
  return group;
}
