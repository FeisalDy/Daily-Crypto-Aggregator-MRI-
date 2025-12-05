import { fetchWithRetry } from "../lib/fetchWithRetry";
import { Root } from "../types/btcNupl";

export async function fetchBtcNupl(): Promise<Root> {
  return fetchWithRetry<Root>(
    "https://api.coinank.com/indicatorapi/chain/index/charts?type=%2Fcharts%2Frelative-unrealized-prof%2F",
    {
      headers: {
        Accept: "application/json",
      },
    }
  );
}

export function getLatestNUPL(nuplIndex: Root): number | null {
  const list = nuplIndex?.data?.weekList;
  if (!Array.isArray(list) || list.length === 0) return null;

  // Sort by date ascending
  const sorted = [...list].sort(
    (a, b) =>
      new Date(a.createTime).valueOf() - new Date(b.createTime).valueOf()
  );

  // Last item = newest
  const latest = sorted[sorted.length - 1];

  return latest?.value1 ?? null;
}
