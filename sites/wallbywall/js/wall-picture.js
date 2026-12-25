// The drawing: one rectangle is one block. layout() decides where each block goes and has
// no DOM, so a test can count them.
const W = 10;
const H = 5;
const GAP = 0.9;

/** Lay the wall so it is about 3.4 times as wide as it is high, or 1.8 on a phone. */
export function layout(picture, narrow = false) {
  const { total } = picture;
  const ratio = narrow ? 1.8 : 3.4;
  const columns = Math.max(4, Math.round(Math.sqrt((total * ratio) / 2)));
  const rows = Math.ceil(total / columns);
  const groups = { seen: [], stock: [], useful: [], empty: [] };
  const order = [["seen", picture.seen], ["stock", picture.stock], ["useful", picture.useful], ["empty", picture.empty]];
  let index = 0;
  for (const [name, count] of order) {
    for (let i = 0; i < count; i += 1, index += 1) {
      const row = Math.floor(index / columns);
      // Every other course is shifted by half a block, as a mason lays them.
      groups[name].push([(index % columns) * W + (row % 2 ? W / 2 : 0), (rows - 1 - row) * H]);
    }
  }
  return { wall: { groups, width: columns * W + W / 2, height: rows * H }, pile: heap(picture.surplus, Math.max(6, Math.round(rows * (narrow ? 0.5 : 0.8)))), pallet: stack(picture.spare, Math.max(4, Math.round(rows * 0.3))) };
}

/** Too many blocks: a heap that narrows by one block per course. */
function heap(count, wantedRows) {
  if (!count) return null;
  const rows = Math.min(wantedRows, Math.max(1, Math.floor((Math.sqrt(8 * count + 1) - 1) / 2)));
  const base = Math.ceil((count + (rows * (rows - 1)) / 2) / rows);
  const blocks = [];
  for (let row = 0; row < rows && blocks.length < count; row += 1) {
    for (let i = 0; i < base - row && blocks.length < count; i += 1) blocks.push([i * W + (row * W) / 2, (rows - 1 - row) * H]);
  }
  return { blocks, width: base * W, height: rows * H };
}

/** The allowance for breakage: a tidy stack. */
function stack(count, wantedRows) {
  if (!count) return null;
  const rows = Math.min(wantedRows, count);
  const columns = Math.ceil(count / rows);
  return { blocks: Array.from({ length: count }, (_, i) => [(i % columns) * W, (rows - 1 - Math.floor(i / columns)) * H]), width: columns * W, height: rows * H };
}

const NS = "http://www.w3.org/2000/svg";
const path = (blocks) => blocks.map(([x, y]) => `M${x} ${y}h${W - GAP}v${H - GAP}h-${W - GAP}z`).join("");

function svg(width, height, groups) {
  const node = document.createElementNS(NS, "svg");
  node.setAttribute("viewBox", `0 0 ${width} ${height}`);
  node.setAttribute("aria-hidden", "true");
  for (const [name, blocks] of groups) {
    if (!blocks.length) continue;
    const shape = document.createElementNS(NS, "path");
    shape.setAttribute("class", `b-${name}`);
    shape.setAttribute("d", path(blocks));
    node.append(shape);
  }
  return node;
}

/** Draw into three boxes: the wall, the breakage stack and the heap. */
export function draw(boxes, picture, narrow) {
  const plan = layout(picture, narrow);
  boxes.wall.replaceChildren(svg(plan.wall.width, plan.wall.height, Object.entries(plan.wall.groups)));
  // The same scale everywhere: a block has the same size in all three drawings.
  const scale = (width) => `${width}fr`;
  const parts = [scale(plan.wall.width)];
  for (const [box, part, name] of [[boxes.pallet, plan.pallet, "spare"], [boxes.pile, plan.pile, "surplus"]]) {
    box.closest("[data-part]").hidden = !part;
    box.replaceChildren(...(part ? [svg(part.width, part.height, [[name, part.blocks]])] : []));
    if (part) parts.push(scale(part.width));
    box.style.setProperty("--share", part ? part.width / plan.wall.width : 0);
  }
  boxes.root.style.setProperty("--columns", parts.join(" "));
}
