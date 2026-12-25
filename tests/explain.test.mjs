import test from "node:test";
import assert from "node:assert/strict";
import { chalkCode, checkSentence, checkTitle, replyMessage } from "../shared/core/explain.js";
import { decide } from "../shared/core/verdict.js";
import { parseMessage } from "../shared/core/message-parser.js";
import { DEMO_MESSAGES, DEMO_PROJECT } from "../shared/core/demo.js";

const visit = { source: "engineer", verified: true, date: "2026-12-19", builtM2: 60, stock: { block: 380, cement: 6 } };
const quotes = [{ store: "a", name: "Dépôt A", trusted: true, lines: [{ item: "block15", unitPrice: 300 }] }];
const messages = [DEMO_MESSAGES.first.fr, DEMO_MESSAGES.corrected.en, "2 voyages de sable", "600 parpaings à 400, total 100 000 F", "500 briques", "700 parpaings à 250, au numéro 00 00 00 01"];

test("every check has a title and a sentence in both languages", () => {
  for (const message of messages) {
    for (const seen of [visit, null, { ...visit, date: "2026-01-01" }, { ...visit, verified: false }, { ...visit, source: "typed" }, { ...visit, stock: { block: 0 } }]) {
      const result = decide({ project: DEMO_PROJECT, visit: seen, quotes, request: parseMessage(message) });
      for (const check of result.checks) {
        for (const lang of ["fr", "en"]) {
          const text = `${checkTitle(check, lang)} ${checkSentence(check, lang)}`;
          assert.ok(checkSentence(check, lang), `${check.id} ${check.why} ${lang}`);
          assert.doesNotMatch(text, /undefined|NaN|null|\[object/, text);
        }
      }
    }
  }
});

test("the message never accuses anyone", () => {
  for (const message of messages) {
    for (const lang of ["fr", "en"]) {
      const result = decide({ project: DEMO_PROJECT, visit: { ...visit, stock: { block: 0 } }, quotes, request: parseMessage(message) });
      const text = replyMessage({ result, contact: DEMO_PROJECT.contact, lang });
      assert.doesNotMatch(text, /\b(lie|liar|lying|steal|stole|fraud|scam|cheat|mens|menteur|menti|vol[ée]?|voleur|arnaque|fraude|triche)\b/i);
      assert.doesNotMatch(text, /undefined|NaN|null/);
    }
  }
});

test("the first demo reply asks three questions and gives the corrected amount", () => {
  const result = decide({ project: DEMO_PROJECT, visit, quotes: [], request: parseMessage(DEMO_MESSAGES.first.en) });
  const text = replyMessage({ result, contact: DEMO_PROJECT.contact, lang: "en" });
  assert.match(text, /^Hello Issa/);
  assert.match(text, /3\. The number is not the one I usually use/);
  assert.doesNotMatch(text, /4\. /);
  assert.match(text, /409,900 CFA instead of 677,400 CFA/);
});

test("chalk codes avoid letters that look alike", () => {
  for (let i = 0; i < 500; i += 1) assert.match(chalkCode(), /^[ACEFHJKLMNPRTUVWXY]{2}-[1-9]\d$/);
});
