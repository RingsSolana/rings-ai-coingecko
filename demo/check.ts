// npm run check -- SOL JUP 1
// Gets a Jupiter quote and runs the same CoinGecko price check as the swap cards in Rings.
import "./env.js";
import { checkStepup, checkText, jupiterQuote, priceCheck } from "../src/priceCheck.js";
import { resolveCoin } from "../src/resolve.js";

const [a, b, amt] = process.argv.slice(2);
if (!a || !b || !amt || !(Number(amt) > 0)) {
  console.log("Usage: npm run check -- SOL JUP 1   (sell, buy, amount of the coin sold)");
  process.exit(1);
}

const [sell, buy] = await Promise.all([resolveCoin(a), resolveCoin(b)]);
if ("error" in sell || "error" in buy) {
  console.log("error" in sell ? sell.error : (buy as { error: string }).error);
  process.exit(1);
}

// floating point only up to 9 decimals, the rest is done in BigInt
const units =
  BigInt(Math.round(Number(amt) * 10 ** Math.min(sell.decimals, 9))) * 10n ** BigInt(Math.max(0, sell.decimals - 9));
const q = await jupiterQuote(sell, buy, units);
if (!q) {
  console.log(`Jupiter found no route from ${sell.symbol} to ${buy.symbol} for that amount.`);
  process.exit(1);
}

const c = await priceCheck(q);
const fmt = (v: bigint) => (Number(v) / 10 ** buy.decimals).toLocaleString("en-US", { maximumFractionDigits: 6 });

console.log(`\nSwap ${amt} ${sell.symbol} → ≈ ${fmt(q.outAmount)} ${buy.symbol}`);
console.log(`   Minimum received: ${fmt(q.minOut)} ${buy.symbol}`);
console.log(`   Price impact: ${q.impact < 0.01 ? "<0.01" : q.impact.toFixed(2)}%`);
console.log(`   Price check: ${checkText(c) ?? "CoinGecko not reached"}`);
const why = checkStepup(q, c);
console.log(why ? `\nNeeds a typed confirmation: ${why}` : "\nWithin the check: the card confirms with one tap.");
console.log("Prices by CoinGecko: https://www.coingecko.com/en/api");

// same quote paying out 10% less, to show the check kicking in
const worse = { ...q, outAmount: (q.outAmount * 90n) / 100n };
const cw = await priceCheck(worse);
const verdict = checkStepup(worse, cw) ? "typed confirmation" : "one tap";
console.log(`\nSame quote paying 10% less: ${checkText(cw) ?? "—"} → ${verdict}`);
