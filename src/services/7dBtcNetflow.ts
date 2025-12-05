import { fetchWithRetry } from "../lib/fetchWithRetry";
import { Root } from "../types/7dBtcNetflow";

export enum Netflow7dChange {
  STRONG_POSITIVE = "strong_positive",
  STRONG_NEGATIVE = "strong_negative",
  ELSE = "else",
}

export function fetch7dBtcNetflow(): Promise<Root> {
  const now = Date.now();

  const url = `https://api.cryptoquant.com/live/v4/charts/61a5fbaf45de34521f1dcad1?window=DAY&from=1133715600000&to=${now}&limit=8`;

  return fetchWithRetry<Root>(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
      Accept: "application/json",
    },
  });
}

export function getBtcNetflowChange(netflow7d: Root): Netflow7dChange {
  // Sort by timestamp ascending
  const sorted = [...netflow7d.result.data].sort((a, b) => a[0] - b[0]);

  // Take all except the last (possibly incomplete)
  const values = sorted.slice(0, -1).map((item) => item[1]);

  // Sum the last 7 complete days
  const netflow7dSum = values.reduce((sum, v) => sum + v, 0);

  return netflow7dSum >= 10000
    ? Netflow7dChange.STRONG_POSITIVE
    : netflow7dSum <= -10000
    ? Netflow7dChange.STRONG_NEGATIVE
    : Netflow7dChange.ELSE;
}
