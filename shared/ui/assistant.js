// Mounts the official browser runtime in the page's assistant section.
// Adapted from templates/site.js of the official agentify skill (Apache-2.0).
import { el } from "./lang.js";

const WORDS = {
  fr: { needsKey: "Ajoutez votre clé d'IA dans les réglages ci-dessous pour parler à l'assistant. Le reste de la page marche sans clé.", ready: "L'assistant est relié à cette page.", failed: "L'assistant n'a pas pu se charger. La page marche sans lui.", technical: "Détails techniques" },
  en: { needsKey: "Add your AI key in the settings below to talk to the assistant. The rest of the page works without a key.", ready: "The assistant is connected to this page.", failed: "The assistant could not load. The page works without it.", technical: "Technical details" },
};

export class Assistant {
  /**
   * lang(): the page's language. greeting(lang): the first chat message.
   * dialogs[action](args, lang): {title, sentence, details, confirm, decline} or {refusal}.
   *   With form (a DOM node) and validate(), it also asks for details no agent may see.
   * onEngine(engine): runs before the first message, to add this site's own checks.
   */
  constructor({ lang, greeting, dialogs = {}, onEngine }) {
    Object.assign(this, { lang, greeting, dialogs, onEngine });
  }

  async start() {
    const base = new URL("../../", import.meta.url).href;
    try {
      const { boot } = await import("../../runtime/index.js");
      const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
      this.engine = engine;
      const review = engine.onActionConfirm;
      const consent = engine.onConsent;
      engine.onActionConfirm = (items) => this.review(items, review);
      engine.onConsent = async (info) => {
        const answer = consent(info);
        this.focusCard();
        const decision = await answer;
        this.keepFocus();
        return decision;
      };
      this.onEngine?.(engine);
      this.say(this.needsKey ? "needsKey" : "ready");
      if (!this.needsKey) this.greet();
    } catch (error) {
      this.say("failed");
      console.error("Assistant startup failed", error);
    }
  }

  get needsKey() {
    const { engine } = this;
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  say(id) {
    this.state = id;
    const status = document.querySelector("#assistant-status");
    if (status) status.textContent = WORDS[this.lang()][id];
  }

  /** Follow a change of the page's language. */
  refresh() {
    if (this.state) this.say(this.state);
  }

  greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = this.greeting(this.lang());
  }

  /** This page's irreversible actions get its own dialog. Others get the runtime's. */
  async review(items, fallback) {
    const own = (item) => item.origin === location.origin && Object.hasOwn(this.dialogs, item.action);
    if (items.length > 1 && items.some(own)) throw new Error("Nothing ran. This action needs its own confirmation: do it on its own.");
    let answer;
    if (own(items[0])) {
      const content = this.dialogs[items[0].action](items[0].arguments, this.lang());
      if (content.refusal) throw new Error(content.refusal);
      answer = await this.openDialog(content, items[0]);
    } else {
      answer = await fallback(items);
    }
    this.keepFocus();
    return answer;
  }

  openDialog(content, item) {
    const dialog = el("dialog", "", "assistant-review", { "aria-labelledby": "assistant-review-title" });
    // Focus starts on the heading, which Enter cannot activate.
    const heading = el("h2", content.title, "", { id: "assistant-review-title", tabindex: "-1", autofocus: "" });
    const list = el("dl");
    for (const [label, value] of Object.entries(content.details || {})) list.append(el("dt", label), el("dd", String(value)));
    const exact = el("details");
    exact.append(el("summary", WORDS[this.lang()].technical), el("pre", `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`));
    const yes = el("button", content.confirm, "primary", { type: "button" });
    const no = el("button", content.decline, "", { type: "button" });
    yes.addEventListener("click", () => { if (!content.validate || content.validate()) dialog.close("confirm"); });
    no.addEventListener("click", () => dialog.close("decline"));
    const row = el("div", "", "row");
    row.append(yes, no);
    dialog.append(heading, el("p", content.sentence), list, ...(content.form ? [content.form] : []), exact, row);
    document.body.append(dialog);
    dialog.showModal();
    return new Promise((resolve) => dialog.addEventListener("close", () => { dialog.remove(); resolve(dialog.returnValue === "confirm"); }));
  }

  focusCard() {
    const card = [...document.querySelectorAll("#ns-msgs .ns-consent")].at(-1);
    const title = card?.querySelector(".ns-consent-title");
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  keepFocus() {
    if (!document.activeElement || document.activeElement === document.body) document.querySelector("#ns-input")?.focus();
  }
}
