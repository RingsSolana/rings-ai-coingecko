# Rings AI × CoinGecko

Due-diligence memos and swap price checks for Rings AI, built on the CoinGecko API.

[Rings](https://rings.run) is a private trading suite on Solana. Rings AI is its trading assistant: it runs in a sealed,
attested enclave that Rings itself can't read, and every trade it proposes is a card the user confirms. Rings AI went
live on [dex.rings.run](https://dex.rings.run) on 2 December 2026.

This repo holds the CoinGecko work added for the Long Tail hackathon. It is new, separate from what went live on
2 December, and has been live in Rings AI since 8 December. The rest of the Rings code is private; what's here runs on
its own with a CoinGecko key.

Try it: connect a Solana wallet on [dex.rings.run](https://dex.rings.run), open Rings AI (bottom right) and ask
"due diligence on BONK".

Demo video: (link coming)

## What's new

### Due-diligence memos

Ask Rings AI for "DD on JUP" or "a memo on BONK". The model calls `coin_memo` and the memo is built in code from
CoinGecko's API, never from the model's memory: overview, market, pools, holders, risk signals and peers in its
category. Each section links to the CoinGecko or GeckoTerminal page its numbers come from. The model then adds its
reading with `present_memo`. It can interpret the numbers, but not add new ones or repeat them.

### Risk signals computed in code

Each signal is rated high, medium or low against fixed thresholds:

- mint and freeze authority, honeypot flag
- share held by the top 10 wallets, developer wallet holding
- liquidity across pools, age of the oldest pool, 24h volume against liquidity
- GeckoTerminal trust score
- drawdown from the all-time high

The card shows how many of the checks were flagged.

### Price check on AI swaps

When Rings AI drafts a swap, the Jupiter quote is valued at CoinGecko's on-chain prices for both tokens and the card
gets a "Price check" row, e.g. "0.42% under CoinGecko". If the quote returns more than 5% less than it costs, beyond
its own price impact, the card asks for a typed confirmation instead of a tap and says why. That catches bad routes
and stale or wrong prices. The check gives up after 2.5 s, so it never holds up a trade.

## Screenshots

Rings AI on [dex.rings.run](https://dex.rings.run), asked "due diligence on BONK". One memo, top to bottom; click a
picture to see it full size.

<table>
  <tr>
    <td valign="top"><img src="docs/live-1.png" width="240" alt="The question, what Rings AI read from CoinGecko, and the memo's risk level"></td>
    <td valign="top"><img src="docs/live-2.png" width="240" alt="Overview and market"></td>
    <td valign="top"><img src="docs/live-3.png" width="240" alt="Market and pools"></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/live-4.png" width="240" alt="Holders"></td>
    <td valign="top"><img src="docs/live-5.png" width="240" alt="Risk signals and GeckoTerminal trust score"></td>
    <td valign="top"><img src="docs/live-6.png" width="240" alt="Risk list, sources and follow-up buttons"></td>
  </tr>
</table>

The same kind of card rendered by this repo, with the model's words (`npm run agent` saves it in `out/`):

<img src="docs/memo-bonk.png" width="300" alt="BONK memo card rendered by this repo">

## Running it

Node 20.12 or later.

```bash
npm install
cp .env.example .env                      # add a CoinGecko key (Demo works, Analyst adds the top holders)
npm run memo -- BONK                      # memo for a ticker, name or mint, also written to out/BONK-memo.html
npm run check -- SOL JUP 1                # Jupiter quote + CoinGecko price check
npm run agent -- "due diligence on JUP"   # full loop: the model calls coin_memo, then present_memo
```

`npm run agent` needs an OpenAI-compatible chat endpoint with tool calling (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`).
Rings uses `gpt-oss-120b` running in Tinfoil's attested enclaves.

## How the CoinGecko API is used

Every call goes through [src/coingecko.ts](src/coingecko.ts). Calls run server side with the key in a header, never in
a URL. Answers are cached for a short time, and a per-minute limit turns requests away before they cost anything.
Calls the current key can't make are answered locally: 402 when a key is needed, 403 when the Analyst plan is.

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` | price, market cap, FDV, 24h volume, reserves, the coin's CoinGecko id |
| `GET /onchain/networks/solana/tokens/{mint}/info` | socials, description, GeckoTerminal trust score and its parts, holder count and distribution, mint/freeze authority, honeypot flag, developer wallet and holding, verification |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | the biggest pools: DEX, liquidity, 24h volume, buys/sells, age |
| `GET /onchain/networks/solana/tokens/{mint}/top_holders` | the five biggest holders (Analyst plan) |
| `GET /coins/{id}` (no tickers) | listing rank, categories, 7d/30d change, all-time high, circulating and total supply |
| `GET /coins/categories/list` + `GET /coins/markets?category=` | the coin's most specific category and its 10 biggest coins, as peers |
| `GET /onchain/simple/networks/solana/token_price/{mint}` | the price check, for both tokens of a quote |
| `GET /search` | finding a coin by name or ticker (this repo only, Rings looks coins up through Jupiter's token list) |

CoinGecko is credited on the card: "Data by CoinGecko" in the overview and the footer, and links to the CoinGecko coin
and category pages and the GeckoTerminal token, pool and holder pages.

In Rings the browser never calls CoinGecko. It asks the Rings server (`/api/ai/data`), which calls CoinGecko, so
CoinGecko never sees who is asking. The server also caps calls per day, overall and per wallet.

## How Solana is used

- Every coin is a Solana token identified by its SPL mint, and every on-chain request uses the `solana` network.
- The memo looks at Solana-specific risk: whether mint and freeze authority are still enabled (more tokens can be
  minted, or holders' tokens frozen), the developer wallet's holding, the top holder wallets, and the coin's pools on
  Solana DEXes such as Meteora, Orca, Raydium and PumpSwap.
- Swaps are Solana swaps. Quotes come from Jupiter. In Rings, the swap card executes them privately from the user's
  Rings balance once confirmed, and the CoinGecko check runs on the quote before the card is shown.

## Files

| File | |
|---|---|
| [src/coingecko.ts](src/coingecko.ts) | CoinGecko client: plan (Analyst > Demo > none), key header, cache, rate limit, the endpoints above |
| [src/memo.ts](src/memo.ts) | builds the memo (`coinMemo`), rates the risk signals (`memoSignals`), lays out the card (`memoCard`) |
| [src/priceCheck.ts](src/priceCheck.ts) | Jupiter quote, CoinGecko check, the card's row, when to ask for a typed confirmation |
| [src/tools.ts](src/tools.ts) | the `coin_memo` and `present_memo` tools and the rules the model follows |
| [src/agent.ts](src/agent.ts) | a small tool-calling loop: the memo is built in code, the model only adds words |
| [src/resolve.ts](src/resolve.ts) | finds a Solana coin by mint, name or ticker through CoinGecko |
| [src/render.ts](src/render.ts) | the memo card as a standalone HTML page |

Not financial advice. The memo reports what CoinGecko's data shows. It never calls a coin safe and never says to buy or
sell.

## License

MIT
