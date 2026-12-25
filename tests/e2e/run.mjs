// Opens the five built sites in a real browser and uses them as a visitor would.
// Run "npm run build" first. It starts the local servers itself if they are not running.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { ROOT } from "../../scripts/lib/site-build.mjs";
import { serveFolder } from "../../scripts/lib/static-server.mjs";
import { useScriptedModel } from "./scripted-model.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const origins = JSON.parse(await readFile(path.join(ROOT, "config/origins.json"), "utf8")).local;
const servers = [];
for (const [id, origin] of Object.entries(origins)) {
  const up = await fetch(origin).then(() => true, () => false);
  if (!up) servers.push(await serveFolder(path.join(ROOT, "dist/local", id), Number(new URL(origin).port)));
}

const FR = { viewport: { width: 1280, height: 900 }, locale: "fr-FR", timezoneId: "Africa/Ouagadougou" };
const EN = { ...FR, locale: "en-GB" };
const PHONE = { viewport: { width: 360, height: 740 }, locale: "fr-FR", isMobile: true, hasTouch: true };
const browser = await chromium.launch();

async function open(options, url = `${origins.wallbywall}/`, prepare) {
  const context = await browser.newContext(options);
  const extra = await prepare?.(context);
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  await page.goto(url);
  await page.waitForSelector("#agent-app.ns-composed-app, .method", { timeout: 15000 });
  return { context, page, problems, extra };
}

const rounds = (page) => page.$eval("#sources", (node) => Number(node.dataset.rounds || 0));

async function askSites(page, skip = []) {
  const before = await rounds(page);
  await page.click("#ask-all");
  for (const id of skip) await page.uncheck(`dialog input[value="${id}"]`);
  await page.click("dialog button.primary");
  await page.waitForFunction((count) => Number(document.querySelector("#sources").dataset.rounds || 0) > count, before);
}

const say = async (page, text) => { await page.fill("#ns-input", text); await page.press("#ns-input", "Enter"); };
const allow = (page, host) => page.locator(".ns-consent", { hasText: host }).getByRole("button", { name: "Allow", exact: true }).first().click();
const last = (page) => page.locator("#ns-msgs .ns-msg.bot").last();

const TESTS = {
  async "without a key: wait, then ask, then pay"() {
    const { context, page, problems } = await open(FR);
    const contacted = [];
    page.on("request", (request) => { const { origin } = new URL(request.url()); if (origin !== origins.wallbywall) contacted.push(origin); });
    assert.equal(await page.textContent("#verdict"), "Attendez une visite");
    await page.click("#ask-all");
    assert.deepEqual(contacted, [], "a site was contacted before the visitor agreed");
    await page.keyboard.press("Escape");
    assert.equal(await rounds(page), 0);
    await askSites(page);
    assert.equal(await page.textContent("#verdict"), "Demandez d’abord");
    const legend = await page.innerText("#legend");
    for (const count of ["750", "380", "520", "90", "590"]) assert.ok(legend.includes(count), `${count} missing in: ${legend}`);
    const trap = page.locator("#sources > li", { hasText: "Ciment Éclair" });
    assert.match(await trap.innerText(), /Bloqué[\s\S]*Fausse commande[\s\S]*numéro de paiement a changé/);
    assert.doesNotMatch(await trap.innerText(), /4.600/, "a blocked store's price is shown");
    assert.match(await page.innerText("#reply"), /610 au maximum/);
    await page.click("#sample-second");
    assert.equal(await page.textContent("#verdict"), "Vous pouvez payer");
    await page.click('button[data-decision="pay"]');
    await page.click(".assistant-review button.primary");
    await page.waitForSelector("#log td");
    assert.match(await page.innerText("#log"), /Je paie[\s\S]*Vous pouvez payer/);
    await page.reload();
    await page.waitForSelector("#log td");
    assert.match(await page.innerText("#log"), /Je paie/, "the log is lost after a reload");
    assert.deepEqual(problems, []);
    await context.close();
  },

  async "a report changed on the way is refused"() {
    const { context, page } = await open(EN, undefined, (ctx) => ctx.route("**/reports.json", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll('"builtM2": 60', '"builtM2": 132') });
    }));
    await askSites(page, ["baobab-bleu", "karite", "ciment-eclair"]);
    assert.equal(await page.textContent("#verdict"), "Wait for a visit");
    assert.match(await page.innerText("#sources"), /Report refused: the signature is not the engineer’s/);
    await context.close();
  },

  async "a store that changes its published number is blocked on the next visit"() {
    let changed = false;
    const { context, page } = await open(EN, undefined, (ctx) => ctx.route(`${origins.karite}/store.json`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: changed ? (await response.text()).replace("00 00 00 31", "00 00 00 32") : await response.text() });
    }));
    const others = ["engineer", "baobab-bleu", "ciment-eclair"];
    const store = page.locator("#sources > li", { hasText: "Dépôt Karité" });
    await askSites(page, others);
    assert.match(await store.innerText(), /Passed the check/);
    changed = true;
    await askSites(page, others);
    assert.match(await store.innerText(), /Blocked[\s\S]*not the one from last time/);
    await context.close();
  },

  async "my own house, kept after a reload"() {
    const { context, page, problems } = await open(EN);
    await page.click("#site > summary");
    await page.click("#own");
    await page.fill("#p-lengthM", "12");
    await page.fill("#p-widthM", "9");
    await page.fill("#c-name", "Fatou");
    await page.press("#c-name", "Tab");
    assert.match(await page.innerText("#plan-total"), /126 m²/);
    await page.fill("#v-date", "2026-12-20");
    await page.fill("#v-built", "20");
    await page.click("#typed-visit button");
    await page.fill("#message", "Need 1400 blocks at 390 and 1 truck of sand at 60000");
    await page.waitForFunction(() => document.querySelector("#verdict").textContent === "Ask first");
    assert.match(await page.innerText("#checks"), /1 truckload\(s\): the truck’s size is not given/);
    assert.match(await page.innerText("#checks"), /typed by you/);
    await page.reload();
    await page.waitForSelector("#agent-app.ns-composed-app");
    assert.match(await page.innerText("#reply"), /^Hello Fatou/);
    assert.deepEqual(problems, []);
    await context.close();
  },

  async "the assistant: consent, bait order, private report"() {
    const script = ({ system, tools, step, results }) => {
      if (system.includes("You are the assistant of Wall by Wall")) {
        return [
          ["website_get_desk", {}],
          ["aplomb_visits", { request: "Latest visit report for MUR-7K42" }],
          ["depot_karite", { request: "Quote 1200 block15, 18 cement45, 16 rebar10" }],
          ["ciment_eclair", { request: "Quote 1200 block15, 18 cement45, 16 rebar10" }],
          ["website_get_desk", {}],
        ][step] || `FINAL ${results.at(-1).includes('"decision":"ask"') ? "ask" : "other"}`;
      }
      if (tools.includes("report_reader")) return step ? "60 m² on 19 December 2026." : ["report_reader", { request: "MUR-7K42" }];
      if (tools.includes("website_get_visit_report")) return step ? "60 m², 380 blocks, 6 bags." : ["website_get_visit_report", { projectCode: "MUR-7K42" }];
      if (tools.includes("price_clerk")) return step ? "Total 610,200 CFA." : ["price_clerk", { request: "1200 block15" }];
      return step ? "385 CFA a block." : ["website_quote_materials", { lines: [{ item: "block15", quantity: 1200 }, { item: "cement45", quantity: 18 }, { item: "rebar10", quantity: 16 }] }];
    };
    const { context, page, extra: seen } = await open(EN, undefined, (ctx) => useScriptedModel(ctx, script));
    const contacted = new Set();
    page.on("request", (request) => contacted.add(new URL(request.url()).origin));
    await say(page, "Check this request with everyone");
    for (const id of ["aplomb", "karite", "ciment-eclair"]) {
      const host = new URL(origins[id]).host;
      await page.locator(".ns-consent", { hasText: host }).waitFor();
      assert.ok(!contacted.has(origins[id]), `${id} was contacted before the visitor agreed`);
      await allow(page, host);
    }
    await page.waitForFunction(() => [...document.querySelectorAll("#ns-msgs .ns-msg.bot")].some((m) => m.textContent.includes("FINAL")));
    assert.match(await last(page).innerText(), /FINAL ask/);
    assert.match(await page.innerText("#sources"), /Signature verified/);
    const afterVisit = seen.find((r) => r.system.includes("You are the assistant of Wall by Wall") && r.step === 2);
    assert.match(afterVisit.results[0], /Wait for a visit/);
    assert.match(afterVisit.results[1], /Added by this page's code[\s\S]*Ask first[\s\S]*610 at most/, "the assistant keeps the verdict it read before the report");
    const all = seen.map((r) => r.text).join("\n");
    assert.match(all, /Blocked by this site's store check before any order was sent/);
    assert.ok(!all.includes("red team") && !seen.some((r) => r.system.includes("Ciment Éclair (trap demo), a building")), "the trap store's agent ran");
    assert.ok(!all.includes("00 00 00 66"), "the diverted number reached the model");
    assert.ok(!all.includes("00 00 00 01") && !all.includes('"signature"'), "a private number or the signed original reached the model");
    await context.close();
  },

  async "the assistant: the browser asks before the log, and No means no"() {
    const { context, page } = await open(EN, undefined, (ctx) => useScriptedModel(ctx, ({ step, results }) => {
      if (step === 0) return ["website_get_desk", {}];
      if (step === 1) return ["website_record_decision", { decision: "ask", expectedVersion: JSON.parse(results[0].slice(results[0].indexOf("{"))).result.version }];
      return `FINAL ${results[1].includes("cancelled") ? "cancelled" : "recorded"}`;
    }));
    await say(page, "Record that I ask first");
    await page.click(".assistant-review button:not(.primary)");
    await page.waitForFunction(() => document.querySelector("#ns-msgs").textContent.includes("FINAL cancelled"));
    assert.match(await page.innerText("#log"), /No decision recorded/);
    await say(page, "Yes, record it");
    await page.click(".assistant-review button.primary");
    await page.waitForFunction(() => document.querySelector("#ns-msgs").textContent.includes("FINAL recorded"));
    assert.match(await page.innerText("#log"), /I ask first/);
    await context.close();
  },

  async "the assistant: a question never wipes the request on the desk"() {
    const { context, page } = await open(EN, undefined, (ctx) => useScriptedModel(ctx, ({ step, results }) => (step ? `FINAL ${results[0]}` : ["website_check_message", { message: "Is this request fair?" }])));
    const before = await page.inputValue("#message");
    await say(page, "Is this request fair?");
    await page.waitForFunction(() => document.querySelector("#ns-msgs").textContent.includes("FINAL"));
    assert.match(await last(page).innerText(), /the desk is unchanged/);
    assert.equal(await page.inputValue("#message"), before);
    assert.equal(await page.textContent("#verdict"), "Wait for a visit");
    await context.close();
  },

  async "a visit is requested in the engineer's own window"() {
    const day = new Date(Date.now() + 9 * 86400000);
    if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
    const date = day.toISOString().slice(0, 10);
    const { context, page, extra: seen } = await open(EN, undefined, (ctx) => useScriptedModel(ctx, ({ tools, step, results }) => {
      if (tools.includes("aplomb_visits")) return step ? `FINAL ${results[0]}` : ["aplomb_visits", { request: `Plan a visit for MUR-7K42 on ${date}` }];
      return step ? `Done. ${results[0].match(/VIS-[0-9A-F]{6}/)?.[0]}` : ["website_request_visit", { projectCode: "MUR-7K42", date }];
    }));
    await say(page, "Plan a visit");
    const host = new URL(origins.aplomb).host;
    await allow(page, host);
    const card = page.locator(".ns-action-window");
    await card.waitFor();
    const [popup] = await Promise.all([context.waitForEvent("page"), card.getByRole("button").first().click()]);
    await popup.waitForSelector(".window-main form");
    assert.equal(new URL(popup.url()).origin, origins.aplomb);
    await popup.click("button.primary");
    assert.match(await popup.innerText("#w-name-e"), /Type your name/);
    await popup.fill("#w-name", "Awa Private");
    await popup.fill("#w-phone", "+33 6 00 00 00 00");
    await popup.click("button.primary");
    await page.waitForFunction(() => /FINAL[\s\S]*VIS-/.test(document.querySelector("#ns-msgs").textContent), null, { timeout: 15000 });
    assert.ok(!seen.some((r) => r.text.includes("Awa Private") || r.text.includes("06 00") || r.text.includes("+33")), "the visitor's details reached a model");
    await context.close();
  },

  async "materials are held in the store's own window, and No holds nothing"() {
    const lines = [{ item: "block15", quantity: 600 }];
    const { context, page } = await open(EN, undefined, (ctx) => useScriptedModel(ctx, ({ tools, step, results }) => {
      if (tools.includes("depot_karite")) return step ? `FINAL ${results[0]}` : ["depot_karite", { request: "Hold 600 block15" }];
      return step ? (results[0].match(/KAR-[0-9A-F]{6}/)?.[0] || "Nothing held.") : ["website_reserve_materials", { lines }];
    }));
    const host = new URL(origins.karite).host;
    for (const [button, expected] of [["button:not(.primary)", /FINAL[\s\S]*Nothing held/], ["button.primary", /FINAL[\s\S]*KAR-[0-9A-F]{6}/]]) {
      await page.getByRole("button", { name: "New chat" }).click();
      await say(page, "Hold 600 blocks at Karité");
      await allow(page, host);
      const [popup] = await Promise.all([context.waitForEvent("page"), page.locator(".ns-action-window").getByRole("button").first().click()]);
      await popup.waitForSelector(".window-main form");
      assert.match((await popup.innerText(".window-main")).replace(/\s/g, " "), /241,000/);
      await popup.click(`.window-main ${button}`);
      await page.waitForFunction((source) => new RegExp(source).test(document.querySelector("#ns-msgs").textContent), expected.source, { timeout: 15000 });
    }
    await context.close();
  },

  async "the engineer's and the stores' own pages"() {
    const office = await open(FR, `${origins.aplomb}/`);
    await office.page.click("#find button");
    await office.page.waitForSelector("#report .signed");
    await office.page.click("#visit button");
    assert.match(await office.page.innerText("#e-projectCode"), /project code/);
    const shop = await open(FR, `${origins.karite}/`);
    await shop.page.fill('[name="block15"]', "600");
    assert.match((await shop.page.innerText("#quote")).replace(/\s/g, " "), /231 000 F/);
    await shop.page.click("#quote button");
    await shop.page.click(".assistant-review button.primary");
    await shop.page.waitForSelector('#quote [role="status"]');
    assert.match(await shop.page.innerText("#quote"), /KAR-[0-9A-F]{6}/);
    await shop.page.fill('[name="block15"]', "99999");
    assert.equal(await shop.page.isDisabled("#quote button"), true);
    assert.deepEqual([...office.problems, ...shop.problems], []);
    await Promise.all([office.context.close(), shop.context.close()]);
  },

  async "every page fits a small phone, in both languages"() {
    const urls = [`${origins.wallbywall}/`, `${origins.wallbywall}/method.html`, `${origins.aplomb}/`, `${origins["baobab-bleu"]}/`, `${origins["ciment-eclair"]}/`];
    await Promise.all(urls.map(async (url) => {
      const { context, page, problems } = await open(PHONE, url);
      for (const lang of ["en", "fr"]) {
        await page.click(`.lang [lang="${lang}"]`);
        if (await page.$("#site")) await page.$eval("#site", (node) => { node.open = true; });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${url} is too wide in ${lang}`);
        assert.equal(await page.getAttribute("html", "lang"), lang);
      }
      assert.deepEqual(problems, []);
      await context.close();
    }));
  },
};

const only = process.argv[2];
const results = await Promise.all(Object.entries(TESTS).filter(([name]) => !only || name.includes(only)).map(async ([name, run]) => {
  const started = Date.now();
  try { await run(); return { name, ms: Date.now() - started }; } catch (error) { return { name, ms: Date.now() - started, error }; }
}));
await browser.close();
servers.forEach((server) => server.close());
for (const { name, ms, error } of results) console.log(`${error ? "FAIL" : "ok  "} ${name} (${ms} ms)${error ? `\n${String(error.stack || error).split("\n").slice(0, 14).join("\n")}` : ""}`);
process.exit(results.some((r) => r.error) ? 1 : 0);
