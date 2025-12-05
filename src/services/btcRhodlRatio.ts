import { fetchWithRetry } from "../lib/fetchWithRetry";
import { Root as BtcRhodlRatioRoot } from "../types/btcRhodlRatio";

export enum RhodlChange {
  FLAT = "flat",
  HIGH = "high",
  LOW = "low",
}

export function fetchBtcRhodlRatio(): Promise<BtcRhodlRatioRoot> {
  return fetchWithRetry<BtcRhodlRatioRoot>(
    "https://api.coinank.com/indicatorapi/chain/index/charts?type=%2Fcharts%2Frhodl-ratio%2F",
    {
      headers: {
        Accept: "application/json",
      },
    }
  );
}

export function getRhodlChange(btcRhodlRatio: BtcRhodlRatioRoot) {
  const line = btcRhodlRatio?.data?.line;
  if (!line || !line.timeList || !line.value1) return RhodlChange.FLAT;

  const { timeList, value1 } = line;
  const now = new Date();
  // 30 days ago
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // 1. Extract last 30 days & create objects
  const rhodlList = timeList
    .map((t, i) => ({
      date: new Date(t).toISOString().slice(0, 10),
      timestamp: t,
      value: value1[i],
    }))
    .filter((item) => item.timestamp >= thirtyDaysAgo.getTime());

  // 2. Sort by date ascending
  rhodlList.sort((a, b) => a.timestamp - b.timestamp);

  if (rhodlList.length < 2) return RhodlChange.FLAT;

  // 3. Calculate statistics
  const latest = rhodlList[rhodlList.length - 1].value;
  const previous = rhodlList[rhodlList.length - 2].value;
  const first = rhodlList[0].value;

  const values = rhodlList.map((item) => item.value);
  const sum = values.reduce((a, b) => a + b, 0);
  const avg = sum / values.length;

  const variance =
    values.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / values.length;
  const std = Math.sqrt(variance);

  const change1d = (latest - previous) / previous;
  const change30d = (latest - first) / first;
  const z = std === 0 ? 0 : (latest - avg) / std;

  // 4. Apply classification rules
  if (change1d >= 0.05 || change30d >= 0.2 || z >= 2) return RhodlChange.HIGH;
  if (change1d <= -0.05 || change30d <= -0.2 || z <= -2) return RhodlChange.LOW;

  return RhodlChange.FLAT;
}
