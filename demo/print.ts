// Prints a memo card to the terminal and saves an HTML copy in out/.
import { mkdirSync, writeFileSync } from "node:fs";
import type { memoCard } from "../src/memo.js";
import { memoHtml } from "../src/render.js";

type Card = ReturnType<typeof memoCard>;
type Section = {
  title: string;
  text?: string;
  metrics?: { label: string; value: string; delta?: string }[];
  rows?: ({ label: string; value: string } | null)[];
  items?: { level: string; text: string }[];
  links?: { label: string; url: string }[];
};

export function printCard(card: Card) {
  console.log(`\n${card.coin.symbol} · ${card.chips.join(" · ")}`);
  console.log(`${card.risk.label} (${card.risk.count})${card.take ? `\n${card.take}` : ""}`);
  for (const s of card.sections as unknown as Section[]) {
    console.log(`\n== ${s.title}`);
    if (s.text) console.log(`   ${s.text}`);
    for (const x of s.metrics ?? []) console.log(`   ${x.label}: ${x.value}${x.delta ? ` (${x.delta})` : ""}`);
    for (const x of s.rows ?? []) if (x) console.log(`   ${x.label}: ${x.value}`);
    for (const x of s.items ?? []) console.log(`   [${x.level}] ${x.text}`);
    for (const x of s.links ?? []) console.log(`   ↗ ${x.label}: ${x.url}`);
  }
  console.log("\nData by CoinGecko: https://www.coingecko.com/en/api");
}

export function saveCard(card: Card): string {
  mkdirSync("out", { recursive: true });
  const name = card.coin.symbol.replace(/[^A-Za-z0-9]/g, "") || card.coin.mint.slice(0, 8);
  const file = `out/${name}-memo.html`;
  writeFileSync(file, memoHtml(card));
  return file;
}
