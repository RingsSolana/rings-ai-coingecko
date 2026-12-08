// Loads .env if there is one and prints which CoinGecko plan is in use (never the key).
import { existsSync } from "node:fs";
import { coingecko } from "../src/coingecko.js";

if (existsSync(".env")) process.loadEnvFile(".env");

const plans = {
  pro: "Analyst/Pro key",
  demo: "Demo key",
  public: "no key (most on-chain asks need one: see .env.example)",
};
console.log(`CoinGecko: ${plans[coingecko().plan]}`);
