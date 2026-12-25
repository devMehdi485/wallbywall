// A partner's write, such as a visit request, runs in a window on the site that owns it.
// The visitor sees what will happen and types any contact details there. The assistant
// that asked gets the result, never what the visitor typed.
// The flow follows templates/bridge/write-window.js of the official agentify skill.
import { el, pickLang } from "./lang.js";

const WORDS = {
  fr: { asked: (host) => `L'assistant de ${host} nous l'a demandé pour vous.`, cancel: "Annuler", cancelled: "Annulé. Rien n'a été fait.", done: "C'est fait", closes: "Cette fenêtre se ferme maintenant.", other: "un autre site" },
  en: { asked: (host) => `The assistant on ${host} asked us to do this for you.`, cancel: "Cancel", cancelled: "Cancelled. Nothing was done.", done: "Done", closes: "This window closes now.", other: "another site" },
};

/**
 * Ask the visitor, then run the change.
 * spec(lang): {brand, title, privacy, lines, fields, confirm, errors(values), run(values)}.
 * run returns {shown: [lines for the visitor], result: what the caller gets}.
 */
export function confirmInWindow(spec, callerOrigin) {
  const lang = pickLang();
  const words = WORDS[lang];
  const content = spec(lang);
  let host = words.other;
  try { host = new URL(callerOrigin).host; } catch { /* Keep the general words. */ }
  document.documentElement.lang = lang;
  document.title = content.brand;
  document.body.className = "window";
  for (const name of ["base.css", "../styles.css"]) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: new URL(name === "base.css" ? "./base.css" : "../../styles.css", import.meta.url).href }));
  const main = el("main", "", "window-main");
  const list = el("ul", "", "window-lines");
  for (const line of content.lines) list.append(el("li", line));
  const form = el("form");
  form.noValidate = true;
  const errors = {};
  for (const field of content.fields || []) {
    const input = el("input", "", "", { id: `w-${field.name}`, name: field.name, type: field.type, autocomplete: field.autocomplete, maxlength: "80", "aria-describedby": `w-${field.name}-e` });
    errors[field.name] = el("p", "", "error", { id: `w-${field.name}-e` });
    form.append(el("label", field.label, "", { for: input.id }), input, errors[field.name]);
  }
  const confirm = el("button", content.confirm, "primary", { type: "submit" });
  const cancel = el("button", words.cancel, "", { type: "button" });
  const row = el("div", "", "row");
  row.append(confirm, cancel);
  form.append(row);
  const heading = el("h1", content.title, "", { tabindex: "-1" });
  main.append(el("p", content.brand, "brand"), heading, el("p", `${words.asked(host)} ${content.privacy}`), list, form);
  document.body.append(main);
  heading.focus();

  return new Promise((resolve) => {
    let finished = false;
    const finish = (title, lines, result) => {
      finished = true;
      main.replaceChildren(el("p", content.brand, "brand"), el("h1", title), ...lines.map((line) => el("p", line)), el("p", words.closes));
      // Leave time to read before the caller closes this window.
      setTimeout(() => resolve(result), 1600);
    };
    cancel.addEventListener("click", () => { if (!finished) finish(words.cancelled, [], { ok: false, reason: "The visitor cancelled in this site's window. Nothing was done." }); });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (finished) return;
      const values = Object.fromEntries(new FormData(form));
      const problems = content.errors?.(values) || {};
      for (const [name, node] of Object.entries(errors)) {
        node.textContent = problems[name] || "";
        form.elements[name].setAttribute("aria-invalid", String(Boolean(problems[name])));
      }
      const first = Object.keys(problems)[0];
      if (first) { form.elements[first]?.focus(); return; }
      const { shown, result } = content.run(values);
      finish(words.done, shown, result);
    });
  });
}
