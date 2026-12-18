<div align="center">

# Northstar Growth

### A streaming & EdTech growth analytics command center

One executive workspace for acquisition, activation, retention, revenue, and experimentation—backed by a reproducible DuckDB + Python analytics pipeline.

<p>
  <a href="https://northstar-growth-analytics.vercel.app">🚀 Open the live dashboard</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/anushkaaa26/growth-analytics/releases/download/v1.0.0/growth-command-center-demo.webm">▶ Watch the 24-second walkthrough</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/anushkaaa26/growth-analytics">Source on GitHub</a>
</p>

<p>
  <code>Next.js 16</code>
  <code>TypeScript</code>
  <code>Tailwind CSS</code>
  <code>DuckDB SQL</code>
  <code>Python</code>
  <code>SciPy</code>
  <code>statsmodels</code>
  <code>Recharts</code>
</p>

</div>

<p align="center">
  <img src="docs/assets/growth-command-center-preview.gif" alt="Animated tour of the Northstar Growth dashboard" width="640">
</p>

<details>
  <summary><strong>View the full desktop dashboard</strong></summary>
  <br>
  <img src="docs/assets/dashboard-overview.png" alt="Northstar Growth command center overview showing acquisition filters, KPI cards, recent activity, funnel, and growth insights">
</details>

## The product

Northstar is a portfolio-grade analytics product for a fictional subscription learning platform. It turns a realistic, deterministic event stream into actionable growth reporting without relying on customer data or an external warehouse.

**Demo data:** 12,000 synthetic learners · 63,662 cleaned events · six monthly cohorts · four acquisition channels · three device types.

### Five decision-ready workspaces

| Workspace | What it answers |
| --- | --- |
| **Command Centre** | Where are signups converting—or dropping out? Filter the funnel and KPIs by acquisition channel and device. |
| **Cohort Retention** | How does monthly active retention change from M0 through M5? Compare cohort curves and the retention matrix. |
| **Experiment Lab** | Did guided onboarding improve trial starts without harming downstream conversion or churn? Inspect the test and model rollout revenue. |
| **SQL & Pipeline** | How were events cleaned and metrics calculated? Browse the exact DuckDB queries and data dictionary. |
| **Executive Memo** | What should the growth team do next? Review prioritized recommendations and print a one-page brief. |

## Product preview

![Desktop overview of the Northstar Growth analytics command center](docs/assets/dashboard-overview.png)

## Measurement, not mock metrics

The pipeline creates six months of seasonality-aware activity with weekend spikes and dimensions for **Organic, Paid Meta, YouTube, Referral**, and **Mobile, Web, Smart TV**. Transformations, event deduplication, user-level funnel facts, funnel aggregation, and monthly cohort retention are computed in DuckDB SQL.

The guided-onboarding experiment is analyzed in Python using SciPy and statsmodels:

- **Sample-ratio mismatch:** chi-square validation of the intended 50/50 assignment.
- **Primary outcome:** two-proportion z-test for trial-start rate, relative lift, 95% confidence interval, p-value, and observed power.
- **Guardrails:** trial-to-paid conversion and 30-day churn are checked for regression.
- **Segments:** funnel, retention, and experiment outputs are precomputed for All, each acquisition channel, Mobile, and Web.

The current deterministic sample passes the SRM and both guardrails, with a **14% relative lift** in trial starts. Treat this as a reproducible demonstration—not a claim about a real product or population.

## Architecture

```mermaid
flowchart LR
  A[Python synthetic event generator] --> B[DuckDB SQL transformations]
  B --> C[Clean user and event facts]
  C --> D[Funnels and cohort retention]
  C --> E[SciPy + statsmodels experiment analysis]
  D --> F[metrics.json + Looker Studio CSVs]
  E --> F
  F --> G[Next.js analytics command center]
  F --> H[Looker Studio]
```

```text
pipeline/
  build_metrics.py       Synthetic data, statistical tests, and exports
  sql/analysis.sql       Cleaning, funnel, cohort, and experiment queries
public/data/
  metrics.json           Dashboard-ready metrics
  looker_*.csv           Funnel, cohort, and A/B test exports
src/app/
  page.tsx               Interactive dashboard
  globals.css            Responsive workspace design
```

## Run locally

Requirements: Node.js 20+ and Python 3.10+.

```bash
npm ci
python3 -m venv pipeline/venv
source pipeline/venv/bin/activate
python -m pip install duckdb numpy pandas scipy statsmodels
python pipeline/build_metrics.py
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The generated `public/data/` exports are included, so the dashboard can also be explored without rerunning the Python pipeline.

```bash
npm run lint
npm run build
```

The generator uses a fixed random seed; regenerated metrics are repeatable apart from the `generatedAt` timestamp. Local DuckDB and Parquet build artifacts are excluded from Git.

## Explore in Looker Studio

1. Download the three CSVs from the dashboard or from [`public/data/`](public/data/).
2. In Looker Studio, choose **Create → Data source → File Upload** and select a CSV.
3. Use `segment_type` and `segment` as dimensions; use counts as metrics and rate fields as percentages.
4. For a retention heatmap, pivot `month_number` into columns and use `retention_rate` as the cell metric. For the experiment, chart `trial_start_rate` by `experiment_group` and filter by segment.

## Search keywords

Product analytics · growth analytics · streaming analytics · EdTech analytics · subscription analytics · funnel analysis · cohort retention · A/B testing · experimentation · DuckDB · Python · SQL · Looker Studio · Next.js dashboard.

---

Built as a complete analytics portfolio project. All user and event data in this demo is synthetic.
