// The decision: pay, ask first, or wait for a visit. Same inputs, same answer, every time.
// A model may explain this result. It never makes it.
import { ITEMS, PRICE_CAPS } from "./method.js";
import { remainingNeeds, wallArea } from "./quantities.js";
import { normalizePhone } from "./message-parser.js";

/** Asked price more than this far above the best store quote is worth a question. */
export const PRICE_MARGIN = 0.15;
/** Blocks bought but neither in the wall nor in the pile, above this share, are worth a question. */
export const LOSS_MARGIN = 0.10;

const sum = (list, pick) => list.reduce((total, entry) => total + (pick(entry) || 0), 0);

/** The visit counts only when its signature is good and it came after the last transfer. */
function checkVisit(project, visit) {
  if (!visit) return { id: "visit", status: "wait", why: "none" };
  if (visit.source === "engineer" && !visit.verified) return { id: "visit", status: "wait", why: "bad_signature" };
  const last = project.transfers.map((t) => t.date).sort().at(-1);
  if (last && visit.date < last) return { id: "visit", status: "wait", why: "before_transfer", visitDate: visit.date, transferDate: last };
  return { id: "visit", status: "ok", why: visit.source === "engineer" ? "signed" : "typed", visitDate: visit.date, builtM2: visit.builtM2, engineer: visit.engineer || "" };
}

/** Compare blocks bought so far with blocks an engineer can see. */
function checkBalance(project, visit) {
  const bought = sum(project.transfers, (t) => t.blocks);
  if (!visit || !bought) return null;
  const inWall = Math.round(visit.builtM2 * 12.5);
  const onSite = visit.stock?.block || 0;
  const missing = Math.max(0, bought - inWall - onSite);
  const share = missing / bought;
  return { id: "balance", status: share > LOSS_MARGIN ? "ask" : "ok", bought, inWall, onSite, missing, share };
}

function checkQuantity(line, remaining) {
  if (line.trucks) return { id: `quantity:${line.item}`, item: line.item, status: "ask", why: "truck_size", trucks: line.trucks };
  const need = remaining.forItem(line.item);
  const extra = Math.max(0, line.quantity - need.high);
  return { id: `quantity:${line.item}`, item: line.item, status: extra > 0 ? "ask" : "ok", why: extra > 0 ? "above" : "within", asked: line.quantity, need, extra };
}

/** The lowest price among stores that passed the guard. */
export function bestQuote(item, quotes) {
  const offers = quotes.filter((q) => q.trusted).flatMap((q) => q.lines.filter((l) => l.item === item && l.unitPrice).map((l) => ({ store: q.store, name: q.name, unitPrice: l.unitPrice })));
  return offers.sort((a, b) => a.unitPrice - b.unitPrice)[0] || null;
}

function checkPrice(line, quotes) {
  const id = `price:${line.item}`;
  if (!line.unitPrice) return { id, item: line.item, status: "info", why: "no_price" };
  const cap = PRICE_CAPS.perBag[line.item] || null;
  const best = bestQuote(line.item, quotes);
  if (cap && line.unitPrice > cap) return { id, item: line.item, status: "ask", why: "above_cap", asked: line.unitPrice, cap, best };
  if (best && line.unitPrice > best.unitPrice * (1 + PRICE_MARGIN)) return { id, item: line.item, status: "ask", why: "above_quote", asked: line.unitPrice, cap, best };
  if (!best && !cap) return { id, item: line.item, status: "info", why: "not_compared", asked: line.unitPrice };
  return { id, item: line.item, status: "ok", why: best ? "near_quote" : "under_cap", asked: line.unitPrice, cap, best };
}

function checkPayee(project, request) {
  if (!request.phones.length) return request.saysNewNumber ? { id: "payee", status: "ask", why: "says_new" } : null;
  const known = project.contact.payees.map(normalizePhone);
  const unknown = request.phones.map(normalizePhone).filter((phone) => !known.includes(phone));
  if (unknown.length) return { id: "payee", status: "ask", why: "new_number", given: unknown, known };
  return { id: "payee", status: "ok", why: "known_number", known };
}

function checkSum(request) {
  if (!request.statedTotal || request.lines.some((l) => !l.unitPrice || !l.quantity)) return null;
  const computed = sum(request.lines, (l) => l.quantity * l.unitPrice);
  return { id: "sum", status: Math.abs(computed - request.statedTotal) <= Math.max(100, computed * 0.005) ? "ok" : "ask", stated: request.statedTotal, computed };
}

/** What the request would cost at the needed quantity and a fair price. */
function fairAmount(checks, request) {
  let asked = 0;
  let fair = 0;
  for (const line of request.lines) {
    if (!line.quantity || !line.unitPrice) return null;
    const quantity = checks.find((c) => c.id === `quantity:${line.item}`);
    const price = checks.find((c) => c.id === `price:${line.item}`);
    const fairQuantity = quantity.status === "ask" ? quantity.need.high : line.quantity;
    const fairPrice = price.status === "ask" ? Math.min(price.cap || Infinity, price.best?.unitPrice || Infinity) : line.unitPrice;
    asked += line.quantity * line.unitPrice;
    fair += fairQuantity * fairPrice;
  }
  return { asked, fair, difference: asked - fair };
}

/**
 * Check a request against a project.
 * project: {plan, contact, transfers}. visit: null or {date, builtM2, stock, verified}.
 * request: from parseMessage. quotes: [{store, name, trusted, lines}].
 */
export function decide({ project, visit, request, quotes = [] }) {
  const remaining = remainingNeeds(project.plan, { builtM2: visit?.builtM2 || 0, beamDone: visit?.beamDone || false, stock: visit?.stock || {} });
  const checks = [checkVisit(project, visit)];
  const balance = checkBalance(project, visit);
  if (balance) checks.push(balance);
  for (const line of request.lines) checks.push(checkQuantity(line, remaining), checkPrice(line, quotes));
  const payee = checkPayee(project, request);
  if (payee) checks.push(payee);
  const total = checkSum(request);
  if (total) checks.push(total);
  let decision = "pay";
  if (checks.some((c) => c.status === "ask")) decision = "ask";
  if (checks.some((c) => c.status === "wait")) decision = "wait";
  if (!request.lines.length) decision = "none";
  const amounts = request.lines.length ? fairAmount(checks, request) : null;
  return { decision, checks, amounts, remaining: { totalM2: remaining.totalM2, builtM2: remaining.builtM2, leftM2: remaining.leftM2, beamM3: remaining.beamM3 } };
}

/** How the blocks split for the drawing: every block drawn is a block counted. */
export function blockPicture({ project, visit, request }) {
  const total = Math.round(wallArea(project.plan) * 12.5);
  const seen = Math.min(total, Math.round((visit?.builtM2 || 0) * 12.5));
  const stock = Math.min(total - seen, visit?.stock?.block || 0);
  const asked = sum(request.lines.filter((l) => ITEMS[l.item].family === "block"), (l) => l.quantity);
  const remaining = remainingNeeds(project.plan, { builtM2: visit?.builtM2 || 0, stock: visit?.stock || {} });
  const need = remaining.forItem("block15");
  const useful = Math.min(asked, total - seen - stock);
  const spare = Math.max(0, Math.min(asked, need.high) - useful);
  const surplus = Math.max(0, asked - need.high);
  return { total, seen, stock, asked, useful, spare, surplus, empty: total - seen - stock - useful, need };
}
