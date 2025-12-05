import { fetchWithRetry } from "../lib/fetchWithRetry";
import { Env } from "../types/env";
import { Root } from "../types/btcFundingRate";

export function fetchBtcFundingRate(env: Env): Promise<Root> {
  return fetchWithRetry<Root>(
    "https://api.coinalyze.net/v1/funding-rate?symbols=BTCUSDT_PERP.A",
    {
      headers: {
        api_key: env.COINALYZE_API_KEY,
        Accept: "application/json",
      },
    }
  );
}

export function getBtcFundingRateValue(data: Root): number {
  return Number(data[0].value);
}
