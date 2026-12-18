-- SECTION: cleaning
CREATE OR REPLACE TABLE cleaned_events AS
SELECT
    event_id,
    user_id,
    event_type,
    CAST(event_time AS TIMESTAMP) AS event_time,
    channel,
    device,
    experiment_group
FROM raw_events
QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_time) = 1;

CREATE OR REPLACE TABLE user_metrics AS
SELECT
    user_id,
    channel,
    device,
    experiment_group,
    CAST(MIN(event_time) FILTER (WHERE event_type = 'signup') AS DATE) AS signup_date,
    MIN(event_time) FILTER (WHERE event_type = 'trial_start') AS trial_time,
    MIN(event_time) FILTER (WHERE event_type = 'subscription_paid') AS paid_time,
    MIN(event_time) FILTER (WHERE event_type = 'churn') AS churn_time,
    COUNT(*) FILTER (WHERE event_type = 'video_play') AS video_plays,
    BOOL_OR(event_type = 'video_play') AS activated,
    BOOL_OR(event_type = 'trial_start') AS trial_started,
    BOOL_OR(
        event_type = 'trial_start'
        AND event_time <= (
            SELECT MAX(observed_event.event_time) - INTERVAL 30 DAY
            FROM cleaned_events AS observed_event
        )
    ) AS trial_mature_30d,
    BOOL_OR(
        event_type = 'subscription_paid'
        AND event_time <= (
            SELECT MIN(trial_event.event_time) + INTERVAL 30 DAY
            FROM cleaned_events AS trial_event
            WHERE trial_event.user_id = cleaned_events.user_id
              AND trial_event.event_type = 'trial_start'
        )
    ) AS paid_within_30d,
    BOOL_OR(event_type = 'subscription_paid') AS paid,
    BOOL_OR(
        event_type = 'subscription_paid'
        AND event_time <= (
            SELECT MAX(observed_event.event_time) - INTERVAL 30 DAY
            FROM cleaned_events AS observed_event
        )
    ) AS paid_mature_30d,
    BOOL_OR(
        event_type = 'churn'
        AND event_time <= (
            SELECT MIN(paid_event.event_time) + INTERVAL 30 DAY
            FROM cleaned_events AS paid_event
            WHERE paid_event.user_id = cleaned_events.user_id
              AND paid_event.event_type = 'subscription_paid'
        )
    ) AS churned_30d
FROM cleaned_events
GROUP BY user_id, channel, device, experiment_group
HAVING COUNT(*) FILTER (WHERE event_type = 'signup') > 0;

-- SECTION: funnel
CREATE OR REPLACE TABLE funnel_metrics AS
WITH base AS (
    SELECT
        'All' AS segment_type,
        'All Users' AS segment,
        COUNT(*) AS signups,
        COUNT(*) FILTER (WHERE activated) AS activated,
        COUNT(*) FILTER (WHERE trial_started) AS trials,
        COUNT(*) FILTER (WHERE paid) AS paid
    FROM user_metrics
    UNION ALL
    SELECT 'Channel', channel, COUNT(*),
        COUNT(*) FILTER (WHERE activated),
        COUNT(*) FILTER (WHERE trial_started),
        COUNT(*) FILTER (WHERE paid)
    FROM user_metrics GROUP BY channel
    UNION ALL
    SELECT 'Device', device, COUNT(*),
        COUNT(*) FILTER (WHERE activated),
        COUNT(*) FILTER (WHERE trial_started),
        COUNT(*) FILTER (WHERE paid)
    FROM user_metrics GROUP BY device
    UNION ALL
    SELECT 'Channel × Device', channel || ' · ' || device, COUNT(*),
        COUNT(*) FILTER (WHERE activated),
        COUNT(*) FILTER (WHERE trial_started),
        COUNT(*) FILTER (WHERE paid)
    FROM user_metrics GROUP BY channel, device
)
SELECT *,
    activated::DOUBLE / NULLIF(signups, 0) AS activation_rate,
    trials::DOUBLE / NULLIF(signups, 0) AS trial_rate,
    paid::DOUBLE / NULLIF(trials, 0) AS trial_to_paid_rate
FROM base;

-- SECTION: cohorts
CREATE OR REPLACE TABLE cohort_retention AS
WITH cohort_users AS (
    SELECT
        user_id,
        channel,
        device,
        DATE_TRUNC('month', signup_date)::DATE AS cohort_month
    FROM user_metrics
),
activity AS (
    SELECT DISTINCT
        user_id,
        DATE_TRUNC('month', event_time)::DATE AS activity_month
    FROM cleaned_events
    WHERE event_type IN ('video_play', 'trial_start', 'subscription_paid')
),
cohort_activity AS (
    SELECT
        c.user_id,
        c.channel,
        c.device,
        c.cohort_month,
        DATE_DIFF('month', c.cohort_month, a.activity_month) AS month_number
    FROM cohort_users c
    JOIN activity a ON a.user_id = c.user_id
    WHERE a.activity_month >= c.cohort_month
      AND DATE_DIFF('month', c.cohort_month, a.activity_month) BETWEEN 0 AND 5
),
segments AS (
    SELECT 'All' AS segment_type, 'All Users' AS segment, user_id, cohort_month, month_number FROM cohort_activity
    UNION ALL
    SELECT 'Channel', channel, user_id, cohort_month, month_number FROM cohort_activity
    UNION ALL
    SELECT 'Device', device, user_id, cohort_month, month_number FROM cohort_activity
    UNION ALL
    SELECT 'Channel × Device', channel || ' · ' || device, user_id, cohort_month, month_number FROM cohort_activity
),
cohort_sizes AS (
    SELECT 'All' AS segment_type, 'All Users' AS segment, cohort_month, COUNT(*) AS cohort_size
    FROM cohort_users GROUP BY cohort_month
    UNION ALL
    SELECT 'Channel', channel, cohort_month, COUNT(*)
    FROM cohort_users GROUP BY channel, cohort_month
    UNION ALL
    SELECT 'Device', device, cohort_month, COUNT(*)
    FROM cohort_users GROUP BY device, cohort_month
    UNION ALL
    SELECT 'Channel × Device', channel || ' · ' || device, cohort_month, COUNT(*)
    FROM cohort_users GROUP BY channel, device, cohort_month
),
retained AS (
    SELECT segment_type, segment, cohort_month, month_number, COUNT(DISTINCT user_id) AS retained_users
    FROM segments
    GROUP BY segment_type, segment, cohort_month, month_number
)
SELECT
    s.segment_type,
    s.segment,
    s.cohort_month,
    s.cohort_size,
    month_series.month_number AS month_number,
    COALESCE(r.retained_users, 0) AS retained_users,
    COALESCE(r.retained_users, 0)::DOUBLE / NULLIF(s.cohort_size, 0) AS retention_rate
FROM cohort_sizes s
CROSS JOIN UNNEST(GENERATE_SERIES(0, 5)) AS month_series(month_number)
LEFT JOIN retained r
    ON r.segment_type = s.segment_type
   AND r.segment = s.segment
   AND r.cohort_month = s.cohort_month
   AND r.month_number = month_series.month_number
WHERE month_series.month_number <= DATE_DIFF('month', s.cohort_month, DATE '2025-12-01')
ORDER BY s.segment_type, s.segment, s.cohort_month, month_series.month_number;

-- SECTION: ab_test
CREATE OR REPLACE TABLE experiment_users AS
SELECT
    user_id,
    channel,
    device,
    experiment_group,
    trial_started,
    trial_mature_30d,
    paid_within_30d,
    paid,
    paid_mature_30d,
    churned_30d,
    activated
FROM user_metrics;

SELECT
    experiment_group,
    COUNT(*) AS users,
    COUNT(*) FILTER (WHERE trial_started) AS trial_starts,
    COUNT(*) FILTER (WHERE paid) AS paid_users,
    COUNT(*) FILTER (WHERE churned_30d) AS churned_30d_users
FROM experiment_users
GROUP BY experiment_group
ORDER BY experiment_group;
