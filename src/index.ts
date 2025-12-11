/**
 * src/index.ts
 * Handles scheduled events and HTTP requests.
 */
import { Env } from "./types/env";
import {
  fetchFearAndGreedIndex,
  getFearAndGreedValue,
} from "./services/fearAndGreed";
import {
  fetchBtcFundingRate,
  getBtcFundingRateValue,
} from "./services/btcFundingRate";
import { fetchBtcNupl, getLatestNUPL } from "./services/btcNupl";
import {
  fetchBtcRhodlRatio,
  getRhodlChange,
  RhodlChange,
} from "./services/btcRhodlRatio";
import {
  fetch7dBtcNetflow,
  getBtcNetflowChange,
  Netflow7dChange,
} from "./services/7dBtcNetflow";
// helper
function todayDateISO() {
  return new Date().toISOString().slice(0, 10);
}

// unified naming strategy
enum Regime {
  EXTREME_CAPITULATION = "extreme_capitulation",
  FEAR = "fear",
  NEUTRAL = "neutral",
  GREED = "greed",
  EXTREME_EUPHORIA = "extreme_euphoria",
}

interface Metrics {
  btcFunding: number;
  nupl: number;
  rhodlChange: RhodlChange;
  fearAndGreed: number;
  netflow7d: Netflow7dChange;

  currentRegime: Regime;
}

interface ReportRow {
  status: "ok" | "failed" | "incomplete";
  run_date: string;
  created_at: string;
  report_json: string;
}

// --------------------------------------------------

function computeMetrics(
  fearAndGreed: number,
  btcFundingRate: number,
  btcNupl: number,
  rhodlChange: RhodlChange,
  netflow7d: Netflow7dChange
): Metrics {
  let points = 50;
  let regime: Regime;

  // Funding Rate
  if (btcFundingRate >= 0.1) points += 25; // already in percent
  else if (btcFundingRate <= -0.08) points -= 25;

  // NUPL
  if (btcNupl >= 0.7) points += 25;
  else if (btcNupl <= 0) points -= 25;

  // RHODL
  if (rhodlChange === "high") points += 20;
  else if (rhodlChange === "low") points -= 20;

  // Sentiment
  if (fearAndGreed >= 80) points += 20;
  else if (fearAndGreed <= 25) points -= 20;

  // Netflow
  if (netflow7d === "strong_positive") points += 10;
  else if (netflow7d === "strong_negative") points -= 10;

  switch (true) {
    case points >= 75:
      regime = Regime.EXTREME_EUPHORIA;
      break;
    case points >= 55:
      regime = Regime.GREED;
      break;
    case points >= 30:
      regime = Regime.NEUTRAL;
      break;
    case points >= 10:
      regime = Regime.FEAR;
      break;
    default:
      regime = Regime.EXTREME_CAPITULATION;
  }
  return {
    btcFunding: btcFundingRate,
    nupl: btcNupl,
    rhodlChange: rhodlChange,
    fearAndGreed: fearAndGreed,
    netflow7d: netflow7d,
    currentRegime: regime,
  };
}

async function saveReport(env: Env, obj: Metrics | null) {
  const runDate = todayDateISO();
  const createdAt = new Date().toISOString();
  const status = obj ? "ok" : "failed";
  const reportJson = JSON.stringify(obj || { error: "no data" });

  const sql = `
    INSERT OR REPLACE INTO reports (run_date, created_at, status, report_json)
    VALUES (?, ?, ?, ?);
  `;

  await env.MY_D1.prepare(sql)
    .bind(runDate, createdAt, status, reportJson)
    .run();

  return { runDate, createdAt };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    if (url.pathname === "/api/latest") {
      const row = await env.MY_D1.prepare(
        `SELECT report_json, status, run_date, created_at
           FROM reports
           ORDER BY run_date DESC
           LIMIT 1`
      ).all<ReportRow>();

      if (row.results?.length) {
        return new Response(row.results[0].report_json, {
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ error: "no reports yet" }), {
        status: 404,
      });
    }

    if (url.pathname === "/admin/recalculate" && request.method === "POST") {
      try {
        // Get all OK reports
        const rows = await env.MY_D1.prepare(
          `SELECT run_date, created_at, report_json FROM reports WHERE status = 'ok'`
        ).all<ReportRow>();

        let updated = 0;

        if (rows.results?.length) {
          for (const row of rows.results) {
            try {
              const oldData = JSON.parse(row.report_json);

              // Re-run computeMetrics with the original values
              const recalculated = computeMetrics(
                oldData.fearAndGreed,
                oldData.btcFunding,
                oldData.nupl,
                oldData.rhodlChange,
                oldData.netflow7d
              );

              // Update the row
              await env.MY_D1.prepare(
                `UPDATE reports SET report_json = ? WHERE run_date = ?`
              )
                .bind(JSON.stringify(recalculated), row.run_date)
                .run();

              updated++;
            } catch (parseError) {
              console.error(
                `Failed to recalculate for ${row.run_date}:`,
                parseError
              );
            }
          }
        }

        return new Response(JSON.stringify({ updated }), {
          headers: { "Content-Type": "application/json" },
        });
      } catch (err) {
        console.error("Recalculation failed:", err);
        return new Response(JSON.stringify({ error: "recalculation failed" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    return new Response("Not Found", { status: 404 });
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    try {
      console.log("Cron run started");
      console.log(env);
      const [
        fearAndGreedRes,
        btcFundingRateRes,
        btcNuplRes,
        btcRhodlRatioRes,
        netflow7dRes,
      ] = await Promise.all([
        fetchFearAndGreedIndex(env),
        fetchBtcFundingRate(env),
        fetchBtcNupl(),
        fetchBtcRhodlRatio(),
        fetch7dBtcNetflow(),
      ]);

      const fearAndGreed = getFearAndGreedValue(fearAndGreedRes);
      const btcFundingRate = getBtcFundingRateValue(btcFundingRateRes);
      const btcNupl = getLatestNUPL(btcNuplRes) ?? 0; // Handle null
      const rhodlChange = getRhodlChange(btcRhodlRatioRes);
      const netflow7d = getBtcNetflowChange(netflow7dRes);

      const metrics = computeMetrics(
        fearAndGreed,
        btcFundingRate,
        btcNupl,
        rhodlChange,
        netflow7d
      );

      await saveReport(env, metrics);
      console.log("Cron run successful:", metrics);
    } catch (err) {
      console.error("Cron run failed:", err);
      await saveReport(env, null);
    }
  },
};
