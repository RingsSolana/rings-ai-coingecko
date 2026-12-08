// CoinGecko API client. Server side only: the key goes in a header, never in a URL.

export type Plan = "pro" | "demo" | "public";
export type Answer<T = unknown> = { ok: true; v: T } | { ok: false; status: number };

type Config = { plan: Plan; base: string; header: string | null; key: string | null; perMin: number };

// best key available: Analyst/Pro, then Demo, then none
export function coingecko(): Config {
  const pro = process.env.COINGECKO_PRO_API_KEY?.trim();
  if (pro) {
    return {
      plan: "pro",
      base: "https://pro-api.coingecko.com/api/v3",
      header: "x-cg-pro-api-key",
      key: pro,
      perMin: 450,
    };
  }
  const demo = process.env.COINGECKO_DEMO_API_KEY?.trim();
  if (demo) {
    return {
      plan: "demo",
      base: "https://api.coingecko.com/api/v3",
      header: "x-cg-demo-api-key",
      key: demo,
      perMin: 25,
    };
  }
  return { plan: "public", base: "https://api.coingecko.com/api/v3", header: null, key: null, perMin: 4 };
}

const cache = new Map<string, { until: number; a: Answer }>();
const recent: number[] = [];

export async function cg<T>(path: string, ttlMs: number): Promise<Answer<T>> {
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return hit.a as Answer<T>;

  // sliding one-minute window: over the plan's limit we answer 429 ourselves
  const c = coingecko();
  const now = Date.now();
  while (recent.length && now - recent[0]! > 60_000) recent.shift();
  if (recent.length >= c.perMin) return { ok: false, status: 429 };
  recent.push(now);

  let a: Answer<T>;
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (c.header && c.key) headers[c.header] = c.key;
    const res = await fetch(c.base + path, { headers, signal: AbortSignal.timeout(10_000) });
    a = res.ok ? { ok: true, v: (await res.json()) as T } : { ok: false, status: res.status };
  } catch {
    a = { ok: false, status: 0 };
  }
  if (a.ok || a.status === 404) cache.set(path, { until: Date.now() + ttlMs, a });
  return a;
}

export const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;

const tokenPath = (mint: string) => `/onchain/networks/solana/tokens/${mint}`;
const badRequest = <T>(): Promise<Answer<T>> => Promise.resolve({ ok: false, status: 400 });

// answers locally when the key can't make the call: 402 = needs any key, 403 = needs Analyst
function needs<T>(p: Plan): Promise<Answer<T>> | null {
  const plan = coingecko().plan;
  if (p === "pro" && plan !== "pro") return Promise.resolve({ ok: false, status: 403 });
  if (p === "demo" && plan === "public") return Promise.resolve({ ok: false, status: 402 });
  return null;
}

export const ask = {
  token: <T>(mint: string) =>
    MINT.test(mint) ? cg<T>(`${tokenPath(mint)}?include=top_pools`, 60_000) : badRequest<T>(),

  info: <T>(mint: string) =>
    MINT.test(mint)
      ? (needs<T>("demo") ?? cg<T>(`${tokenPath(mint)}/info`, 600_000))
      : badRequest<T>(),

  pools: <T>(mint: string) =>
    MINT.test(mint)
      ? (needs<T>("demo") ?? cg<T>(`${tokenPath(mint)}/pools?page=1`, 120_000))
      : badRequest<T>(),

  holders: <T>(mint: string) =>
    MINT.test(mint)
      ? (needs<T>("pro") ?? cg<T>(`${tokenPath(mint)}/top_holders`, 300_000))
      : badRequest<T>(),

  price: <T>(mint: string) =>
    MINT.test(mint)
      ? (needs<T>("demo") ?? cg<T>(`/onchain/simple/networks/solana/token_price/${mint}`, 15_000))
      : badRequest<T>(),

  coin: <T>(id: string) =>
    SLUG.test(id)
      ? cg<T>(
          `/coins/${id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`,
          600_000,
        )
      : badRequest<T>(),

  // top 10 by market cap, used as peers
  category: <T>(id: string) =>
    SLUG.test(id)
      ? cg<T>(
          `/coins/markets?vs_currency=usd&category=${id}&order=market_cap_desc&per_page=10&page=1&price_change_percentage=24h,7d`,
          600_000,
        )
      : badRequest<T>(),

  categories: <T>() => cg<T>("/coins/categories/list", 86_400_000),

  search: <T>(q: string) =>
    q.trim() && q.length <= 60
      ? cg<T>(`/search?query=${encodeURIComponent(q.trim())}`, 600_000)
      : badRequest<T>(),
};
