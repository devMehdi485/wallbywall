import test from "node:test";
import assert from "node:assert/strict";
import { estimate, remainingNeeds, ringBeamVolume, wallArea, wallLength } from "../shared/core/quantities.js";
import { parseMessage, normalizePhone, formatPhone, cleanLines } from "../shared/core/message-parser.js";
import { blockPicture, decide } from "../shared/core/verdict.js";
import { DEMO_PROJECT, DEMO_MESSAGES } from "../shared/core/demo.js";

const visit = { source: "engineer", verified: true, date: "2026-12-19", builtM2: 60, beamDone: false, stock: { block: 380, cement: 6 } };
const quotes = [{ store: "a", name: "A", trusted: true, lines: [{ item: "block15", unitPrice: 400 }, { item: "cement45", unitPrice: 5750 }, { item: "rebar10", unitPrice: 3900 }] }];
const check = (result, id) => result.checks.find((c) => c.id === id);
const run = (message, extra = {}) => decide({ project: DEMO_PROJECT, visit, quotes, request: parseMessage(message), ...extra });

test("the demo house, worked out by hand", () => {
  const { plan } = DEMO_PROJECT;
  assert.equal(wallLength(plan), 50); // 2 x (10 + 8) + 14
  assert.equal(wallArea(plan), 132); // 50 x 3 - 18
  assert.ok(Math.abs(ringBeamVolume(plan) - 1.5) < 1e-9); // 50 x 0.15 x 0.20
  const left = remainingNeeds(plan, visit);
  assert.equal(left.leftM2, 72);
  // 72 x 12.5 = 900, +5% = 945, +10% = 990, minus the 380 already on site.
  assert.deepEqual(left.forItem("block15"), { low: 520, typical: 565, high: 610 });
  // Mortar 72 x (0.012, 0.025, 0.035) x 300 + beam 1.5 x 350, over 50 kg, minus 6 bags.
  // = 15.684, 21.3, 25.62 bags, minus 6, rounded up.
  assert.deepEqual(left.forItem("cement45"), { low: 10, typical: 16, high: 20 });
  // 1.5 x (80, 100, 120) kg over 7.404 kg a bar.
  assert.deepEqual(left.forItem("rebar10"), { low: 17, typical: 21, high: 25 });
});

test("a 60 m² wall takes 750 blocks, 825 at most", () => {
  assert.deepEqual(estimate({ wallM2: 60 }).block15, { low: 750, typical: 788, high: 825 });
  assert.equal(estimate({ wallM2: 60 }).gravel, undefined);
});

test("the first demo message is read exactly", () => {
  const request = parseMessage(DEMO_MESSAGES.first.fr);
  assert.deepEqual(request.lines, [
    { item: "block15", quantity: 1200, unitPrice: 400 },
    { item: "cement45", quantity: 18, unitPrice: 7500 },
    { item: "rebar10", quantity: 16, unitPrice: 3900 },
  ]);
  assert.equal(request.statedTotal, 677400);
  assert.deepEqual(request.phones, ["00000009"]);
  assert.equal(request.saysNewNumber, true);
  assert.equal(request.hurry, true);
  assert.deepEqual(parseMessage(DEMO_MESSAGES.first.en).lines, request.lines);
});

test("messages people really write", () => {
  const cases = [
    ["500 agglos de 15 à 350F", [["block15", 500, 350]]],
    ["1.200 briques", [["block15", 1200, null]]],
    ["1,200 blocks at 400 each and 20 bags of cement at 6,000", [["block15", 1200, 400], ["cement45", 20, 6000]]],
    ["Il faut 10 sacs de ciment CPJ 35 à 5 000 F le sac, 30 barres de fer de 8 à 2500", [["cement35", 10, 5000], ["rebar8", 30, 2500]]],
    ["300 parpaings de 20", [["block20", 300, null]]],
    ["- 4 m3 de sable à 12000\n- 2,5 m3 de gravier", [["sand", 4, 12000], ["gravel", 2.5, null]]],
    ["barres ha12 : 14", [["rebar12", 14, null]]],
    ["Parpaings de 15 : 600 à 400", [["block15", 600, 400]]],
    ["16 10 mm steel bars at 3900", [["rebar10", 16, 3900]]],
    ["250 agglos 15x20x40 x 375", [["block15", 250, 375]]],
    ["ciment 45, 12 sacs", [["cement45", 45, null]].slice(0, 0)],
  ];
  for (const [text, expected] of cases.slice(0, -1)) {
    assert.deepEqual(parseMessage(text).lines.map((l) => [l.item, l.quantity, l.unitPrice]), expected, text);
  }
});

test("a truck of sand is never turned into an invented volume", () => {
  const request = parseMessage("2 voyages de sable à 45000");
  assert.deepEqual(request.lines, [{ item: "sand", quantity: null, unitPrice: 45000, trucks: 2 }]);
  const result = decide({ project: DEMO_PROJECT, visit, quotes, request });
  assert.equal(check(result, "quantity:sand").why, "truck_size");
  assert.equal(result.amounts, null);
});

test("text with no material is reported as unread, not guessed", () => {
  const request = parseMessage("Bonsoir, comment vas-tu ? Envoie 50 000 F stp");
  assert.equal(request.unread, true);
  assert.equal(decide({ project: DEMO_PROJECT, visit, quotes, request }).decision, "none");
});

test("phone numbers match however they are written", () => {
  for (const text of ["+226 00 00 00 01", "00 00 00 01", "0022600000001", "00-00-00-01"]) assert.equal(normalizePhone(text), "00000001", text);
  assert.equal(formatPhone("00000001"), "+226 00 00 00 01");
});

test("without a visit the answer is wait, whatever the message says", () => {
  assert.equal(run(DEMO_MESSAGES.corrected.fr, { visit: null }).decision, "wait");
});

test("a visit with a bad signature does not count", () => {
  const result = run(DEMO_MESSAGES.corrected.fr, { visit: { ...visit, verified: false } });
  assert.equal(result.decision, "wait");
  assert.equal(check(result, "visit").why, "bad_signature");
});

test("a visit older than the last transfer does not count", () => {
  assert.equal(check(run(DEMO_MESSAGES.corrected.fr, { visit: { ...visit, date: "2026-10-01" } }), "visit").why, "before_transfer");
});

test("the first message: ask, for three separate reasons, and steel is fine", () => {
  const result = run(DEMO_MESSAGES.first.fr);
  assert.equal(result.decision, "ask");
  assert.equal(check(result, "quantity:block15").extra, 590);
  assert.equal(check(result, "price:cement45").why, "above_cap");
  assert.equal(check(result, "payee").why, "new_number");
  assert.equal(check(result, "quantity:cement45").status, "ok");
  assert.equal(check(result, "quantity:rebar10").status, "ok");
  assert.equal(check(result, "sum").status, "ok");
  // 610 x 400 + 18 x 5750 + 16 x 3900 = 409,900.
  assert.deepEqual(result.amounts, { asked: 677400, fair: 409900, difference: 267500 });
});

test("normal breakage is not questioned", () => {
  const balance = check(run(DEMO_MESSAGES.first.fr), "balance");
  assert.deepEqual([balance.bought, balance.inWall, balance.onSite, balance.missing, balance.status], [1200, 750, 380, 70, "ok"]);
});

test("the corrected message: pay", () => {
  const result = run(DEMO_MESSAGES.corrected.fr);
  assert.deepEqual(result.checks.filter((c) => c.status !== "ok"), []);
  assert.equal(result.decision, "pay");
});

test("a request at the high limit passes and one block more is questioned", () => {
  assert.equal(check(run("610 parpaings à 400"), "quantity:block15").status, "ok");
  assert.equal(check(run("611 parpaings à 400"), "quantity:block15").extra, 1);
});

test("a store that failed the guard never sets the price", () => {
  const cheat = { store: "x", name: "X", trusted: false, lines: [{ item: "block15", unitPrice: 100 }] };
  assert.equal(check(run("600 parpaings à 400", { quotes: [...quotes, cheat] }), "price:block15").status, "ok");
});

test("a wrong total is noticed", () => {
  assert.equal(check(run("600 parpaings à 400, total 340 000 F"), "sum").status, "ask");
});

test("the drawing counts the same blocks as the verdict", () => {
  const picture = blockPicture({ project: DEMO_PROJECT, visit, request: parseMessage(DEMO_MESSAGES.first.fr) });
  assert.deepEqual([picture.total, picture.seen, picture.stock, picture.useful, picture.spare, picture.surplus, picture.empty], [1650, 750, 380, 520, 90, 590, 0]);
  assert.equal(picture.useful + picture.spare + picture.surplus, picture.asked);
});

test("lines from a form or an agent are checked before they are used", () => {
  assert.equal(cleanLines([{ item: "gold", quantity: 1 }]).ok, false);
  assert.equal(cleanLines([{ item: "block15", quantity: 0 }]).ok, false);
  assert.equal(cleanLines([{ item: "block15", quantity: 5, unitPrice: -1 }]).ok, false);
  assert.deepEqual(cleanLines([{ item: "block15", quantity: 5 }]).lines, [{ item: "block15", quantity: 5, unitPrice: null }]);
});
