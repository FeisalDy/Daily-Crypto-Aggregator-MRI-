# Daily Crypto Aggregator (MRI)

This project is a Cloudflare Worker that aggregates various Bitcoin and crypto market metrics on a daily basis. It fetches data from multiple external APIs, processes the indicators, determines the current market regime, and stores the result in a Cloudflare D1 database.

## Features

- **Automated Data Collection**: Runs on a scheduled cron job to fetch data automatically.
- **Multi-Source Aggregation**: Integrates data from:
  - **CoinMarketCap**: Fear and Greed Index.
  - **Coinalyze**: BTC Funding Rates.
  - **Coinank**: BTC NUPL (Net Unrealized Profit/Loss) and RHODL Ratio.
  - **CryptoQuant**: 7-day BTC Exchange Netflow.
- **Metric Analysis**:
  - Calculates changes and trends (e.g., RHODL ratio movement, Netflow direction).
  - Normalizes data for consistent reporting.
- **API Access**: Provides an HTTP endpoint to retrieve the latest generated report.
- **Serverless & Edge**: Built on Cloudflare Workers for low latency and high availability.
- **Database**: Uses Cloudflare D1 (SQLite) for persistent storage of daily reports.

## Architecture

The project is structured as a Cloudflare Worker with the following components:

- **`src/index.ts`**: The main entry point. Handles the cron schedule (`scheduled`) and HTTP requests (`fetch`).
- **`src/services/`**: Contains logic for fetching and processing specific metrics (e.g., `btcNupl.ts`, `fearAndGreed.ts`).
- **`src/lib/`**: Shared utilities like `fetchWithRetry`.
- **`migrations/`**: SQL scripts for setting up the D1 database schema.

## Prerequisites

- [Node.js](https://nodejs.org/) (v16 or later)
- [Cloudflare Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)
- A Cloudflare account

## Setup

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd mri
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Create a `.dev.vars` file for local development (do not commit this file) and set the following secrets in your Cloudflare Worker settings:

   - `CMC_API_KEY`: API Key for CoinMarketCap.
   - `COINALYZE_API_KEY`: API Key for Coinalyze.

   To set secrets for production:
   ```bash
   npx wrangler secret put CMC_API_KEY
   npx wrangler secret put COINALYZE_API_KEY
   ```

4. **Database Setup:**
   Create the D1 database and apply migrations.

   *Local Development:*
   ```bash
   npx wrangler d1 migrations apply daily_reports_db --local
   ```

   *Production:*
   ```bash
   npx wrangler d1 migrations apply daily_reports_db --remote
   ```

## Development

**Run locally:**
Start the worker in local development mode:
```bash
npm start
# or
npx wrangler dev
```

**Trigger Cron locally:**
You can test the scheduled event locally by hitting the specific endpoint exposed by Wrangler or using the `L` key in the Wrangler dev console menu to trigger a scheduled event.

## Deployment

Deploy the worker to Cloudflare:
```bash
npm run deploy
# or
npx wrangler deploy
```

## API Reference

### Get Latest Report

- **URL**: `/api/latest`
- **Method**: `GET`
- **Response**: JSON object containing the most recent aggregated metrics.

**Example Response:**
```json
{
  "btcFunding": 0.01,
  "nupl": 0.45,
  "rhodlChange": "flat",
  "fearAndGreed": 65,
  "netflow7d": "strong_negative",
  "currentRegime": "extreme_capitulation"
}
```

## Database Schema

The project uses a single table `reports` in D1:

```sql
CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  run_date TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  report_json TEXT NOT NULL
);
```
