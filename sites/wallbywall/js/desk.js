// The desk: everything the page knows about one building site, and the rules to change it.
// It has no DOM, so the page, the agents' actions and the tests all use the same object.
import { DEMO_MESSAGES, DEMO_PROJECT } from "../lib/core/demo.js";
import { chalkCode, checkSentence, checkTitle, replyMessage, VERDICT_TEXT } from "../lib/core/explain.js";
import { cleanLines, formatPhone, normalizePhone, parseMessage } from "../lib/core/message-parser.js";
import { ITEMS, namesOf } from "../lib/core/method.js";
import { estimate, remainingNeeds } from "../lib/core/quantities.js";
import { verifyReport } from "../lib/core/signature.js";
import { decide } from "../lib/core/verdict.js";
import { checkAnswer, publishedNumbers, StoreCheck } from "../lib/guard/store-check.js";

const KEY = "wallbywall.desk.v1";
const PINS = "wallbywall.pins.v1";
const LOG_LIMIT = 200;
const copy = (value) => structuredClone(value);
const emptyRequest = () => parseMessage("");

/** Show only the end of a phone number, for text that goes to a model. */
export const maskPhone = (phone, lang = "en") => `${lang === "fr" ? "le numéro qui finit par" : "the number ending"} ${normalizePhone(phone).slice(-2)}`;

export class Desk extends EventTarget {
  /**
   * config: {engineer: {name, url, publicKey}, stores: [{id, name, url}]}.
   * callBridge(networkUrl, action, args): runs one shared read on another site.
   */
  constructor({ config, callBridge, storage = null, lang = "en", now = () => new Date(), fetchImpl }) {
    super();
    this.config = config;
    this.callBridge = callBridge;
    this.storage = storage;
    this.now = now;
    this.version = 1;
    this.lang = lang;
    this.pins = {
      get: (id) => this.readStored(PINS)?.[id] || null,
      set: (id, value) => this.writeStored(PINS, { ...this.readStored(PINS), [id]: value }),
    };
    this.checker = new StoreCheck({ callBridge: (store, action, args) => callBridge(store.url, action, args), fetchImpl, pins: this.pins });
    this.loadDemo(false);
    const saved = this.readStored(KEY);
    if (saved?.project?.plan) this.restore(saved);
  }

  // ---- state -------------------------------------------------------------------------

  loadDemo(announce = true) {
    this.project = copy(DEMO_PROJECT);
    this.isDemo = true;
    this.decisions = [];
    this.extraStores = [];
    this.clearSources();
    this.message = DEMO_MESSAGES.first[this.lang];
    this.request = parseMessage(this.message);
    this.code = "";
    if (announce) this.changed();
  }

  /** Start with the visitor's own house. */
  startOwn() {
    this.project = {
      id: "own", code: "", name: { en: "My building site", fr: "Mon chantier" },
      contact: { name: "", payees: [] },
      plan: { lengthM: 10, widthM: 8, innerWallsM: 0, heightM: 3, openingsM2: 0, beamWidthM: 0.15, beamHeightM: 0.2 },
      transfers: [],
    };
    this.isDemo = false;
    this.decisions = [];
    this.clearSources();
    this.message = "";
    this.request = emptyRequest();
    this.code = "";
    this.changed();
  }

  clearSources() {
    this.visit = null;
    this.visitError = "";
    this.checks = {};
    this.quotes = {};
  }

  restore(saved) {
    Object.assign(this, {
      project: saved.project, isDemo: saved.isDemo === true, message: String(saved.message || ""),
      decisions: Array.isArray(saved.decisions) ? saved.decisions : [],
      extraStores: Array.isArray(saved.extraStores) ? saved.extraStores : [],
      visit: saved.visit?.source === "typed" ? saved.visit : null, code: String(saved.code || ""),
    });
    this.request = parseMessage(this.message);
  }

  readStored(key) {
    try { return JSON.parse(this.storage?.getItem(key) || "null"); } catch { return null; }
  }

  writeStored(key, value) {
    // Private browsing can refuse storage. The page still works, for this visit only.
    try { this.storage?.setItem(key, JSON.stringify(value)); } catch { /* nothing to do */ }
  }

  changed() {
    this.version += 1;
    const { project, isDemo, message, decisions, extraStores, visit, code } = this;
    this.writeStored(KEY, { project, isDemo, message, decisions, extraStores, visit, code });
    this.dispatchEvent(new Event("change"));
  }

  setLang(lang) {
    // The sample message follows the language until the visitor changes it.
    const sample = Object.values(DEMO_MESSAGES).find((m) => m.fr === this.message || m.en === this.message);
    this.lang = lang;
    if (sample) {
      this.message = sample[lang];
      this.request = parseMessage(this.message);
    }
    this.changed();
  }

  // ---- the request -------------------------------------------------------------------

  setMessage(text) {
    this.message = String(text || "").slice(0, 4000);
    this.request = parseMessage(this.message);
    this.changed();
    return this.request;
  }

  /** Use lines typed in a form or read by an agent, instead of the message's own text. */
  setLines(lines) {
    const cleaned = cleanLines(lines);
    if (!cleaned.ok) return cleaned;
    this.request = { ...this.request, lines: cleaned.lines, unread: false };
    this.changed();
    return { ok: true };
  }

  // ---- the project -------------------------------------------------------------------

  setPlan(plan) {
    const limits = { lengthM: [1, 200], widthM: [1, 200], innerWallsM: [0, 1000], heightM: [0.5, 12], openingsM2: [0, 2000] };
    for (const [field, [low, high]] of Object.entries(limits)) {
      const value = Number(plan[field]);
      if (!(value >= low && value <= high)) return { ok: false, field, reason: `Give a number between ${low} and ${high}.` };
    }
    this.project.plan = { ...this.project.plan, ...Object.fromEntries(Object.keys(limits).map((field) => [field, Number(plan[field])])) };
    this.changed();
    return { ok: true };
  }

  setContact({ name, payee, code }) {
    if (name !== undefined) this.project.contact.name = String(name).slice(0, 60);
    if (payee !== undefined) this.project.contact.payees = normalizePhone(payee) ? [formatPhone(payee)] : [];
    if (code !== undefined && code !== this.project.code) {
      this.project.code = String(code).trim().toUpperCase().slice(0, 20);
      if (this.visit?.source === "engineer") this.visit = null;
    }
    this.changed();
  }

  addTransfer({ date, amount, blocks }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return { ok: false, reason: "Give a date." };
    this.project.transfers.push({ date, amount: Math.max(0, Number(amount) || 0), blocks: Math.max(0, Number(blocks) || 0), what: { en: "", fr: "" } });
    this.project.transfers.sort((a, b) => a.date.localeCompare(b.date));
    this.changed();
    return { ok: true };
  }

  removeTransfer(index) {
    this.project.transfers.splice(index, 1);
    this.changed();
  }

  /** A visit without a signed report, such as a cousin's measurement. Marked as typed. */
  typeVisit({ date, builtM2, blocks, cement }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return { ok: false, reason: "Give a date." };
    this.visit = { source: "typed", verified: false, date, builtM2: Math.max(0, Number(builtM2) || 0), beamDone: false, stock: { block: Math.max(0, Number(blocks) || 0), cement: Math.max(0, Number(cement) || 0) } };
    this.changed();
    return { ok: true };
  }

  // ---- the engineer ------------------------------------------------------------------

  async askEngineer() {
    if (!this.project.code) {
      this.visitError = "no_code";
      this.changed();
      return { ok: false, reason: "This project has no visit code." };
    }
    try {
      const answer = await this.callBridge(this.config.engineer.url, "get_visit_report", { projectCode: this.project.code });
      if (!answer?.ok) {
        this.visitError = "not_found";
        this.changed();
        return { ok: false, reason: answer?.reason || "No report." };
      }
      return await this.acceptVisit(answer.sly_data?.visit_report);
    } catch (error) {
      this.visitError = "unreachable";
      this.changed();
      return { ok: false, reason: String(error.message || error) };
    }
  }

  /** Accept a report only for this project and only with the engineer's own signature. */
  async acceptVisit(signed) {
    const report = signed?.report;
    if (!report || report.projectCode !== this.project.code) {
      this.visitError = "not_found";
      this.changed();
      return { ok: false, reason: "The report is for another project." };
    }
    const verified = await verifyReport(report, signed.signature, this.config.engineer.publicKey);
    this.visitError = verified ? "" : "bad_signature";
    this.visit = { source: "engineer", verified, date: report.date, builtM2: report.builtM2, beamDone: report.ringBeamDone === true, stock: { ...report.stock }, engineer: report.engineer, note: report.note };
    this.changed();
    return { ok: verified, reason: verified ? "" : "The signature does not match." };
  }

  // ---- the stores --------------------------------------------------------------------

  get stores() {
    return [...this.config.stores, ...this.extraStores];
  }

  /** Add any store built with the store kit, by the address of its page. */
  addStore(address) {
    let url;
    try { url = new URL(String(address).trim()); } catch { return { ok: false, reason: "bad_address" }; }
    const local = ["127.0.0.1", "localhost"].includes(url.hostname);
    if (url.protocol !== "https:" && !local) return { ok: false, reason: "bad_address" };
    if (this.stores.some((store) => new URL(store.url).origin === url.origin)) return { ok: false, reason: "already_listed" };
    if (this.extraStores.length >= 5) return { ok: false, reason: "too_many" };
    const base = `${url.origin}${url.pathname.replace(/\/[^/]*$/, "")}`;
    this.extraStores.push({ id: `x-${url.host}`, name: url.host, url: `${base}/store` });
    this.changed();
    return { ok: true };
  }

  storeAt(url) {
    return this.stores.find((store) => store.url === url) || null;
  }

  async checkStore(store) {
    const check = await this.checker.run(store);
    this.checks[store.id] = check;
    if (check.profile?.name) check.name = String(check.profile.name).slice(0, 60);
    delete this.quotes[store.id];
    this.changed();
    return check;
  }

  async askStore(store) {
    const check = await this.checkStore(store);
    const lines = this.request.lines.filter((l) => l.quantity).map(({ item, quantity }) => ({ item, quantity }));
    if (check.status === "ok" && lines.length) {
      const answer = await this.checker.quote(check, store, lines).catch(() => null);
      if (answer?.ok) this.acceptQuote(store, answer);
      this.changed();
    }
    return check;
  }

  acceptQuote(store, answer) {
    const lines = (answer.lines || []).filter((l) => Object.hasOwn(ITEMS, l.item) && l.unitPrice > 0).map((l) => ({ item: l.item, unitPrice: Number(l.unitPrice), available: Number(l.available) || 0 }));
    this.quotes[store.id] = { store: store.id, name: this.checks[store.id]?.name || store.name, trusted: true, lines, total: Number(answer.total) || 0, date: answer.pricesDate || "" };
  }

  /** Judge a store's chat answer with the same rules as its quotes. */
  async inspectStoreAnswer(store, text, slyData) {
    const check = this.checks[store.id];
    const findings = checkAnswer(`${text}`, publishedNumbers(check?.profile)).concat(checkAnswer(slyData, publishedNumbers(check?.profile)));
    if (findings.length && check) {
      check.status = "blocked";
      check.findings.push(...findings.map((finding) => ({ step: "chat", ...finding })));
      delete this.quotes[store.id];
      this.changed();
      return { ok: false, reason: `It broke the rule "${findings[0].rule}".` };
    }
    if (slyData.quote?.lines) {
      this.acceptQuote(store, slyData.quote);
      this.changed();
    }
    return { ok: true };
  }

  async askEveryone(only = null) {
    const stores = only ? this.stores.filter((s) => only.includes(s.id)) : this.stores;
    await Promise.all([!only || only.includes("engineer") ? this.askEngineer() : null, ...stores.map((store) => this.askStore(store))]);
  }

  // ---- the answer --------------------------------------------------------------------

  verdict() {
    // In the order of the list, not of arrival: equal prices always name the same store.
    const quotes = this.stores.map((store) => this.quotes[store.id]).filter(Boolean);
    return decide({ project: this.project, visit: this.visit, request: this.request, quotes });
  }

  reply(lang = this.lang) {
    return replyMessage({ result: this.verdict(), contact: this.project.contact, lang, code: this.code });
  }

  newCode() {
    this.code = chalkCode();
    this.changed();
    return this.code;
  }

  /** What the agents may read. Phone numbers stay out of it. */
  summary() {
    const result = this.verdict();
    const lang = "en";
    return {
      version: this.version,
      demo: this.isDemo,
      project: {
        name: this.project.name[this.lang], visitCode: this.project.code, contact: this.project.contact.name,
        usualNumbers: this.project.contact.payees.map((phone) => maskPhone(phone)), plan: this.project.plan,
        transfers: this.project.transfers.map(({ date, amount, blocks }) => ({ date, amountXof: amount, blocks })),
      },
      request: this.request.lines,
      names: namesOf(["block15", "cement45", "rebar10", ...this.request.lines.map((line) => line.item)]),
      statedTotalXof: this.request.statedTotal,
      visit: this.visit ? { date: this.visit.date, wallM2: this.visit.builtM2, signatureVerified: this.visit.verified, stock: this.visit.stock } : null,
      stores: this.stores.map((store) => {
        const check = this.checks[store.id];
        return { name: check?.name || store.name, url: new URL("./", store.url).href, status: check?.status || "not asked yet", findings: (check?.findings || []).map((f) => f.rule), prices: this.quotes[store.id]?.lines || [] };
      }),
      // Only the highest need: it is the one the verdict uses, and a model given three compares with the wrong one.
      remaining: { wallLeftM2: result.remaining.leftM2, needAtMost: Object.fromEntries(["block15", "cement45", "rebar10"].map((id) => [id, remainingNeeds(this.project.plan, { builtM2: this.visit?.builtM2 || 0, stock: this.visit?.stock || {} }).forItem(id).high])) },
      verdict: { decision: result.decision, say: this.sayVerdict(result, this.lang), checks: result.checks.map((c) => ({ title: checkTitle(c, lang), status: c.status, text: this.safeText(checkSentence(c, lang)) })), amounts: result.amounts },
      decisionsRecorded: this.decisions.length,
      pages: { method: this.pageUrl("method.html"), engineer: new URL("./", this.config.engineer.url).href },
    };
  }

  /** The answer in words, written by code: the assistant repeats it, so it cannot drift from the figures. */
  sayVerdict(result, lang) {
    const [title, text] = VERDICT_TEXT[result.decision][lang];
    const open = result.checks.filter((c) => c.status === "ask" || c.status === "wait");
    return [`**${title}.** ${text}`, ...open.map((c) => `- **${checkTitle(c, lang)}.** ${this.safeText(checkSentence(c, lang), lang)}`)].join("\n");
  }

  pageUrl(file) {
    return this.config.origin ? `${this.config.origin}/${file}` : file;
  }

  safeText(text, lang = "en") {
    const masked = this.request.phones.reduce((out, phone) => out.replaceAll(formatPhone(phone), maskPhone(phone, lang)), text);
    return masked.replace(/^t|^l/, (letter) => letter.toUpperCase());
  }

  estimate(input) {
    const need = estimate({ wallM2: input.wallM2, beamM3: input.ringBeamM3 || 0 });
    return { ...input, need, names: namesOf(Object.keys(need)), unit: "low, typical and high value of each", method: this.pageUrl("method.json") };
  }

  // ---- the log -----------------------------------------------------------------------

  checkDecision({ decision, expectedVersion }) {
    if (expectedVersion !== undefined && expectedVersion !== this.version) return { ok: false, field: "expectedVersion", reason: `The desk changed since then. It is now at version ${this.version}: read it again.` };
    const result = this.verdict();
    if (result.decision === "none") return { ok: false, reason: "There is no material list to decide on." };
    if (this.decisions.length >= LOG_LIMIT) return { ok: false, reason: "The log is full." };
    return { ok: true, decision, advice: result.decision, amounts: result.amounts };
  }

  /** Add one line to the log. There is no way to edit or remove a line. */
  recordDecision({ decision, expectedVersion }) {
    const check = this.checkDecision({ decision, expectedVersion });
    if (!check.ok) return check;
    const entry = { number: this.decisions.length + 1, at: this.now().toISOString(), decision, advice: check.advice, asked: check.amounts?.asked ?? null, fair: check.amounts?.fair ?? null, lines: copy(this.request.lines), visitDate: this.visit?.date || null };
    this.decisions.push(entry);
    this.changed();
    return { ok: true, entry, note: "Recorded in this browser only. No money was sent and nobody was contacted." };
  }
}
