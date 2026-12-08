// npm run agent -- "due diligence on JUP"
// Full loop: the model calls coin_memo, the memo comes from CoinGecko, then the model adds its words.
import "./env.js";
import { runAgent } from "../src/agent.js";
import { printCard, saveCard } from "./print.js";

const q = process.argv.slice(2).join(" ").trim() || "Due diligence on JUP";
if (!process.env.AI_BASE_URL || !process.env.AI_MODEL) {
  console.log(
    "Set AI_BASE_URL, AI_API_KEY and AI_MODEL in .env (any OpenAI-compatible endpoint with tool calls): see .env.example.",
  );
  process.exit(1);
}

console.log(`> ${q}`);
let last: Parameters<typeof printCard>[0] | null = null;
await runAgent(q, (e) => {
  if (e.kind === "tool") console.log(`  · ${e.text}`);
  else if (e.kind === "card") last = e.card;
  else console.log(`\n${e.text}`);
});
if (last) {
  printCard(last);
  console.log(`\nSaved ${saveCard(last)}`);
}
