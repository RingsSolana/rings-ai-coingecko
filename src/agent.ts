// Minimal tool-calling loop for any OpenAI-compatible chat endpoint. The model asks for a memo with
// coin_memo, the memo is built from CoinGecko in code, and the model only adds commentary with present_memo.
import { coinMemo, memoCard, type MemoData, type MemoWords } from "./memo.js";
import { resolveCoin } from "./resolve.js";
import { RULES, TOOLS } from "./tools.js";

type Call = { id: string; type: "function"; function: { name: string; arguments: string } };
type Msg = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Call[];
  tool_call_id?: string;
};

export type AgentEvent =
  | { kind: "tool"; text: string }
  | { kind: "card"; card: ReturnType<typeof memoCard> }
  | { kind: "text"; text: string };

const MAX_STEPS = 6;

const clip = (v: unknown, n: number) =>
  typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ").slice(0, n) : undefined;

async function chat(messages: Msg[]): Promise<Msg> {
  const base = (process.env.AI_BASE_URL ?? "").replace(/\/+$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.AI_API_KEY ?? ""}` },
    body: JSON.stringify({ model: process.env.AI_MODEL, messages, tools: TOOLS, tool_choice: "auto" }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`The model's endpoint answered ${res.status}: ${(await res.text()).slice(0, 300)}`);

  const j = (await res.json()) as { choices?: { message?: Msg }[] };
  const m = j.choices?.[0]?.message;
  if (!m) throw new Error("The model sent no message.");
  return { role: "assistant", content: m.content ?? null, ...(m.tool_calls?.length ? { tool_calls: m.tool_calls } : {}) };
}

export async function runAgent(question: string, on: (e: AgentEvent) => void): Promise<void> {
  const messages: Msg[] = [
    { role: "system", content: RULES },
    { role: "user", content: question },
  ];
  const memos = new Map<string, { data: MemoData; at: Date }>();

  // returns what goes back to the model, and whether the memo is finished
  async function runTool(c: Call): Promise<{ out: unknown; done: boolean }> {
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(c.function.arguments || "{}") as Record<string, unknown>;
    } catch {
      // malformed arguments: carry on with none, the tool will answer with an error
    }

    if (c.function.name === "coin_memo") {
      const coin = await resolveCoin(String(args.coin ?? ""));
      if ("error" in coin) return { out: { error: coin.error }, done: false };
      on({ kind: "tool", text: `Reading CoinGecko on ${coin.symbol}` });
      try {
        const memo = await coinMemo(coin, (t) => on({ kind: "tool", text: t }));
        const at = new Date();
        memos.set(coin.mint, { data: memo.data, at });
        on({ kind: "card", card: memoCard(memo.data, {}, at) });
        const out = {
          shown_to_user_as_card:
            "The memo card shows every figure with its source: call present_memo with your words, don't repeat them.",
          ...memo.dossier,
        };
        return { out, done: false };
      } catch (e) {
        return { out: { error: (e as Error).message }, done: false };
      }
    }

    if (c.function.name === "present_memo") {
      const memo = memos.get(String(args.coin_mint ?? "")) ?? [...memos.values()].at(-1);
      if (!memo) return { out: { error: "Call coin_memo first." }, done: false };
      const words: MemoWords = {
        what: clip(args.overview, 600),
        market: clip(args.market, 400),
        holders: clip(args.holders, 400),
        risks: clip(args.risks, 500),
        peers: clip(args.peers, 300),
        take: clip(args.take, 180),
      };
      on({ kind: "card", card: memoCard(memo.data, words, memo.at) });
      return { out: { shown_to_user_as_card: true, note: "The memo is complete on the card." }, done: true };
    }

    return { out: { error: `No tool called ${c.function.name}.` }, done: false };
  }

  for (let step = 0; step < MAX_STEPS; step++) {
    const m = await chat(messages);
    messages.push(m);
    if (!m.tool_calls?.length) {
      if (m.content?.trim()) on({ kind: "text", text: m.content.trim() });
      return;
    }
    let done = false;
    for (const c of m.tool_calls) {
      const r = await runTool(c);
      messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(r.out) });
      if (r.done) done = true;
    }
    if (done) return;
  }
}
