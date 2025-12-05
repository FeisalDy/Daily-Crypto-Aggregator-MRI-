import { fetchWithRetry } from "../lib/fetchWithRetry";
import { Root } from "../types/fearAndGreed";
import { Env } from "../types/env";

export function fetchFearAndGreedIndex(env: Env): Promise<Root> {
  return fetchWithRetry<Root>(
    "https://pro-api.coinmarketcap.com/v3/fear-and-greed/latest",
    {
      headers: {
        "X-CMC_PRO_API_KEY": env.CMC_API_KEY,
        Accept: "application/json",
      },
    }
  );
}

export function getFearAndGreedValue(data: Root): number {
  return Number(data.data.value);
}
