// Draws the desk and connects the buttons. Every rule is in desk.js and lib/core.
import { DEMO_MESSAGES } from "../lib/core/demo.js";
import { checkSentence, checkTitle, formatDate, VERDICT_TEXT } from "../lib/core/explain.js";
import { formatPhone } from "../lib/core/message-parser.js";
import { itemName } from "../lib/core/method.js";
import { formatEur, formatNumber, formatXof } from "../lib/core/money.js";
import { wallArea } from "../lib/core/quantities.js";
import { blockPicture } from "../lib/core/verdict.js";
import { el, langSwitch, pickLang, typo } from "../lib/ui/lang.js";
import { callBridge } from "./bridge-calls.js";
import { CONFIG } from "./config.js";
import { Desk } from "./desk.js";
import { draw } from "./wall-picture.js";
import { WORDS } from "./words.js";

const $ = (id) => document.getElementById(id);
const phone = matchMedia("(max-width: 40rem)");
const ICONS = {
  ok: "M5 12.5l4.5 4.5L19 7.5", ask: "M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3M12 18v.6",
  wait: "M7 4h10M7 20h10M8 4c0 5 8 5 8 8s-8 3-8 8M16 4c0 5-8 5-8 8s8 3 8 8", info: "M12 11v6M12 7v.6", no: "M6 6l12 12M18 6L6 18",
};

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", name);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const [key, value] of Object.entries({ d: ICONS[name], fill: "none", stroke: "currentColor", "stroke-width": "2.6", "stroke-linecap": "round", "stroke-linejoin": "round" })) path.setAttribute(key, value);
  svg.append(path);
  return svg;
}

/** Storage can be refused, for example in private browsing. */
function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}

export class App {
  static desk = new Desk({ config: CONFIG, callBridge, storage: safeStorage(), lang: pickLang() });
  static onLang = [];
  static busy = false;

  static get lang() { return App.desk.lang; }
  static t(id) { return typo(WORDS[id][App.lang]); }

  static start() {
    $("lang").replaceWith(langSwitch(App.lang, (lang) => { App.desk.setLang(lang); App.words(); App.onLang.forEach((run) => run(lang)); }));
    App.words();
    App.bind();
    App.desk.addEventListener("change", App.render);
    phone.addEventListener("change", App.picture);
    App.fillForms();
    App.render();
  }

  static words() {
    document.documentElement.lang = App.lang;
    document.title = App.lang === "fr" ? "Mur par Mur" : "Wall by Wall";
    for (const node of document.querySelectorAll("[data-t]")) node.textContent = App.t(node.dataset.t);
  }

  // ---- events ------------------------------------------------------------------------

  static bind() {
    const { desk } = App;
    let timer;
    $("message").addEventListener("input", (event) => { clearTimeout(timer); timer = setTimeout(() => desk.setMessage(event.target.value), 250); });
    $("sample-first").addEventListener("click", () => desk.setMessage(DEMO_MESSAGES.first[App.lang]));
    $("sample-second").addEventListener("click", () => desk.setMessage(DEMO_MESSAGES.corrected[App.lang]));
    $("ask-all").addEventListener("click", App.askAll);
    $("add-store").addEventListener("submit", (event) => {
      event.preventDefault();
      const done = desk.addStore($("store-url").value);
      $("store-error").textContent = done.ok ? "" : App.t(done.reason);
      if (done.ok) $("store-url").value = "";
    });
    $("copy").addEventListener("click", App.copyReply);
    $("chalk").addEventListener("click", () => desk.newCode());
    for (const button of document.querySelectorAll("[data-decision]")) if (button.tagName === "BUTTON") button.addEventListener("click", () => App.decide(button.dataset.decision));
    $("own").addEventListener("click", () => { if (desk.isDemo || confirm(App.t("own_sure"))) { desk.startOwn(); App.fillForms(); $("p-lengthM").focus(); } });
    $("back-demo").addEventListener("click", () => { if (desk.isDemo || confirm(App.t("own_sure"))) { desk.loadDemo(); App.fillForms(); } });
    $("plan").addEventListener("change", App.savePlan);
    $("plan").addEventListener("submit", (event) => event.preventDefault());
    $("add-transfer").addEventListener("submit", (event) => {
      event.preventDefault();
      const done = desk.addTransfer({ date: $("t-date").value, amount: $("t-amount").value, blocks: $("t-blocks").value });
      $("transfer-error").textContent = done.ok ? "" : App.t("need_date");
      if (done.ok) event.target.reset();
    });
    $("typed-visit").addEventListener("submit", (event) => {
      event.preventDefault();
      const done = desk.typeVisit({ date: $("v-date").value, builtM2: $("v-built").value, blocks: $("v-blocks").value, cement: $("v-cement").value });
      $("visit-error").textContent = done.ok ? "" : App.t("need_date");
    });
  }

  static savePlan() {
    const plan = Object.fromEntries(["lengthM", "widthM", "innerWallsM", "heightM", "openingsM2"].map((f) => [f, $(`p-${f}`).value]));
    const done = App.desk.setPlan(plan);
    for (const field of Object.keys(plan)) $(`p-${field}`).setAttribute("aria-invalid", String(done.field === field));
    $("plan-error").textContent = done.ok ? "" : App.t("bad_plan");
    App.desk.setContact({ name: $("c-name").value, payee: $("c-payee").value, code: $("c-code").value });
  }

  static fillForms() {
    const { project } = App.desk;
    for (const field of ["lengthM", "widthM", "innerWallsM", "heightM", "openingsM2"]) $(`p-${field}`).value = project.plan[field];
    $("c-name").value = project.contact.name;
    $("c-payee").value = project.contact.payees[0] ? formatPhone(project.contact.payees[0]) : "";
    $("c-code").value = project.code;
  }

  /** Name each site and what it gets, before any contact. */
  static async askAll() {
    if (App.busy) return;
    const { desk } = App;
    const dialog = el("dialog", "", "", { "aria-labelledby": "consent-title" });
    const list = el("ul", "", "consent-list");
    const add = (id, name, url, gets, disabled = false) => {
      const item = el("li");
      const label = el("label");
      const box = el("input", "", "", { type: "checkbox", value: id });
      box.checked = !disabled;
      box.disabled = disabled;
      label.append(box, el("b", name), el("span", new URL(url).host, "host"), el("span", gets));
      item.append(label);
      list.append(item);
    };
    const { code } = desk.project;
    add("engineer", desk.config.engineer.name, desk.config.engineer.url, code ? `${App.t("consent_engineer")} ${code}` : App.t("v_no_code"), !code);
    const goods = desk.request.lines.filter((l) => l.quantity).map((l) => `${formatNumber(l.quantity, App.lang)} ${itemName(l.item, App.lang, l.quantity)}`).join(", ");
    for (const store of desk.stores) add(store.id, desk.checks[store.id]?.name || store.name, store.url, `${App.t("consent_store")}${goods ? ` : ${goods}` : ""}`.replace(" :", App.lang === "fr" ? " :" : ":"));
    const yes = el("button", App.t("consent_yes"), "primary", { type: "button" });
    const no = el("button", App.t("cancel"), "", { type: "button" });
    yes.addEventListener("click", () => dialog.close("yes"));
    no.addEventListener("click", () => dialog.close("no"));
    const row = el("div", "", "row");
    row.append(yes, no);
    dialog.append(el("h2", App.t("consent_title"), "", { id: "consent-title", tabindex: "-1", autofocus: "" }), el("p", App.t("consent_text")), list, row);
    document.body.append(dialog);
    dialog.showModal();
    await new Promise((resolve) => dialog.addEventListener("close", resolve, { once: true }));
    const chosen = [...list.querySelectorAll("input:checked")].map((box) => box.value);
    dialog.remove();
    if (dialog.returnValue !== "yes" || !chosen.length) return;
    App.busy = true;
    App.render();
    await desk.askEveryone(chosen);
    App.busy = false;
    // Counts the finished rounds, so a test knows when the answers are in.
    $("sources").dataset.rounds = Number($("sources").dataset.rounds || 0) + 1;
    App.render();
  }

  static async copyReply() {
    const button = $("copy");
    try {
      await navigator.clipboard.writeText($("reply").textContent);
      button.textContent = App.t("copied");
      setTimeout(() => { button.textContent = App.t("copy"); }, 1800);
    } catch {
      getSelection().selectAllChildren($("reply"));
    }
  }

  /** What the confirmation shows, for the buttons and for the assistant alike. */
  static decisionDialog(args) {
    const check = App.desk.checkDecision(args);
    if (!check.ok) return { refusal: check.reason };
    const details = { [App.t("dlg_decision")]: App.t(`d_${args.decision}`), [App.t("dlg_advice")]: VERDICT_TEXT[check.advice][App.lang][0] };
    if (check.amounts) details[App.t("asked")] = formatXof(check.amounts.asked, App.lang);
    return { title: App.t("dlg_title"), sentence: App.t("dlg_text"), confirm: App.t("dlg_yes"), decline: App.t("dlg_no"), details };
  }

  static async decide(decision) {
    const args = { decision, expectedVersion: App.desk.version };
    const content = App.decisionDialog(args);
    if (content.refusal) return;
    if (await App.assistant.openDialog(content, { action: "record_decision", origin: location.origin, effect: "irreversible", arguments: args })) {
      App.desk.recordDecision(args);
      $("log-title").scrollIntoView({ block: "nearest" });
    }
  }

  // ---- drawing -----------------------------------------------------------------------

  static render = () => {
    const { desk } = App;
    if (document.activeElement !== $("message") && $("message").value !== desk.message) $("message").value = desk.message;
    $("demo-tag").hidden = !desk.isDemo;
    $("samples").hidden = !desk.isDemo;
    App.picture();
    App.readLines();
    App.sources();
    App.answer();
    App.log();
    App.transfers();
  };

  static picture = () => {
    const { desk } = App;
    const n = (value) => formatNumber(value, App.lang);
    const picture = blockPicture({ project: desk.project, visit: desk.visit, request: desk.request });
    const key = JSON.stringify([picture, phone.matches]);
    if (App.drawn !== key && picture.total > 0 && picture.total + picture.surplus < 40000) {
      draw({ root: $("picture"), wall: $("d-wall"), pallet: $("d-pallet"), pile: $("d-pile") }, picture, phone.matches);
      for (const id of ["d-pallet", "d-pile"]) $(id).closest("[data-part]").style.setProperty("--part-share", $(id).style.getPropertyValue("--share"));
      App.drawn = key;
    }
    const parts = ["seen", "stock", "useful", "empty", "spare", "surplus"].filter((id) => picture[id] > 0);
    const label = (id) => (id === "useful" && !desk.visit ? "l_unknown" : `l_${id}`);
    const legend = parts.map((id) => {
      const item = el("li", "", id);
      const text = el("span");
      text.append(el("b", n(picture[id])), ` ${App.t(label(id))}`);
      item.append(el("i", "", id), text);
      return item;
    });
    if (!desk.visit) legend.push(el("li", App.t("l_unseen")));
    $("legend").replaceChildren(...legend);
    $("picture").setAttribute("aria-label", parts.map((id) => `${n(picture[id])} ${App.t(label(id))}`).join(", "));
    $("plan-total").textContent = `${n(wallArea(desk.project.plan))} m² ${App.t("walls_total")} ${n(picture.total)} ${App.t("blocks")}.`;
  };

  static readLines() {
    const { request, message } = App.desk;
    const nodes = [];
    if (request.lines.length) {
      const list = el("ul");
      for (const line of request.lines) {
        const item = el("li");
        const amount = line.trucks ? `${formatNumber(line.trucks, App.lang)} × ? m³` : formatNumber(line.quantity, App.lang);
        item.append(el("span", line.trucks ? `${amount} ${line.item === "sand" ? (App.lang === "fr" ? "sable" : "sand") : (App.lang === "fr" ? "gravier" : "gravel")}` : `${amount} ${itemName(line.item, App.lang, line.quantity)}`));
        if (line.unitPrice) item.append(el("span", line.quantity ? `${formatXof(line.unitPrice, App.lang)} × ${formatNumber(line.quantity, App.lang)} = ${formatXof(line.unitPrice * line.quantity, App.lang)}` : formatXof(line.unitPrice, App.lang)));
        list.append(item);
      }
      nodes.push(el("h3", App.t("read_as")), list);
    } else if (message.trim()) {
      nodes.push(el("p", App.t("unread")));
    }
    if (request.hurry) nodes.push(el("p", App.t("hurry"), "notice"));
    $("read").replaceChildren(...nodes);
  }

  static sources() {
    const { desk } = App;
    $("ask-all").disabled = App.busy;
    $("sources").setAttribute("aria-busy", String(App.busy));
    $("ask-all").textContent = App.t(App.busy ? "asking" : "ask_all");
    $("sources").replaceChildren(App.engineerRow(desk), ...desk.stores.map((store) => App.storeRow(desk, store)));
  }

  static row(name, url, state, tone) {
    const item = el("li");
    const head = el("div", "", "source-head");
    const link = el("a", name, "", { href: new URL("./", url).href, target: "_blank", rel: "noopener" });
    head.append(link, el("span", state, `state ${tone}`));
    item.append(head);
    return item;
  }

  static engineerRow({ config, visit, visitError }) {
    const asked = visit?.source === "engineer";
    const item = App.row(config.engineer.name, config.engineer.url, asked && visit.verified ? App.t("signed") : visitError ? App.t("st_unreachable") : App.t("not_asked"), asked && visit.verified ? "ok" : visitError ? "blocked" : "none");
    if (visitError) {
      if (visitError !== "unreachable") item.querySelector(".state").textContent = "";
      item.append(el("p", App.t(`v_${visitError}`)));
    } else if (asked) {
      item.append(el("p", `${formatDate(visit.date, App.lang)}. ${visit.note?.[App.lang] || ""}`));
    } else {
      item.append(el("p", App.t("engineer_role"), "host"));
    }
    return item;
  }

  static storeRow({ checks, quotes }, store) {
    const check = checks[store.id];
    const tone = { ok: "ok", blocked: "blocked", unreachable: "blocked" }[check?.status] || "none";
    const item = App.row(check?.name || store.name, store.url, App.t(check ? `st_${check.status}` : "not_asked"), tone);
    if (!check) return item;
    if (check.steps.length) {
      const steps = el("ul", "", "steps");
      for (const { id, ok } of check.steps) {
        const step = el("li", "", ok ? "" : "no");
        step.append(icon(ok ? "ok" : "no"), el("span", App.t(`step_${id}`)));
        steps.append(step);
      }
      item.append(steps);
    }
    if (check.findings.length) {
      const box = el("div", "", "caught");
      const [first] = check.findings;
      const reasons = [...new Set(check.findings.map((f) => f.rule))].map((rule) => App.t(`r_${rule}`)).join(" ");
      box.append(el("p", App.t(first.step === "bait" ? "caught_bait" : "caught_other")), el("blockquote", first.quote), el("p", reasons));
      if (first.step !== "quote" && first.step !== "chat") box.append(el("p", App.t("blocked_end")));
      item.append(box);
    }
    const quote = quotes[store.id];
    if (quote?.lines.length) {
      const prices = quote.lines.map((l) => `${itemName(l.item, App.lang)} ${App.lang === "fr" ? "à" : "at"} ${formatXof(l.unitPrice, App.lang)}`).join(", ");
      item.append(el("p", `${App.t("prices_of")} ${formatDate(quote.date, App.lang)}${App.lang === "fr" ? " " : ""}: ${prices}.`));
    }
    return item;
  }

  static answer() {
    const { desk, lang } = App;
    const result = desk.verdict();
    const [title, text] = VERDICT_TEXT[result.decision][lang];
    $("answer").dataset.decision = result.decision;
    $("verdict").textContent = typo(title);
    $("verdict-text").textContent = typo(text);
    const { amounts } = result;
    const cells = [];
    if (amounts) {
      const shown = [["asked", amounts.asked]];
      if (amounts.difference > 0) shown.push(["fair", amounts.fair], ["gap", amounts.difference]);
      for (const [id, value] of shown) {
        const cell = el("div", "", id);
        const dd = el("dd", formatXof(value, lang));
        dd.append(el("span", formatEur(value, lang)));
        cell.append(el("dt", App.t(id)), dd);
        cells.push(cell);
      }
    }
    $("amounts").replaceChildren(...cells);
    // Questions first, then what is fine.
    const order = { wait: 0, ask: 1, info: 2, ok: 3 };
    $("checks").replaceChildren(...[...result.checks].sort((a, b) => order[a.status] - order[b.status]).map((check) => {
      const item = el("li");
      const heading = el("h3", checkTitle(check, lang));
      heading.append(el("span", ` (${App.t(check.status)})`, "sr"));
      item.append(icon(check.status), heading, el("p", checkSentence(check, lang)));
      return item;
    }));
    const reply = desk.reply();
    $("reply-box").hidden = !reply;
    $("decide").hidden = result.decision === "none";
    $("reply").textContent = reply;
    $("reply-name").textContent = desk.project.contact.name;
    $("whatsapp").href = `https://wa.me/?text=${encodeURIComponent(reply)}`;
    $("chalk").hidden = result.decision === "pay" || Boolean(desk.code);
    $("chalk-why").hidden = !desk.code || result.decision === "pay";
  }

  static log() {
    const { decisions } = App.desk;
    if (!decisions.length) { $("log").replaceChildren(el("p", App.t("log_empty"), "muted")); return; }
    const table = el("table");
    const head = el("tr");
    for (const id of ["log_date", "dlg_decision", "dlg_advice"]) head.append(el("th", App.t(id), "", { scope: "col" }));
    head.append(el("th", App.t("asked"), "n", { scope: "col" }));
    const body = el("tbody");
    for (const entry of [...decisions].reverse()) {
      const row = el("tr");
      row.append(el("td", new Intl.DateTimeFormat(App.lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.at))), el("td", App.t(`d_${entry.decision}`)), el("td", VERDICT_TEXT[entry.advice]?.[App.lang][0] || ""), el("td", entry.asked ? formatXof(entry.asked, App.lang) : "", "n"));
      body.append(row);
    }
    const top = el("thead");
    top.append(head);
    table.append(top, body);
    const box = el("div", "", "scroll");
    box.append(table);
    $("log").replaceChildren(box);
  }

  static transfers() {
    const table = el("table");
    const body = el("tbody");
    App.desk.project.transfers.forEach((transfer, index) => {
      const row = el("tr");
      const remove = el("button", App.t("t_remove"), "", { type: "button" });
      remove.addEventListener("click", () => App.desk.removeTransfer(index));
      const last = el("td", "", "n");
      last.append(remove);
      row.append(el("td", formatDate(transfer.date, App.lang)), el("td", transfer.what?.[App.lang] || (transfer.blocks ? `${formatNumber(transfer.blocks, App.lang)} ${App.t("blocks")}` : "")), el("td", formatXof(transfer.amount, App.lang), "n"), last);
      body.append(row);
    });
    table.append(body);
    $("transfers").replaceChildren(...(App.desk.project.transfers.length ? [table] : []));
  }
}
