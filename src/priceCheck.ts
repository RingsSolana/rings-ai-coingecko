// Values a Jupiter quote at CoinGecko's on-chain prices. If the quote returns more than PRICE_GAP%
// less than it costs, beyond its own price impact, the swap card asks for a typed confirmation.
import { ask } from "./coingecko.js";
import { price, type Coin } from "./format.js";

// gap: how much more (+) or less (-) the bought side is worth than the sold side, in %
export type PriceCheck = { gap: number; sellUsd: number; buyUsd: number } | { missing: string };
export const PRICE_GAP = 5;

type QuoteCoin = Coin & { decimals: number };

export type Quote = {
  sell: QuoteCoin;
  buy: QuoteCoin;
  amount: bigint;
  outAmount: bigint;
  minOut: bigint;
  impact: number;
};

// api.jup.ag with JUPITER_API_KEY, otherwise the keyless lite-api
export async function jupiterQuote(
  sell: QuoteCoin,
  buy: QuoteCoin,
  amount: bigint,
  slippageBps = 50,
): Promise<Quote | null> {
  const key = process.env.JUPITER_API_KEY?.trim();
  const base = key ? "https://api.jup.ag" : "https://lite-api.jup.ag";
  const params = `inputMint=${sell.mint}&outputMint=${buy.mint}&amount=${amount}&slippageBps=${slippageBps}`;
  try {
    const res = await fetch(`${base}/swap/v1/quote?${params}`, {
      headers: key ? { "x-api-key": key } : {},
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { outAmount?: string; otherAmountThreshold?: string; priceImpactPct?: string };
    if (!j.outAmount || !j.otherAmountThreshold) return null;
    return {
      sell,
      buy,
      amount,
      outAmount: BigInt(j.outAmount),
      minOut: BigInt(j.otherAmountThreshold),
      impact: Number(j.priceImpactPct ?? 0) * 100,
    };
  } catch {
    return null;
  }
}

// null = CoinGecko has no price, undefined = couldn't reach it
async function cgPrice(mint: string): Promise<number | null | undefined> {
  const r = await ask.price<{ data?: { attributes?: { token_prices?: Record<string, string | null> } } }>(mint);
  if (!r.ok) return undefined;
  const v = Number(r.v.data?.attributes?.token_prices?.[mint]);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export async function priceCheck(q: Quote): Promise<PriceCheck | null> {
  // never hold up the card for more than 2.5s
  const timeout = new Promise<null>((res) => setTimeout(() => res(null), 2500));
  const got = await Promise.race([Promise.all([cgPrice(q.sell.mint), cgPrice(q.buy.mint)]), timeout]);
  if (!got || got[0] === undefined || got[1] === undefined) return null;

  const [sellUsd, buyUsd] = got;
  if (sellUsd === null) return { missing: q.sell.symbol };
  if (buyUsd === null) return { missing: q.buy.symbol };

  const paid = (Number(q.amount) / 10 ** q.sell.decimals) * sellUsd;
  if (!(paid > 0)) return null;
  const received = (Number(q.outAmount) / 10 ** q.buy.decimals) * buyUsd;
  return { gap: ((received - paid) / paid) * 100, sellUsd, buyUsd };
}

// the "Price check" row on the card
export function checkText(c: PriceCheck | null): string | null {
  if (!c) return null;
  if ("missing" in c) return `No CoinGecko price for ${c.missing}`;
  const g = Math.abs(c.gap);
  if (g < 0.05) return "Same as CoinGecko";
  return `${g < 10 ? g.toFixed(2) : g.toFixed(1)}% ${c.gap < 0 ? "under" : "over"} CoinGecko`;
}

// reason to require a typed confirmation, or null when one tap is fine
export function checkStepup(q: Quote, c: PriceCheck | null): string | null {
  if (!c || "missing" in c) return null;
  if (-c.gap - Math.max(0, q.impact) <= PRICE_GAP) return null;
  const prices = `${q.sell.symbol} ${price(c.sellUsd)}, ${q.buy.symbol} ${price(c.buyUsd)}`;
  return `At CoinGecko's prices (${prices}) this gets ${Math.abs(c.gap).toFixed(1)}% less than it pays, more than its price impact explains.`;
}
