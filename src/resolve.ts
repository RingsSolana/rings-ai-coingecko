// Finds a Solana coin by mint, name or ticker using CoinGecko only.
// (The Rings app resolves coins through Jupiter's token list instead.)
import { ask, MINT } from "./coingecko.js";
import type { Coin } from "./format.js";

export const WSOL = "So11111111111111111111111111111111111111112";
const SOL: Coin & { decimals: number } = { mint: WSOL, symbol: "SOL", name: "Solana", decimals: 9 };

type TokenAttr = { symbol?: string; name?: string; decimals?: number; image_url?: string | null };
type SearchResult = {
  coins?: { id?: string; symbol?: string; name?: string; market_cap_rank?: number | null }[];
};
type Listed = {
  symbol?: string;
  name?: string;
  image?: { small?: string };
  platforms?: Record<string, string>;
  detail_platforms?: Record<string, { decimal_place?: number | null; contract_address?: string }>;
};

export async function resolveCoin(q: string): Promise<(Coin & { decimals: number }) | { error: string }> {
  const t = q.trim().replace(/^\$/, "");
  if (/^(sol|wsol|solana)$/i.test(t) || t === WSOL) return SOL;

  if (MINT.test(t)) {
    const r = await ask.token<{ data?: { attributes?: TokenAttr } }>(t);
    const a = r.ok ? r.v.data?.attributes : null;
    if (!a) {
      if (r.ok || r.status === 404) return { error: "CoinGecko doesn't know this mint." };
      return { error: `CoinGecko didn't answer (${r.status}).` };
    }
    return {
      mint: t,
      symbol: a.symbol ?? `${t.slice(0, 4)}…`,
      name: a.name ?? "",
      decimals: a.decimals ?? 6,
      logo: a.image_url ?? null,
    };
  }

  const s = await ask.search<SearchResult>(t);
  if (!s.ok) return { error: `CoinGecko's search didn't answer (${s.status}).` };

  // exact ticker matches first, then by market cap rank; the first with a Solana mint wins
  const want = t.toLowerCase();
  const exact = (c: { symbol?: string }) => Number(c.symbol?.toLowerCase() === want);
  const rank = (c: { market_cap_rank?: number | null }) => c.market_cap_rank ?? 1e9;
  const candidates = (s.v.coins ?? [])
    .filter((c) => c.id)
    .sort((a, b) => exact(b) - exact(a) || rank(a) - rank(b))
    .slice(0, 4);

  for (const c of candidates) {
    const r = await ask.coin<Listed>(c.id!);
    const mint = r.ok ? r.v.platforms?.solana : undefined;
    if (r.ok && mint && MINT.test(mint)) {
      return {
        mint,
        symbol: (r.v.symbol ?? c.symbol ?? "").toUpperCase(),
        name: r.v.name ?? c.name ?? "",
        decimals: r.v.detail_platforms?.solana?.decimal_place ?? 6,
        logo: r.v.image?.small ?? null,
      };
    }
  }
  return { error: `CoinGecko lists no Solana coin called "${t}". Pass its mint address instead.` };
}
