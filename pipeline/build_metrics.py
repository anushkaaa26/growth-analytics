#!/usr/bin/env python3
"""Generate deterministic product analytics data and statistical exports."""

from __future__ import annotations

import json
import math
from datetime import date, datetime, timedelta
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd
from scipy.stats import chisquare
from statsmodels.stats.power import NormalIndPower
from statsmodels.stats.proportion import (
    confint_proportions_2indep,
    proportion_effectsize,
    proportion_confint,
    proportions_ztest,
)

ROOT = Path(__file__).resolve().parents[1]
SQL_PATH = ROOT / "pipeline" / "sql" / "analysis.sql"
DATA_DIR = ROOT / "pipeline" / "data"
PUBLIC_DATA_DIR = ROOT / "public" / "data"
START_DATE = date(2025, 7, 1)
END_DATE = date(2025, 12, 31)
CHANNELS = ("Organic", "Paid Meta", "YouTube", "Referral")
DEVICES = ("Mobile", "Web", "Smart TV")
SEGMENTS = (
    ("All", "All Users", None, None),
    *(( "Channel", channel, channel, None) for channel in CHANNELS),
    *(( "Device", device, None, device) for device in DEVICES),
    *(
        ("Channel × Device", f"{channel} · {device}", channel, device)
        for channel in CHANNELS
        for device in DEVICES
    ),
)


def weighted_signup_dates(count: int, rng: np.random.Generator) -> list[date]:
    days = pd.date_range(START_DATE, END_DATE, freq="D")
    weights = np.array(
        [
            (1.0 + 0.17 * math.sin((day.dayofyear - 180) * 2 * math.pi / 365))
            * (1.22 if day.weekday() >= 5 else 1.0)
            * (1.12 if day.dayofweek in (0, 1) else 1.0)
            for day in days
        ],
        dtype=float,
    )
    weights /= weights.sum()
    return [day.date() for day in rng.choice(days.to_pydatetime(), size=count, p=weights)]


def generate_events() -> pd.DataFrame:
    rng = np.random.default_rng(20251218)
    dates = weighted_signup_dates(12_000, rng)
    experiment_assignment = np.array(["Control"] * 6_000 + ["Treatment"] * 6_000)
    rng.shuffle(experiment_assignment)
    channel_probs = (0.34, 0.27, 0.23, 0.16)
    device_probs = (0.54, 0.34, 0.12)
    rows: list[dict[str, object]] = []
    for index, signup_date in enumerate(dates):
        user_id = f"u_{index + 1:05d}"
        channel = str(rng.choice(CHANNELS, p=channel_probs))
        device = str(rng.choice(DEVICES, p=device_probs))
        experiment_group = str(experiment_assignment[index])
        signup_at = datetime.combine(signup_date, datetime.min.time()) + timedelta(
            hours=int(rng.integers(7, 23)), minutes=int(rng.integers(0, 60))
        )
        current_date = END_DATE
        if experiment_group == "Control":
            trial_probability = 0.385
        else:
            trial_probability = 0.435
        trial_probability += {"Organic": 0.035, "Paid Meta": -0.035, "YouTube": 0.005, "Referral": 0.055}[channel]
        trial_probability += {"Mobile": -0.012, "Web": 0.015, "Smart TV": -0.025}[device]
        trial_probability = float(np.clip(trial_probability, 0.12, 0.75))

        def append_event(event_type: str, event_at: datetime, suffix: str) -> None:
            rows.append(
                {
                    "event_id": f"{user_id}_{suffix}",
                    "user_id": user_id,
                    "event_type": event_type,
                    "event_time": event_at,
                    "channel": channel,
                    "device": device,
                    "experiment_group": experiment_group,
                }
            )

        append_event("signup", signup_at, "signup")
        # A small amount of duplicated ingestion is deliberately included for SQL deduplication.
        if rng.random() < 0.003:
            append_event("signup", signup_at, "signup")

        if rng.random() < 0.77:
            play_count = int(rng.integers(3, 8))
            play_dates = sorted(
                [
                    signup_at
                    + timedelta(
                        days=int(rng.integers(0, 22)),
                        hours=int(rng.integers(1, 24)),
                    )
                    for _ in range(play_count)
                ]
            )
            for play_index, event_at in enumerate(play_dates):
                if event_at.date() <= current_date:
                    append_event("video_play", event_at, f"play_{play_index + 1}")

        starts_trial = rng.random() < trial_probability
        if starts_trial:
            trial_at = signup_at + timedelta(days=int(rng.integers(1, 22)))
            if trial_at.date() <= current_date:
                append_event("trial_start", trial_at, "trial")
                paid_probability = 0.64 + (0.01 if experiment_group == "Treatment" else 0)
                if rng.random() < paid_probability:
                    paid_at = trial_at + timedelta(days=int(rng.integers(3, 15)))
                    if paid_at.date() <= current_date:
                        append_event("subscription_paid", paid_at, "paid")
                        if rng.random() < 0.105:
                            churn_at = paid_at + timedelta(days=int(rng.integers(8, 29)))
                            if churn_at.date() <= current_date:
                                append_event("churn", churn_at, "churn")
    return pd.DataFrame(rows)


def segment_filter(channel: str | None, device: str | None) -> tuple[str, list[str]]:
    conditions: list[str] = []
    params: list[str] = []
    if channel:
        conditions.append("channel = ?")
        params.append(channel)
    if device:
        conditions.append("device = ?")
        params.append(device)
    return (" AND ".join(conditions) if conditions else "TRUE", params)


def analyze_ab(
    con: duckdb.DuckDBPyConnection,
    channel: str | None,
    device: str | None,
) -> dict[str, object]:
    where_clause, params = segment_filter(channel, device)
    rows = con.execute(
        f"""
        SELECT experiment_group, COUNT(*) AS users,
               COUNT(*) FILTER (WHERE trial_started) AS trials,
               COUNT(*) FILTER (WHERE trial_mature_30d) AS mature_trials,
               COUNT(*) FILTER (WHERE trial_mature_30d AND paid_within_30d) AS paid_mature_trials,
               COUNT(*) FILTER (WHERE paid) AS paid,
               COUNT(*) FILTER (WHERE paid_mature_30d) AS mature_paid,
               COUNT(*) FILTER (WHERE churned_30d) AS churned
        FROM experiment_users
        WHERE {where_clause}
        GROUP BY experiment_group
        """,
        params,
    ).fetchdf()
    groups = {row.experiment_group: row for row in rows.itertuples(index=False)}
    control = groups["Control"]
    treatment = groups["Treatment"]
    split = [int(control.users), int(treatment.users)]
    srm_stat, srm_p = chisquare(split, f_exp=[sum(split) / 2, sum(split) / 2])
    trial_counts = [int(control.trials), int(treatment.trials)]
    sizes = [int(control.users), int(treatment.users)]
    _, p_value = proportions_ztest(trial_counts, sizes, alternative="two-sided")
    control_rate, treatment_rate = control.trials / control.users, treatment.trials / treatment.users
    control_ci = proportion_confint(int(control.trials), int(control.users), method="wilson")
    treatment_ci = proportion_confint(int(treatment.trials), int(treatment.users), method="wilson")
    ci_low, ci_high = confint_proportions_2indep(
        int(treatment.trials),
        int(treatment.users),
        int(control.trials),
        int(control.users),
        method="newcombe",
    )
    effect_size = abs(proportion_effectsize(treatment_rate, control_rate))
    power = NormalIndPower().power(
        effect_size=effect_size,
        nobs1=int(control.users),
        alpha=0.05,
        ratio=int(treatment.users) / int(control.users),
        alternative="two-sided",
    )
    control_paid_rate = control.paid_mature_trials / control.mature_trials if control.mature_trials else 0.0
    treatment_paid_rate = treatment.paid_mature_trials / treatment.mature_trials if treatment.mature_trials else 0.0
    control_churn_rate = control.churned / control.mature_paid if control.mature_paid else 0.0
    treatment_churn_rate = treatment.churned / treatment.mature_paid if treatment.mature_paid else 0.0
    if control.mature_trials and treatment.mature_trials:
        trial_paid_ci = confint_proportions_2indep(
            int(treatment.paid_mature_trials),
            int(treatment.mature_trials),
            int(control.paid_mature_trials),
            int(control.mature_trials),
            method="newcombe",
        )
    else:
        trial_paid_ci = (-1.0, 1.0)
    if control.mature_paid and treatment.mature_paid:
        churn_ci = confint_proportions_2indep(
            int(treatment.churned),
            int(treatment.mature_paid),
            int(control.churned),
            int(control.mature_paid),
            method="newcombe",
        )
    else:
        churn_ci = (-1.0, 1.0)
    guardrail_margin = 0.025
    srm_pass = srm_p >= 0.001
    guardrails_pass = (
        trial_paid_ci[0] >= -guardrail_margin
        and churn_ci[1] <= guardrail_margin
    )
    ship = srm_pass and p_value < 0.05 and treatment_rate > control_rate and guardrails_pass
    return {
        "control": {
            "users": int(control.users),
            "trials": int(control.trials),
            "trialRate": control_rate,
            "ciLow": float(control_ci[0]),
            "ciHigh": float(control_ci[1]),
            "trialToPaidRate": control_paid_rate,
            "matureTrialUsers": int(control.mature_trials),
            "churn30dRate": control_churn_rate,
            "maturePaidUsers": int(control.mature_paid),
        },
        "treatment": {
            "users": int(treatment.users),
            "trials": int(treatment.trials),
            "trialRate": treatment_rate,
            "ciLow": float(treatment_ci[0]),
            "ciHigh": float(treatment_ci[1]),
            "trialToPaidRate": treatment_paid_rate,
            "matureTrialUsers": int(treatment.mature_trials),
            "churn30dRate": treatment_churn_rate,
            "maturePaidUsers": int(treatment.mature_paid),
        },
        "srm": {
            "statistic": float(srm_stat),
            "pValue": float(srm_p),
            "pass": bool(srm_pass),
        },
        "trialTest": {
            "pValue": float(p_value),
            "relativeLift": float(treatment_rate / control_rate - 1) if control_rate else 0,
            "absoluteLift": float(treatment_rate - control_rate),
            "ciLow": float(ci_low),
            "ciHigh": float(ci_high),
            "power": float(power),
        },
        "guardrails": {
            "trialToPaidPass": bool(trial_paid_ci[0] >= -guardrail_margin),
            "trialToPaidCiLow": float(trial_paid_ci[0]),
            "trialToPaidCiHigh": float(trial_paid_ci[1]),
            "churn30dPass": bool(churn_ci[1] <= guardrail_margin),
            "churn30dCiLow": float(churn_ci[0]),
            "churn30dCiHigh": float(churn_ci[1]),
            "nonInferiorityMargin": guardrail_margin,
            "pass": bool(guardrails_pass),
        },
        "verdict": "SHIP" if ship else "HOLD",
    }


def metric_bundle(
    con: duckdb.DuckDBPyConnection,
    label: str,
    channel: str | None,
    device: str | None,
) -> dict[str, object]:
    where_clause, params = segment_filter(channel, device)
    funnel = con.execute(
        f"""
        SELECT COUNT(*) AS signups,
               COUNT(*) FILTER (WHERE activated) AS activated,
               COUNT(*) FILTER (WHERE trial_started) AS trials,
               COUNT(*) FILTER (WHERE paid) AS paid
        FROM user_metrics WHERE {where_clause}
        """,
        params,
    ).fetchone()
    cohorts = con.execute(
        f"""
        SELECT cohort_month, month_number, cohort_size, retained_users, retention_rate
        FROM cohort_retention
        WHERE segment_type = ? AND segment = ?
        ORDER BY cohort_month, month_number
        """,
        ["All" if not channel and not device else ("Channel" if channel and not device else "Device" if device and not channel else "Channel × Device"),
         label if channel or device else "All Users"],
    ).fetchdf()
    retention_by_month: dict[str, dict[str, float]] = {}
    cohort_sizes: dict[str, int] = {}
    for cohort_month, group in cohorts.groupby("cohort_month", sort=True):
        cohort_label = pd.Timestamp(cohort_month).strftime("%b %y")
        cohort_sizes[cohort_label] = int(group.iloc[0]["cohort_size"])
        retention_by_month[cohort_label] = {
            f"M{int(row.month_number)}": round(float(row.retention_rate), 4)
            for row in group.itertuples(index=False)
        }
    retention_curve = []
    for month_number in range(6):
        entries = [
            float(row.retention_rate)
            for row in cohorts.itertuples(index=False)
            if int(row.month_number) == month_number and float(row.cohort_size) > 0
        ]
        retention_curve.append(
            {
                "month": f"M{month_number}",
                "retention": round(float(np.mean(entries)), 4) if entries else None,
            }
        )
    signups, activated, trials, paid = (int(value) for value in funnel)
    return {
        "label": label,
        "funnel": {
            "signups": signups,
            "activated": activated,
            "trials": trials,
            "paid": paid,
            "activationRate": activated / signups if signups else 0,
            "trialRate": trials / signups if signups else 0,
            "trialToPaidRate": paid / trials if trials else 0,
            "revenueMonthly": paid * 19.0,
        },
        "cohorts": [
            {
                "cohort": cohort,
                "users": cohort_sizes[cohort],
                **{f"M{i}": values.get(f"M{i}") for i in range(6)},
            }
            for cohort, values in retention_by_month.items()
        ],
        "retentionCurve": retention_curve,
        "experiment": analyze_ab(con, channel, device),
    }


def export_csvs(con: duckdb.DuckDBPyConnection) -> None:
    funnel = con.execute(
        """
        SELECT segment_type, segment, signups, activated, activation_rate,
               trials, trial_rate, paid, trial_to_paid_rate
        FROM funnel_metrics
        ORDER BY segment_type, segment
        """
    ).fetchdf()
    funnel.to_csv(PUBLIC_DATA_DIR / "looker_funnel.csv", index=False, float_format="%.4f")
    cohorts = con.execute(
        """
        SELECT segment_type, segment, cohort_month, cohort_size, month_number,
               retained_users, retention_rate
        FROM cohort_retention
        ORDER BY segment_type, segment, cohort_month, month_number
        """
    ).fetchdf()
    cohorts.to_csv(PUBLIC_DATA_DIR / "looker_cohorts.csv", index=False, float_format="%.4f")

    ab_rows = []
    for segment_type, segment, channel, device in SEGMENTS:
        experiment = analyze_ab(con, channel, device)
        for group_name in ("control", "treatment"):
            group = experiment[group_name]
            ab_rows.append(
                {
                    "segment_type": segment_type,
                    "segment": segment,
                    "experiment_group": group_name.title(),
                    "users": group["users"],
                    "trial_starts": group["trials"],
                    "trial_start_rate": group["trialRate"],
                    "trial_to_paid_rate": group["trialToPaidRate"],
                    "mature_trial_users": group["matureTrialUsers"],
                    "churn_30d_rate": group["churn30dRate"],
                    "mature_paid_users": group["maturePaidUsers"],
                    "srm_p_value": experiment["srm"]["pValue"],
                    "trial_test_p_value": experiment["trialTest"]["pValue"],
                    "relative_lift": experiment["trialTest"]["relativeLift"],
                    "ci_low": experiment["trialTest"]["ciLow"],
                    "ci_high": experiment["trialTest"]["ciHigh"],
                    "observed_power": experiment["trialTest"]["power"],
                    "guardrails_pass": experiment["guardrails"]["pass"],
                    "verdict": experiment["verdict"],
                }
            )
    pd.DataFrame(ab_rows).to_csv(
        PUBLIC_DATA_DIR / "looker_ab_test.csv", index=False, float_format="%.4f"
    )


def extract_sql_sections(sql_text: str) -> dict[str, str]:
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for line in sql_text.splitlines():
        if line.startswith("-- SECTION: "):
            current = line.removeprefix("-- SECTION: ").strip()
            sections[current] = []
        elif current:
            sections[current].append(line)
    return {key: "\n".join(lines).strip() for key, lines in sections.items()}


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    raw_events = generate_events()
    raw_events.to_parquet(DATA_DIR / "raw_events.parquet", index=False)
    con = duckdb.connect(str(DATA_DIR / "growth_analytics.duckdb"))
    try:
        con.register("raw_events", raw_events)
        sql_text = SQL_PATH.read_text(encoding="utf-8")
        con.execute(sql_text)
        total_rows = con.execute("SELECT COUNT(*) FROM cleaned_events").fetchone()[0]
        unique_users = con.execute("SELECT COUNT(*) FROM user_metrics").fetchone()[0]
        if total_rows < 60_000 or unique_users != 12_000:
            raise RuntimeError(
                f"Data quality check failed: {total_rows} cleaned events, {unique_users} users"
            )
        segments = {
            "All": metric_bundle(con, "All Users", None, None),
            **{
                channel: metric_bundle(con, channel, channel, None)
                for channel in CHANNELS
            },
            **{device: metric_bundle(con, device, None, device) for device in DEVICES},
        }
        slices = {}
        for channel in CHANNELS:
            for device in DEVICES:
                label = f"{channel} · {device}"
                slices[label] = metric_bundle(con, label, channel, device)
        sql_sections = extract_sql_sections(sql_text)
        metrics = {
            "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
            "dataset": {
                "users": unique_users,
                "events": int(total_rows),
                "dateStart": START_DATE.isoformat(),
                "dateEnd": END_DATE.isoformat(),
                "deduplicatedRows": int(len(raw_events) - total_rows),
            },
            "segments": segments,
            "slices": slices,
            "sql": sql_sections,
        }
        (PUBLIC_DATA_DIR / "metrics.json").write_text(
            json.dumps(metrics, indent=2, allow_nan=False) + "\n", encoding="utf-8"
        )
        export_csvs(con)
        print(
            f"Built {total_rows:,} cleaned events for {unique_users:,} users; "
            f"exports written to {PUBLIC_DATA_DIR}"
        )
    finally:
        con.close()


if __name__ == "__main__":
    main()
