// npm run memo -- <ticker | name | mint>
// Builds the memo card from CoinGecko, without the model's commentary.
import "./env.js";
import { coinMemo, memoCard } from "../src/memo.js";
import { resolveCoin } from "../src/resolve.js";
import { printCard, saveCard } from "./print.js";

const q = process.argv.slice(2).join(" ").trim();
if (!q) {
  console.log("Usage: npm run memo -- JUP   (a ticker, a name or a Solana mint)");
  process.exit(1);
}

const coin = await resolveCoin(q);
if ("error" in coin) {
  console.log(coin.error);
  process.exit(1);
}

const t0 = Date.now();
const memo = await coinMemo(coin, (s) => console.log(`  · ${s}`));
const missing = memo.data.missing.length ? `; couldn't read: ${memo.data.missing.join(", ")}` : "";
console.log(`Built from CoinGecko in ${Date.now() - t0} ms${missing}`);

const card = memoCard(memo.data, {}, new Date());
printCard(card);
console.log(`\nSaved ${saveCard(card)}`);
