# Project plan — Cloudflare Workers + Cron Triggers + D1

# 1 — Quick architecture summary

* **Worker** : the serverless code that (a) runs on schedule to fetch 5 GET APIs, compute metrics and write to D1, and (b) exposes an HTTP endpoint (e.g. `/api/latest`) the website uses to read the latest report.
* **Cron Trigger** : instructs Cloudflare to run the Worker automatically every day at 7:00 AM GMT+7. Cloudflare Cron uses UTC, so the equivalent UTC cron expression is `0 0 * * *`.
* **D1** : hosted SQLite-like SQL DB where each daily report is saved.
* **Pages (optional)** : host a static frontend that calls `/api/latest` to display the report.

---

# 2 — Prerequisites (local)

1. Cloudflare account (free tier is sufficient for this use-case).
2. Install Node.js (LTS) and npm.
3. Install Wrangler CLI:
   ```bash
   npm install -g wrangler
   ```
4. (Optional) GitHub account if you want CI/CD via Actions.
5. Basic knowledge of JavaScript / fetch / async/await.

---

# 3 — Project layout (recommended)

```
project-root/
├─ package.json
├─ wrangler.toml
├─ src/
│  ├─ index.js          # worker entry: handles both cron and HTTP routes
│  ├─ cron-job.js       # (optional) cron logic separated for clarity
│  └─ api.js            # (optional) helper for /api/latest
├─ migrations/
│  └─ 001_create_reports_table.sql
├─ static/              # frontend (optional) for Cloudflare Pages
│  └─ index.html
└─ .github/workflows/deploy.yml   # optional CI/CD
```

---

# 4 — D1 schema (SQL)

Put this in `migrations/001_create_reports_table.sql`:

```sql
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,       -- ISO 8601 date-time e.g. "2025-12-05T00:00:00Z"
  run_date TEXT NOT NULL UNIQUE,  -- date string like "2025-12-05" (one row per day)
  status TEXT NOT NULL,           -- "ok" | "incomplete" | "failed"
  report_json TEXT NOT NULL       -- JSON string with your computed fields
);
CREATE INDEX IF NOT EXISTS idx_reports_run_date ON reports(run_date);
```

Notes:

* `report_json` stores your `{ result, regime, btc_funding, nupl, ... }`.
* `status` helps you detect failed/incomplete runs.

---

# 5 — wrangler.toml (example)

Create `wrangler.toml` at project root:

```toml
name = "daily-aggregator"
main = "src/index.js"
compatibility_date = "2025-12-05"

# D1 binding (replace with your actual binding name; create via wrangler d1)
[[d1_databases]]
binding = "MY_D1"
database_name = "daily_reports_db"

[triggers]
crons = ["0 0 * * *"] # runs at 00:00 UTC every day == 07:00 GMT+7
```

Important:

* Cloudflare cron triggers use UTC; `0 0 * * *` runs daily at 00:00 UTC → 07:00 GMT+7.

---

# 6 — Worker code (minimal, robust example)

Create `src/index.js` (explanatory inline comments included):

```javascript
/**
 * src/index.js
 * - Handles scheduled (cron) events and HTTP requests.
 * - Uses D1 via binding MY_D1 configured in wrangler.toml.
 */

const API_URLS = [
  // put your 5 API endpoints here or load from secrets/env
  "https://api.example.com/a",
  "https://api.example.com/b",
  "https://api.example.com/c",
  "https://api.example.com/d",
  "https://api.example.com/e"
];

// helper: get today's date string in YYYY-MM-DD
function todayDateISO() {
  return new Date().toISOString().slice(0,10);
}

// robust fetch with retries + basic backoff
async function fetchWithRetry(url, retries = 2, delayMs = 500) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { timeout: 10000 });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (i === retries) throw err;
      await new Promise(r => setTimeout(r, delayMs * Math.pow(2, i)));
    }
  }
}

// compute metrics from 5 responses (adjust to your logic)
function computeMetrics(responses) {
  // responses is array of parsed JSONs
  // Example (replace with real logic)
  const result = responses.reduce((acc, r) => acc + (Number(r.value) || 0), 0);
  const regime = result > 100 ? "greed" : "fear"; // example rule
  return {
    result: String(result),
    regime,
    btc_funding: 0.003,  // placeholder
    nupl: 0.38           // placeholder
  };
}

// save to D1
async function saveReport(env, obj) {
  const runDate = todayDateISO();
  const createdAt = new Date().toISOString();
  const status = obj ? "ok" : "failed";
  const reportJson = JSON.stringify(obj || { error: "no data" });

  const sql = `INSERT OR REPLACE INTO reports (run_date, created_at, status, report_json)
               VALUES (?, ?, ?, ?);`;
  const binding = env.MY_D1;
  await binding.prepare(sql).bind(runDate, createdAt, status, reportJson).run();
  return { runDate, createdAt };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/latest") {
      // return latest report
      const row = await env.MY_D1.prepare(`SELECT report_json, status, created_at
                                          FROM reports
                                          ORDER BY run_date DESC LIMIT 1`).all();
      if (row.results && row.results.length > 0) {
        const item = row.results[0];
        return new Response(item.report_json, { status: 200, headers: { "Content-Type": "application/json" }});
      } else {
        return new Response(JSON.stringify({ error: "no reports yet" }), { status: 404 });
      }
    }
    return new Response("Not Found", { status: 404 });
  },

  // Cron handler called by Cloudflare Cron
  async scheduled(event, env, ctx) {
    // event.cron? use for logging if needed
    try {
      // fetch all APIs in parallel with retries
      const fetchPromises = API_URLS.map(u => fetchWithRetry(u, 2, 500));
      const responses = await Promise.all(fetchPromises);
      const metrics = computeMetrics(responses);
      await saveReport(env, metrics);
      console.log("Cron run successful:", metrics);
    } catch (err) {
      console.error("Cron run failed:", err);
      // save a failed/incomplete row for traceability
      await saveReport(env, null);
    }
  }
};
```

Notes:

* Replace placeholders and `computeMetrics` with your actual calculation logic.
* The D1 binding `env.MY_D1` must match `wrangler.toml`.
* `prepare(...).bind(...).run()` is D1-style usage.

---

# 7 — D1 creation & migrations

1. Create D1 using Wrangler:
   ```bash
   wrangler d1 create daily_reports_db
   ```
2. Run migrations:
   ```bash
   wrangler d1 execute --binding MY_D1 migrations/001_create_reports_table.sql
   ```

(If `wrangler d1 execute` isn't available in your version, apply migration via Cloudflare dashboard or run SQL via a small script that uses the D1 binding.)

---

# 8 — Secrets & environment variables

* Put any API keys or private endpoints as  **Wrangler secrets** :
  ```bash
  wrangler secret put API_KEY_A
  wrangler secret put API_KEY_B
  ```
* In Worker, read them from `env` (e.g. `env.API_KEY_A`). Do **not** hardcode secrets in code.

---

# 9 — Configure Cron Trigger

We added `triggers.crons` in `wrangler.toml`. Cloudflare stores cron triggers per Worker. Confirm in Cloudflare dashboard or via `wrangler` deploy.

* Cron expression in `wrangler.toml`: `0 0 * * *` → 00:00 UTC daily → 07:00 GMT+7 daily.
* If you prefer a different cron (e.g., timezone offset or daylight saving adjustments), calculate in UTC.

---

# 10 — Local testing & debugging

* Run locally (simulate HTTP routes):

  ```bash
  wrangler dev
  ```

  This lets you test `/api/latest` and your logic for development. Note: `wrangler dev` simulates fetch events but may not simulate scheduled cron events exactly. For cron testing, trigger logic manually by calling the cron handler route in code (create a test HTTP path that calls the same function), or run the compute code locally.
* Use `wrangler tail` after deploying to stream logs:

  ```bash
  wrangler tail --env production
  ```
* Unit tests: write tests for `computeMetrics()` using Jest or similar to validate calculation logic with sample API responses.

---

# 11 — Deploy (manual)

1. Authenticate Wrangler with Cloudflare:
   ```bash
   wrangler login
   ```
2. Deploy:
   ```bash
   npx wrangler deploy --env production
   ```
3. Confirm scheduled trigger appears in Cloudflare dashboard → Workers → your Worker → Triggers.

---

# 12 — Frontend (Cloudflare Pages) — optional

* Create a simple static `index.html` that fetches `/api/latest` and renders the JSON.
* Deploy to Cloudflare Pages (link your Git repo to Pages).
* Use the same domain or subdomain; configure Pages to call the Worker API (no CORS needed if same origin; otherwise configure CORS headers in Worker).

Example fetch from frontend:

```js
fetch('/api/latest')
  .then(r => r.json())
  .then(data => { /* render */ })
  .catch(err => { /* show error */ });
```

---

# 13 — Error handling & resilience (detailed)

* **Retries** : already implemented in `fetchWithRetry`. Use small exponential backoff.
* **Timeouts** : ensure fetch calls have a reasonable timeout (Cloudflare fetch has a default; use AbortController if needed).
* **Partial failure strategy** :
* If 1 of 5 APIs fails, decide: (a) abort entire run and mark `incomplete`, (b) use last known value from D1, or (c) compute with what you have. Code should reflect chosen policy.
* **Idempotency** : `INSERT OR REPLACE` by `run_date` keeps only one row per day — avoids duplicates if the cron triggers run twice.
* **Alerting** : on failures, call a simple webhook (Slack, Discord) or send an email via third-party service from the worker.
* **Logging** : use `console.log/error` in Worker; view with `wrangler tail`.

---

# 14 — Backups & retention

* **Retention policy** : keep N days (e.g., 365). Add a small scheduled worker run (weekly) to delete old rows:

```sql
  DELETE FROM reports WHERE run_date < date('now','-365 days');
```

* **Backups** : periodically (weekly/monthly) export D1 data to:
* Cloudflare R2 as JSON/CSV (create a backup worker that `SELECT * FROM reports` then write to R2), or
* Push to a GitHub repo via API (small datasets).
* Keep at least one off-cloud copy for disaster recovery.

---

# 15 — Monitoring & observability

* Use `wrangler tail` for live logs.
* Track daily success/fail counts in a simple monitoring table in D1 or push metrics to an external service (Prometheus via pushgateway / external metrics service).
* Cloudflare Analytics can show Worker invocation metrics (requests, errors).
* Consider small Slack/Discord webhook notifications on failure/success for the daily run.

---

# 16 — Security & access

* Store API keys as Wrangler secrets (`wrangler secret put`) — accessible as `env.SECRET_NAME`.
* If your `/api/latest` should be public, allow it; otherwise add an API key check or simple authentication.
* Set CORS headers explicitly in responses if Pages and Worker are on different origins.
* Do not expose DB credentials — D1 access happens via binding only in the worker environment (not visible to the browser).

---

# 17 — Cost considerations (cheap / free)

* For one cron run per day + light reads, Cloudflare Free tier will almost certainly cover you:
  * Workers free quota is generous.
  * D1 free tier is likely sufficient for tiny DB usage.
  * Pages has a free tier for public sites.
* Avoid frequent polling or heavy reads to stay in free tier.
* If you grow, you’ll move to modest pay-as-you-go billing.

---

# 18 — CI/CD (optional GitHub Actions)

Example `.github/workflows/deploy.yml` (auto deploy on push to `main`):

```yaml
name: Deploy to Cloudflare
on:
  push:
    branches: [ main ]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: cloudflare/wrangler-action@2
        with:
          apiToken: ${{ secrets.CF_API_TOKEN }}
          workingDirectory: .
          args: "deploy --env production"
```

* Create a Cloudflare API token with proper permissions and store it as `CF_API_TOKEN` in repo secrets.

---

# 19 — Testing checklist before making it production

* [ ] Unit tests for `computeMetrics()` with sample data (various edge cases).
* [ ] Local sanity check: `wrangler dev` for HTTP endpoints.
* [ ] Manual run of cron logic (call the cron handler or run a local script that uses the same functions) to ensure inserts succeed.
* [ ] Deploy to a staging worker and inspect D1 rows.
* [ ] Verify times: ensure cron fires at 07:00 GMT+7 (check UTC conversion).
* [ ] Validate backup export works and retention script deletes as expected.
* [ ] Simulate API failure to confirm retry and `status` field behavior.

---

# 20 — Next steps (practical checklist to implement now)

1. Create Cloudflare account and install Wrangler.
2. `wrangler login` and `wrangler d1 create daily_reports_db`.
3. Add `wrangler.toml` and migration SQL.
4. Implement `src/index.js` (paste example and adapt).
5. Add real API URLs and secrets with `wrangler secret put`.
6. `wrangler d1 execute` to create table (or use Cloudflare dashboard).
7. `npx wrangler deploy` and verify `/api/latest` returns expected JSON.
8. Confirm Cron appears in dashboard; wait for scheduled run or trigger manually for a first run.
9. Create simple `static/index.html` and deploy to Pages or serve via Worker.
10. Add a small Slack webhook for failure alerts.

---

# 21 — Short troubleshooting tips

* **Cron didn’t run** : check triggers in Cloudflare dashboard and confirm `wrangler.toml` has `triggers.crons` and that you deployed after adding it. Cron runs in UTC -> `0 0 * * *` = 07:00 GMT+7.
* **D1 errors** : check your binding name, run migrations, view worker logs.
* **Secrets not available** : set via `wrangler secret put` and re-deploy.
* **Local fetch failing** : ensure the external APIs are publicly accessible from Cloudflare (some APIs block cloud IPs).

---

# 22 — Example "daily run" sequence (what will happen at 07:00 GMT+7)

1. Cloudflare Cron triggers Worker at 00:00 UTC (07:00 GMT+7).
2. Worker starts, logs run start.
3. Worker issues 5 parallel GET requests (with retry/backoff).
4. Worker computes metrics.
5. Worker writes `INSERT OR REPLACE` into D1 with `run_date = YYYY-MM-DD`.
6. Worker logs success; optionally notifies Slack.
7. Frontend visitors can call `/api/latest` to see JSON result.

---

# 23 — Final notes / recommendations

* For your described scale (one run/day and small JSON), this setup is  **ideal** : simple, cheap (practically free), low maintenance.
* Design `computeMetrics()` carefully and add unit tests — that’s the most important logic to get right.
* Use a `status` column so you can detect partial failures and decide how to react later.
* Add backups to R2 weekly (small script) to sleep peacefully.
