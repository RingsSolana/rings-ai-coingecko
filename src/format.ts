export type Coin = {
  mint: string;
  symbol: string;
  name: string;
  decimals?: number;
  logo?: string | null;
  verified?: boolean;
};

export function usd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `$${(v / 1e3).toFixed(1)}k`;
  if (a >= 1) {
    return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (a === 0) return "$0";
  return a >= 0.1 ? `$${v.toFixed(2)}` : `$${Number(v.toPrecision(2))}`;
}

export function price(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v >= 1 ? usd(v) : `$${v.toPrecision(4)}`;
}

// for names and tickers set by a token's creator: one line, no control or invisible chars
export function plainLabel(s: string, max: number): string {
  const chars = Array.from(
    String(s ?? "")
      .replace(/\s+/g, " ")
      .replace(/[\p{Cc}\p{Cf}]/gu, "")
      .replace(/ {2,}/g, " ")
      .trim(),
  );
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : chars.join("");
}
