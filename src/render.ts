// Renders a memo card as a standalone HTML page, laid out like the card in the app.
import type { memoCard } from "./memo.js";

type Card = ReturnType<typeof memoCard>;
type Row = { label: string; value: string; copy?: string };
type Metric = { label: string; value: string; delta?: string; tone?: string };
type Score = { label: string; value: number; max: number; note: string };
type Link = { label: string; url: string };
type Section = {
  id: string;
  title: string;
  text?: string;
  rows?: (Row | null)[];
  metrics?: Metric[];
  items?: { level: string; text: string }[];
  score?: Score | null;
  links?: Link[];
  sources?: string[];
};

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]!);
const href = (u: string) => (/^https:\/\//.test(u) ? esc(u) : "#");

const TONE: Record<string, string> = { up: "#4ade80", down: "#f87171", warn: "#fbbf24" };
const LEVEL: Record<string, string> = { high: "#f87171", medium: "#fbbf24", low: "#4ade80", unknown: "#9ca3af" };

const CSS = `
body{margin:0;background:#0b0c0e;color:#e5e7eb;font:14px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:640px;margin:32px auto;padding:0 16px}
.card{background:#121418;border:1px solid #23262d;border-radius:14px;padding:20px}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
h1{font-size:20px;margin:0}
.mint{color:#9ca3af;font:12px ui-monospace,monospace}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.chip{border:1px solid #2d313a;border-radius:999px;padding:2px 10px;font-size:12px;color:#cbd5e1}
.risk{display:inline-block;border-radius:8px;padding:4px 10px;font-weight:600;font-size:13px}
.take{margin:12px 0 4px;font-size:15px}
section{border-top:1px solid #23262d;margin-top:16px;padding-top:12px}
h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#9ca3af;margin:0 0 8px}
p{margin:0 0 10px}
.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}
.metric{background:#181b20;border-radius:10px;padding:8px}
.ml{font-size:11px;color:#9ca3af}
.mv{font-weight:600}
.md{font-size:11px}
table{width:100%;border-collapse:collapse;font-size:13px}
td{padding:4px 0;border-bottom:1px solid #1d2026}
td:last-child{text-align:right;color:#cbd5e1}
.items{list-style:none;padding:0;margin:0 0 10px}
.items li{display:flex;gap:8px;align-items:baseline;padding:2px 0}
.dot{width:8px;height:8px;border-radius:50%;flex:none;transform:translateY(-1px)}
.score{margin-bottom:10px}
.sl{font-size:13px}
.bar{height:6px;background:#23262d;border-radius:3px;margin-top:4px}
.bar div{height:100%;background:#8b5cf6;border-radius:3px}
.links{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px}
a{color:#a78bfa;text-decoration:none;font-size:13px}
.src{font-size:11px;color:#6b7280;margin-top:6px}
footer{display:flex;justify-content:space-between;margin-top:18px;font-size:12px;color:#6b7280}
`;

function metric(m: Metric) {
  const color = TONE[m.tone ?? ""] ?? "#9ca3af";
  const delta = m.delta ? `<div class="md" style="color:${color}">${esc(m.delta)}</div>` : "";
  return `<div class="metric"><div class="ml">${esc(m.label)}</div><div class="mv">${esc(m.value)}</div>${delta}</div>`;
}

function score(s: Score) {
  const width = Math.max(0, Math.min(100, (s.value / s.max) * 100));
  const label = `<div class="sl">${esc(s.label)} <b>${s.value}/${s.max}</b> · ${esc(s.note)}</div>`;
  return `<div class="score">${label}<div class="bar"><div style="width:${width}%"></div></div></div>`;
}

const item = (x: { level: string; text: string }) =>
  `<li><span class="dot" style="background:${LEVEL[x.level] ?? "#9ca3af"}"></span>${esc(x.text)}</li>`;

const row = (r: Row) => `<tr><td>${esc(r.label)}</td><td>${esc(r.value)}</td></tr>`;

const link = (l: Link) =>
  `<a href="${href(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`;

function section(s: Section): string {
  const rows = (s.rows ?? []).filter((r): r is Row => Boolean(r));
  let html = `<section><h2>${esc(s.title)}</h2>`;
  if (s.text) html += `<p>${esc(s.text)}</p>`;
  if (s.metrics?.length) html += `<div class="metrics">${s.metrics.map(metric).join("")}</div>`;
  if (s.score) html += score(s.score);
  if (s.items?.length) html += `<ul class="items">${s.items.map(item).join("")}</ul>`;
  if (rows.length) html += `<table>${rows.map(row).join("")}</table>`;
  if (s.links?.length) html += `<div class="links">${s.links.map(link).join("")}</div>`;
  if (s.sources?.length) html += `<div class="src">Source: ${s.sources.map(esc).join(", ")}</div>`;
  return html + "</section>";
}

export function memoHtml(card: Card): string {
  const c = card.coin;
  const color = LEVEL[card.risk.level];
  const name = c.name ? ` <span style="color:#9ca3af;font-weight:400">${esc(c.name)}</span>` : "";
  const chips = card.chips.map((x) => `<span class="chip">${esc(x)}</span>`).join("");
  const sections = (card.sections as unknown as Section[]).map(section).join("\n");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(c.symbol)} memo · Rings AI</title><style>${CSS}</style></head><body><main><div class="card">
<header><h1>${esc(c.symbol)}${name}</h1><span class="mint">${esc(c.mint)}</span></header>
<div class="chips">${chips}</div>
<span class="risk" style="background:${color}22;color:${color}">${esc(card.risk.label)} · ${esc(card.risk.count)}</span>
${card.take ? `<p class="take">${esc(card.take)}</p>` : ""}
${sections}
<footer><span>Checked at ${esc(card.checkedAt)} · Not advice.</span><a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Data by CoinGecko ↗</a></footer>
</div></main></body></html>`;
}
