// Lightweight charts (no library): HTML bars and an SVG donut.
// Colours come from CSS variables so light/dark mode both work.
import { esc, money } from "./utils.js";

// Vertical bars, one per item: [{ label, value, color }]
export function barChart(items) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return `<div class="vbars" role="img" aria-label="${esc(items.map((i) => `${i.label} ${money(i.value)}`).join("、"))}">
    ${items.map((i) => `<div class="vbar">
      <span class="v num">${i.value ? money(i.value).replace("NT$", "") : ""}</span>
      <div class="track"><div class="fill" style="height:${(i.value / max) * 100}%;background:${i.color}"></div></div>
      <span class="l">${esc(i.label)}</span>
    </div>`).join("")}
  </div>`;
}

// Donut with legend: [{ label, value, color }]
export function donut(items) {
  const total = items.reduce((n, i) => n + i.value, 0);
  const r = 40, c = 2 * Math.PI * r;
  let off = 0;
  const arcs = total
    ? items.filter((i) => i.value > 0).map((i) => {
        const len = (i.value / total) * c;
        const gap = items.filter((x) => x.value > 0).length > 1 ? 1.2 : 0;
        const s = `<circle r="${r}" cx="50" cy="50" fill="none" stroke="${i.color}" stroke-width="16"
          stroke-dasharray="${Math.max(0, len - gap)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"><title>${esc(i.label)} ${money(i.value)}</title></circle>`;
        off += len;
        return s;
      }).join("")
    : `<circle r="${r}" cx="50" cy="50" fill="none" stroke="var(--line)" stroke-width="16"/>`;
  return `<div class="donut">
    <svg viewBox="0 0 100 100" role="img" aria-label="分類占比">${arcs}
      <text x="50" y="47" class="dt">合計</text><text x="50" y="60" class="dv">${total ? money(total).replace("NT$", "") : "0"}</text></svg>
    <ul class="legend">${items.map((i) => `<li><i style="background:${i.color}"></i><span>${esc(i.label)}</span>
      <b class="num">${money(i.value)}</b><em class="num">${total ? Math.round((i.value / total) * 100) : 0}%</em></li>`).join("")}</ul>
  </div>`;
}

// Horizontal stacked bars per month: rows [{ label:"2026/11", segs:[{ value, color, name }] }]
export function monthBars(rows, legend = []) {
  const max = Math.max(1, ...rows.map((r) => r.segs.reduce((n, s) => n + s.value, 0)));
  const lg = legend.length
    ? `<div class="mlegend">${legend.map((l) => `<span><i style="background:${l.color}"></i>${esc(l.name)}</span>`).join("")}</div>`
    : "";
  return `${lg}<div class="hbars">${rows.map((r) => {
    const tot = r.segs.reduce((n, s) => n + s.value, 0);
    return `<div class="hrow"><span class="hl num">${esc(r.label)}</span>
      <div class="htrack">${r.segs.filter((s) => s.value > 0).map((s) => `<div style="width:${(s.value / max) * 100}%;background:${s.color}" title="${esc(s.name)} ${money(s.value)}"></div>`).join("")}</div>
      <span class="hv num">${tot ? money(tot) : "—"}</span></div>`;
  }).join("")}</div>`;
}
