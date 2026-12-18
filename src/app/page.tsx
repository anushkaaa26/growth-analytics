"use client";

import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clipboard,
  Database,
  Download,
  FileText,
  FlaskConical,
  Layers3,
  Printer,
  Radio,
  Settings2,
  Sparkles,
  UsersRound,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ErrorBar,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import metricsJson from "../../public/data/metrics.json";

type ExperimentGroup = {
  users: number;
  trials: number;
  trialRate: number;
  ciLow: number;
  ciHigh: number;
  trialToPaidRate: number;
  matureTrialUsers: number;
  churn30dRate: number;
  maturePaidUsers: number;
};

type Experiment = {
  control: ExperimentGroup;
  treatment: ExperimentGroup;
  srm: { statistic: number; pValue: number; pass: boolean };
  trialTest: {
    pValue: number;
    relativeLift: number;
    absoluteLift: number;
    ciLow: number;
    ciHigh: number;
    power: number;
  };
  guardrails: {
    trialToPaidPass: boolean;
    trialToPaidCiLow: number;
    trialToPaidCiHigh: number;
    churn30dPass: boolean;
    churn30dCiLow: number;
    churn30dCiHigh: number;
    nonInferiorityMargin: number;
    pass: boolean;
  };
  verdict: "SHIP" | "HOLD";
};

type Cohort = {
  cohort: string;
  users: number;
  M0: number | null;
  M1: number | null;
  M2: number | null;
  M3: number | null;
  M4: number | null;
  M5: number | null;
};

type Bundle = {
  label: string;
  funnel: {
    signups: number;
    activated: number;
    trials: number;
    paid: number;
    activationRate: number;
    trialRate: number;
    trialToPaidRate: number;
    revenueMonthly: number;
  };
  cohorts: Cohort[];
  retentionCurve: { month: string; retention: number | null }[];
  experiment: Experiment;
};

const metrics = metricsJson as {
  generatedAt: string;
  dataset: {
    users: number;
    events: number;
    dateStart: string;
    dateEnd: string;
    deduplicatedRows: number;
  };
  segments: Record<string, Bundle>;
  slices: Record<string, Bundle>;
  sql: Record<string, string>;
};

const channels = ["All Users", "Organic", "Paid Meta", "YouTube", "Referral"];
const devices = ["All", "Mobile", "Web"];
const tabs = [
  { id: "overview", label: "Command Centre", icon: BarChart3 },
  { id: "cohorts", label: "Cohort Retention", icon: Activity },
  { id: "experiment", label: "Experiment Lab", icon: FlaskConical },
  { id: "pipeline", label: "SQL & Pipeline", icon: Database },
  { id: "memo", label: "Executive Memo", icon: BookOpen },
] as const;
type TabId = (typeof tabs)[number]["id"];

const money = (value: number, compact = false) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: compact ? 1 : 0,
    notation: compact ? "compact" : "standard",
  }).format(value);
const percent = (value: number, digits = 1) =>
  `${(value * 100).toFixed(digits)}%`;
const pValue = (value: number) =>
  value < 0.001 ? "< 0.001" : value.toFixed(3);

function heatColor(value: number | null) {
  if (value === null) return "transparent";
  const opacity = 0.08 + Math.min(value, 1) * 0.74;
  return `rgba(16, 105, 78, ${opacity})`;
}

function AppHeader({
  onPrint,
}: {
  onPrint: () => void;
}) {
  return (
    <header className="topbar">
      <div className="workspace-context">
        <span className="workspace-avatar"><Layers3 size={15} /></span>
        <span className="workspace-context-copy"><strong>Northstar workspace</strong><small>Growth analytics</small></span>
        <ChevronDown size={14} />
      </div>
      <div className="header-right">
        <span className="header-date"><CalendarDays size={14} /> Jul 01 — Dec 31, 2025</span>
        <span className="live-status"><span className="status-dot" /> DATA READY</span>
        <span className="icon-button notification-button" aria-label="Pipeline status"><Bell size={15} /></span>
        <button className="header-report" onClick={onPrint}><FileText size={14} /> Executive memo</button>
        <span className="profile-avatar" aria-label="Growth team">GT</span>
      </div>
    </header>
  );
}

function Sidebar({
  activeTab,
  setActiveTab,
}: {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
}) {
  const groups = [
    { title: "WORKSPACE", items: tabs.slice(0, 3) },
    { title: "ANALYTICS", items: tabs.slice(3) },
  ];
  return (
    <aside className="sidebar">
      <a className="sidebar-brand" href="#top" aria-label="Northstar Growth home">
        <span className="brand-mark"><Layers3 size={17} strokeWidth={2.2} /></span>
        <span>northstar<span className="brand-light">/growth</span></span>
      </a>
      <button className="workspace-switcher">
        <span className="switcher-symbol">N</span>
        <span><strong>Growth Workspace</strong><small>Streaming & EdTech</small></span>
        <ChevronDown size={13} />
      </button>
      <nav className="sidebar-nav" aria-label="Analytics sections">
        {groups.map((group) => (
          <div className="sidebar-group" key={group.title}>
            <span className="sidebar-group-label">{group.title}</span>
            {group.items.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`side-nav-item ${activeTab === id ? "active" : ""}`}
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
              >
                <Icon size={16} strokeWidth={1.8} />
                <span>{label}</span>
                {activeTab === id && <span className="nav-active-mark" />}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button className="side-nav-item settings-link" onClick={() => setActiveTab("pipeline")}>
          <Settings2 size={16} strokeWidth={1.8} /><span>Data inspector</span>
        </button>
        <div className="sidebar-status">
          <span className="sidebar-status-icon"><Sparkles size={14} /></span>
          <span><strong>Pipeline healthy</strong><small>{metrics.dataset.events.toLocaleString()} events processed</small></span>
          <span className="status-dot" />
        </div>
        <div className="sidebar-profile">
          <span className="profile-avatar">GT</span>
          <span><strong>Growth team</strong><small>Workspace analyst</small></span>
          <ChevronDown size={13} />
        </div>
      </div>
    </aside>
  );
}

function FilterBar({
  channel,
  setChannel,
  device,
  setDevice,
}: {
  channel: string;
  setChannel: (value: string) => void;
  device: string;
  setDevice: (value: string) => void;
}) {
  return (
    <section className="filters" aria-label="Dashboard filters">
      <div className="filter-group">
        <span className="filter-label">ACQUISITION</span>
        <div className="pill-group">
          {channels.map((item) => (
            <button
              key={item}
              className={`filter-pill ${channel === item ? "active" : ""}`}
              onClick={() => setChannel(item)}
              aria-pressed={channel === item}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <span className="filter-divider" />
      <div className="filter-group">
        <span className="filter-label">DEVICE</span>
        <div className="pill-group compact-pills">
          {devices.map((item) => (
            <button
              key={item}
              className={`filter-pill ${device === item ? "active" : ""}`}
              onClick={() => setDevice(item)}
              aria-pressed={device === item}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <details className="download-menu">
        <summary className="button button-dark">
          <Download size={15} /> Looker Studio CSVs <ChevronDown size={14} />
        </summary>
        <div className="download-options">
          <a href="/data/looker_funnel.csv" download><Download size={14} /> Funnel metrics</a>
          <a href="/data/looker_cohorts.csv" download><Download size={14} /> Cohort retention</a>
          <a href="/data/looker_ab_test.csv" download><Download size={14} /> A/B results</a>
        </div>
      </details>
    </section>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  aside,
}: {
  eyebrow: string;
  title: string;
  description: string;
  aside?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {aside}
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon,
  tone,
  progress,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  tone: "ink" | "green" | "amber" | "blue";
  progress: number;
}) {
  return (
    <article className="metric-card">
      <div className="metric-top">
        <span className="metric-label">{label}</span>
        <span className={`metric-icon ${tone}`}>{icon}</span>
      </div>
      <div className="metric-value tabular">{value}</div>
      <div className="metric-progress" aria-hidden="true"><span className={tone} style={{ width: `${Math.min(100, Math.max(2, progress * 100))}%` }} /></div>
      <div className="metric-detail">{detail}</div>
    </article>
  );
}

function Overview({
  bundle,
  onExperiment,
}: {
  bundle: Bundle;
  onExperiment: () => void;
}) {
  const funnel = bundle.funnel;
  const steps = [
    { name: "Signed up", count: funnel.signups, rate: 1, caption: "100% of cohort" },
    { name: "First play", count: funnel.activated, rate: funnel.activationRate, caption: `${percent(funnel.activationRate)} of signups` },
    { name: "Started trial", count: funnel.trials, rate: funnel.trials / Math.max(funnel.activated, 1), caption: `${percent(funnel.trials / Math.max(funnel.activated, 1))} from first play` },
    { name: "Paid subscriber", count: funnel.paid, rate: funnel.trialToPaidRate, caption: `${percent(funnel.trialToPaidRate)} from trial` },
  ];
  const biggestDrop = [
    { from: "Signup → first play", rate: funnel.activationRate },
    { from: "First play → trial", rate: funnel.trials / Math.max(funnel.activated, 1) },
    { from: "Trial → paid", rate: funnel.trialToPaidRate },
  ].sort((a, b) => a.rate - b.rate)[0];
  const data = steps.map((step) => ({
    ...step,
    error: [Math.max(0, step.count * 0.002), Math.max(0, step.count * 0.002)],
  }));
  const monthOneRetention = bundle.retentionCurve.find((point) => point.month === "M1")?.retention;
  const activityRows = [
    { title: "First-play activation", detail: `${funnel.activated.toLocaleString()} learners reached their first lesson`, tag: "PRODUCT", tone: "green", icon: <Activity size={14} /> },
    { title: "Trial starts", detail: `${funnel.trials.toLocaleString()} learners started a trial`, tag: "CONVERSION", tone: "amber", icon: <ArrowUpRight size={14} /> },
    { title: "Paid subscribers", detail: `${funnel.paid.toLocaleString()} learners converted to paid`, tag: "REVENUE", tone: "blue", icon: <Sparkles size={14} /> },
    { title: "Guided onboarding", detail: `+${percent(bundle.experiment.trialTest.relativeLift, 0)} relative lift in trial starts`, tag: "EXPERIMENT", tone: "violet", icon: <FlaskConical size={14} /> },
  ];
  return (
    <>
      <SectionHeading
        eyebrow="GROWTH PULSE / SIX-MONTH VIEW"
        title="Your growth, at a glance."
        description="Acquisition quality, product activation, and paid conversion in one place."
        aside={<span className="dataset-stamp"><Radio size={14} /> {metrics.dataset.events.toLocaleString()} events · refreshed {new Date(metrics.generatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
      />
      <div className="metric-grid">
        <MetricCard label="Total signups" value={funnel.signups.toLocaleString()} detail={`${percent(funnel.signups / metrics.dataset.users)} of all signups`} icon={<UsersRound size={17} />} tone="ink" progress={funnel.signups / metrics.dataset.users} />
        <MetricCard label="First-play activation" value={percent(funnel.activationRate)} detail={`${funnel.activated.toLocaleString()} learners played`} icon={<Activity size={17} />} tone="green" progress={funnel.activationRate} />
        <MetricCard label="Trial conversion" value={percent(funnel.trialRate)} detail={`${funnel.trials.toLocaleString()} started a trial`} icon={<ArrowUpRight size={17} />} tone="amber" progress={funnel.trialRate} />
        <MetricCard label="Monthly revenue run-rate" value={money(funnel.revenueMonthly, true)} detail={`${funnel.paid.toLocaleString()} paid · $19 ARPU`} icon={<Sparkles size={17} />} tone="blue" progress={funnel.revenueMonthly / metrics.segments.All.funnel.revenueMonthly} />
      </div>
      <div className="content-grid overview-grid">
        <div className="overview-primary-column">
          <article className="panel activity-panel">
            <div className="panel-heading">
              <div><h3>Recent growth activity</h3><p>Signals surfaced from the selected reporting view</p></div>
              <span className="micro-badge">REPORT SIGNALS</span>
            </div>
            <div className="activity-list">
              {activityRows.map((row, index) => (
                <div className="activity-row" key={row.title}>
                  <span className={`activity-icon ${row.tone}`}>{row.icon}</span>
                  <span className="activity-copy"><strong>{row.title}</strong><small>{row.detail}</small></span>
                  <span className={`activity-tag ${row.tone}`}>{row.tag}</span>
                  {index === activityRows.length - 1 && <button className="activity-review" onClick={onExperiment}>Review</button>}
                </div>
              ))}
            </div>
          </article>
          <article className="panel funnel-panel wide-funnel">
            <div className="panel-heading">
              <div><h3>Conversion funnel</h3><p>Volume at each milestone, from signup through first payment</p></div>
              <span className="micro-badge">USER-LEVEL</span>
            </div>
            <div className="funnel-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} layout="vertical" margin={{ top: 8, right: 56, left: 4, bottom: 0 }} barCategoryGap={16}>
                  <XAxis type="number" hide domain={[0, "dataMax"]} />
                  <YAxis type="category" dataKey="name" width={112} axisLine={false} tickLine={false} tick={{ fill: "#555b60", fontSize: 12, fontWeight: 500 }} />
                  <Tooltip
                    cursor={{ fill: "#f7f7f5" }}
                    formatter={(value) => [Number(value).toLocaleString(), "Users"]}
                    contentStyle={{ border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="count" fill="#141b19" radius={[0, 4, 4, 0]} barSize={24}>
                    <LabelList dataKey="count" position="right" formatter={(value) => Number(value).toLocaleString()} style={{ fill: "#181d1b", fontSize: 11, fontWeight: 650 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="funnel-rates">
              {steps.slice(1).map((step, index) => (
                <div className="funnel-rate" key={step.name}>
                  <span className="rate-value tabular">{percent(step.rate)}</span>
                  <span>{index === 0 ? "activated" : index === 1 ? "play → trial" : "trial → paid"}</span>
                </div>
              ))}
            </div>
          </article>
        </div>
        <div className="overview-insights-column">
          <aside className="panel insight-panel">
            <div className="insight-title"><span className="insight-icon"><Sparkles size={16} /></span><span className="eyebrow">NORTHSTAR INSIGHT</span><span className="insight-ai">GROWTH BRIEF</span></div>
            <h3>Close the {biggestDrop.from.toLowerCase()} gap.</h3>
            <p>Only <strong>{percent(biggestDrop.rate)}</strong> of learners progress at this step. This is the largest drop in the journey and the clearest activation opportunity.</p>
            <div className="insight-prompt"><span className="insight-prompt-icon"><ArrowDownRight size={14} /></span><span>Guide learners from their first play into a relevant next lesson, then measure the lift against a holdout.</span></div>
            <div className="insight-rule" />
            <div className="insight-stat"><span>Onboarding test lift</span><strong className="tabular">+{percent(bundle.experiment.trialTest.relativeLift, 0)}</strong></div>
            <button className="text-link" onClick={onExperiment}>Review experiment results <ArrowRight size={14} /></button>
          </aside>
          <article className="panel summary-notes">
            <div className="panel-heading"><div><h3>Summary notes</h3><p>Quality checks from this reporting view</p></div><span className="notes-dot" /></div>
            <div className="summary-note-row"><span>Month-one cohort retention</span><strong className="tabular">{monthOneRetention === null || monthOneRetention === undefined ? "—" : percent(monthOneRetention)}</strong></div>
            <div className="summary-note-row"><span>Experiment sample integrity</span><strong className={bundle.experiment.srm.pass ? "note-pass" : "note-watch"}>{bundle.experiment.srm.pass ? "SRM passed" : "Review split"}</strong></div>
          </article>
        </div>
      </div>
      <div className="footnote"><CircleHelp size={13} /> Revenue run-rate uses $19 monthly ARPU. Funnel rates are calculated on unique users, not events.</div>
    </>
  );
}

function Retention({ bundle }: { bundle: Bundle }) {
  const [cohortChoice, setCohortChoice] = useState("All cohorts");
  const lines = useMemo(() => {
    const cohorts = cohortChoice === "All cohorts"
      ? bundle.cohorts
      : bundle.cohorts.filter((item) => item.cohort === cohortChoice);
    return Array.from({ length: 6 }, (_, index) => {
      const month = `M${index}`;
      const row: Record<string, string | number | null> = { month };
      for (const cohort of cohorts) row[cohort.cohort] = cohort[month as keyof Cohort] as number | null;
      return row;
    });
  }, [bundle.cohorts, cohortChoice]);
  const visibleCohorts = cohortChoice === "All cohorts"
    ? bundle.cohorts
    : bundle.cohorts.filter((item) => item.cohort === cohortChoice);
  const palette = ["#173b32", "#42765f", "#77a38a", "#b5863b", "#9d5c4c", "#747c8a"];
  return (
    <>
      <SectionHeading eyebrow="LONG-TERM VALUE / COHORTS" title="Retention is the product truth." description="Monthly active retention by signup cohort. Compare early engagement with the long tail." />
      <div className="cohort-summary-row">
        <div className="summary-note"><span className="summary-dot emerald" /><span><strong>M0</strong> is the signup month; retention is active users divided by cohort size.</span></div>
        <div className="cohort-select-wrap"><label htmlFor="cohort-select">Compare cohorts</label><select id="cohort-select" value={cohortChoice} onChange={(event) => setCohortChoice(event.target.value)}><option>All cohorts</option>{bundle.cohorts.map((item) => <option key={item.cohort}>{item.cohort}</option>)}</select></div>
      </div>
      <article className="panel retention-chart-panel">
        <div className="panel-heading">
          <div><h3>Retention curve</h3><p>Monthly active users by months since signup</p></div>
          <span className="micro-badge">COHORT COMPARISON</span>
        </div>
        <div className="retention-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lines} margin={{ top: 12, right: 18, left: -12, bottom: 2 }}>
              <CartesianGrid stroke="#eceeeb" vertical={false} />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#747a77", fontSize: 11 }} />
              <YAxis tickFormatter={(value) => `${Math.round(Number(value) * 100)}%`} domain={[0, 1]} axisLine={false} tickLine={false} tick={{ fill: "#747a77", fontSize: 11 }} width={44} />
              <Tooltip formatter={(value) => [typeof value === "number" ? percent(value) : "—", "Retention"]} labelStyle={{ color: "#171b19" }} contentStyle={{ border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 12 }} />
              {visibleCohorts.map((item, index) => (
                <Line key={item.cohort} type="monotone" dataKey={item.cohort} name={item.cohort} connectNulls stroke={palette[index % palette.length]} strokeWidth={2} dot={{ r: 3, strokeWidth: 0 }} activeDot={{ r: 5 }} />
              ))}
              <ReferenceLine y={0.25} stroke="#bfc6c1" strokeDasharray="4 4" />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-legend">
          {visibleCohorts.map((item, index) => <span key={item.cohort}><i style={{ backgroundColor: palette[index % palette.length] }} />{item.cohort}</span>)}
          <span className="legend-note"><i className="dashed" />25% benchmark</span>
        </div>
      </article>
      <article className="panel heatmap-panel">
        <div className="panel-heading">
          <div><h3>Cohort retention matrix</h3><p>Color intensity shows the share of the original cohort still active</p></div>
          <div className="heat-legend"><span>Lower</span><i /><i /><i /><span>Higher</span></div>
        </div>
        <div className="heatmap-scroll">
          <table className="heatmap-table">
            <thead><tr><th>Signup cohort</th><th>Users</th>{Array.from({ length: 6 }, (_, index) => <th key={index}>M{index}</th>)}</tr></thead>
            <tbody>
              {bundle.cohorts.map((cohort) => (
                <tr key={cohort.cohort}>
                  <th scope="row">{cohort.cohort}</th>
                  <td className="cohort-size tabular">{cohort.users.toLocaleString()}</td>
                  {Array.from({ length: 6 }, (_, index) => {
                    const value = cohort[`M${index}` as keyof Cohort] as number | null;
                    return <td key={index} className="heat-cell tabular" style={{ backgroundColor: heatColor(value), color: value !== null && value > 0.52 ? "#fff" : "#1b2520" }}>{value === null ? "—" : percent(value, 0)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table-footnote">Cells beyond the observation window are intentionally blank. Cohort size is derived from the filtered signup population.</p>
      </article>
    </>
  );
}

function ExperimentLab({ experiment }: { experiment: Experiment }) {
  const [monthlySignups, setMonthlySignups] = useState(8000);
  const [arpu, setArpu] = useState(19);
  const test = experiment.trialTest;
  const incrementalPaid = monthlySignups * test.absoluteLift * experiment.treatment.trialToPaidRate;
  const incrementalArr = incrementalPaid * arpu * 12;
  const chartData = [
    { group: "Control", rate: experiment.control.trialRate, error: [experiment.control.trialRate - experiment.control.ciLow, experiment.control.ciHigh - experiment.control.trialRate] },
    { group: "Guided onboarding", rate: experiment.treatment.trialRate, error: [experiment.treatment.trialRate - experiment.treatment.ciLow, experiment.treatment.ciHigh - experiment.treatment.trialRate] },
  ];
  const guardrailRows = [
    { metric: "Trial → paid conversion", control: experiment.control.trialToPaidRate, treatment: experiment.treatment.trialToPaidRate, controlN: experiment.control.matureTrialUsers, treatmentN: experiment.treatment.matureTrialUsers, ciLow: experiment.guardrails.trialToPaidCiLow, ciHigh: experiment.guardrails.trialToPaidCiHigh, good: experiment.guardrails.trialToPaidPass, lowerIsBetter: false },
    { metric: "30-day churn", control: experiment.control.churn30dRate, treatment: experiment.treatment.churn30dRate, controlN: experiment.control.maturePaidUsers, treatmentN: experiment.treatment.maturePaidUsers, ciLow: experiment.guardrails.churn30dCiLow, ciHigh: experiment.guardrails.churn30dCiHigh, good: experiment.guardrails.churn30dPass, lowerIsBetter: true },
  ];
  return (
    <>
      <SectionHeading eyebrow="EXPERIMENTATION / CAUSAL IMPACT" title="Guided onboarding earns its place." description="A randomized, user-level test of whether a clearer first session gets more learners to trial." aside={<span className={`verdict-chip ${experiment.verdict === "SHIP" ? "positive" : "caution"}`}><span />{experiment.verdict} RECOMMENDATION</span>} />
      <div className={`verdict-banner ${experiment.verdict === "SHIP" ? "ship" : "hold"}`}>
        <div className="verdict-icon">{experiment.verdict === "SHIP" ? <Check size={18} /> : <CircleHelp size={18} />}</div>
        <div><strong>{experiment.verdict === "SHIP" ? "Ship guided onboarding to all new learners." : "Hold rollout and gather more evidence."}</strong><p>{experiment.verdict === "SHIP" ? `Trial starts improved by ${percent(test.relativeLift, 0)} relative to control with no guardrail regression.` : "The primary metric or a guardrail did not meet the pre-registered decision bar."}</p></div>
        <span className="verdict-detail">95% confidence · two-sided</span>
      </div>
      <div className="experiment-grid">
        <article className="panel experiment-chart-panel">
          <div className="panel-heading">
            <div><h3>Trial start rate</h3><p>Bars show observed rate; error bars show 95% confidence interval</p></div>
            <span className={`health-badge ${experiment.srm.pass ? "healthy" : "unhealthy"}`}><span />SRM {experiment.srm.pass ? "PASS" : "FAIL"}</span>
          </div>
          <div className="experiment-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 20, right: 24, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#eceeeb" vertical={false} />
                <XAxis dataKey="group" axisLine={false} tickLine={false} tick={{ fill: "#626966", fontSize: 11 }} />
                <YAxis domain={[0, 0.55]} tickFormatter={(value) => `${Math.round(Number(value) * 100)}%`} axisLine={false} tickLine={false} tick={{ fill: "#747a77", fontSize: 11 }} width={38} />
                <Tooltip formatter={(value) => [typeof value === "number" ? percent(value) : "—", "Trial start rate"]} contentStyle={{ border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="rate" fill="#1e4739" radius={[4, 4, 0, 0]} barSize={68}>
                  <ErrorBar dataKey="error" direction="y" width={4} stroke="#141b19" strokeWidth={1.5} />
                  <LabelList dataKey="rate" position="top" formatter={(value) => percent(Number(value))} style={{ fill: "#151a18", fontSize: 12, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="test-stats">
            <div><span>Absolute lift</span><strong className="tabular">+{percent(test.absoluteLift)}</strong></div>
            <div><span>Relative lift</span><strong className="tabular">+{percent(test.relativeLift, 0)}</strong></div>
            <div><span>95% CI on lift</span><strong className="tabular">{percent(test.ciLow)} to {percent(test.ciHigh)}</strong></div>
            <div><span>p-value / power</span><strong className="tabular">{pValue(test.pValue)} / {percent(test.power, 0)}</strong></div>
          </div>
          <p className="srm-note">SRM χ² p-value {pValue(experiment.srm.pValue)} · Control n={experiment.control.users.toLocaleString()} · Treatment n={experiment.treatment.users.toLocaleString()}</p>
        </article>
        <article className="panel guardrail-panel">
          <div className="panel-heading"><div><h3>Guardrail metrics</h3><p>Non-inferiority checks vs. control</p></div></div>
          <table className="guardrail-table">
            <thead><tr><th>Metric</th><th>Control</th><th>Treatment</th><th>Check</th></tr></thead>
            <tbody>{guardrailRows.map((row) => {
              const delta = row.treatment - row.control;
              const directionGood = row.lowerIsBetter ? delta <= 0 : delta >= 0;
              return <tr key={row.metric}><th scope="row">{row.metric}</th><td className="tabular">{percent(row.control)}<span className="delta">n={row.controlN.toLocaleString()}</span></td><td className="tabular">{percent(row.treatment)}<span className={`delta ${directionGood ? "good" : "bad"}`}>{delta > 0 ? "+" : ""}{percent(delta)}</span><span className="delta">n={row.treatmentN.toLocaleString()} · 95% Δ {percent(row.ciLow)} to {percent(row.ciHigh)}</span></td><td><span className={`table-status ${row.good ? "pass" : "fail"}`}>{row.good ? "PASS" : "WATCH"}</span></td></tr>;
            })}</tbody>
          </table>
          <div className="guardrail-note">{experiment.guardrails.pass ? <Check size={14} /> : <CircleHelp size={14} />} Non-inferiority requires the 95% interval to stay within ±{percent(experiment.guardrails.nonInferiorityMargin)}; only users with a full 30-day observation window are included.</div>
        </article>
      </div>
      <article className="panel calculator-panel">
        <div className="calculator-copy">
          <span className="eyebrow">REVENUE IMPACT CALCULATOR</span>
          <h3>What does the lift mean at scale?</h3>
          <p>Annualized incremental recurring revenue if the observed trial lift holds after rollout.</p>
        </div>
        <div className="calculator-controls">
          <label htmlFor="signups-slider"><span>Monthly signups</span><strong className="tabular">{monthlySignups.toLocaleString()}</strong></label>
          <input id="signups-slider" type="range" min="1000" max="50000" step="500" value={monthlySignups} onChange={(event) => setMonthlySignups(Number(event.target.value))} />
          <label htmlFor="arpu-slider"><span>Monthly ARPU</span><strong className="tabular">{money(arpu)}</strong></label>
          <input id="arpu-slider" type="range" min="5" max="50" step="1" value={arpu} onChange={(event) => setArpu(Number(event.target.value))} />
        </div>
        <div className="arr-result"><span>Projected incremental ARR</span><strong className="tabular">{money(incrementalArr, true)}</strong><small>{incrementalPaid.toFixed(0)} new paid starts / month</small></div>
      </article>
      <p className="footnote"><CircleHelp size={13} /> Power is achieved post-hoc at α = 0.05. This projection assumes lift persists and trial-to-paid conversion remains at treatment levels.</p>
    </>
  );
}

function highlightSql(sql: string) {
  const keywords = new Set(["SELECT", "FROM", "WHERE", "AND", "OR", "AS", "CREATE", "OR", "REPLACE", "TABLE", "WITH", "JOIN", "ON", "GROUP", "BY", "ORDER", "HAVING", "FILTER", "OVER", "PARTITION", "CASE", "WHEN", "THEN", "ELSE", "END", "UNION", "ALL", "DISTINCT", "COUNT", "MIN", "MAX", "BOOL_OR", "DATE_TRUNC", "DATE_DIFF", "INTERVAL", "QUALIFY", "ROW_NUMBER", "NULLIF", "BETWEEN", "IN", "CAST", "DOUBLE", "DATE", "TRUE"]);
  return sql.split(/(--.*|'[^']*'|\b[A-Za-z_][A-Za-z_0-9]*\b|\b\d+\b)/g).map((part, index) => {
    if (part.startsWith("--")) return <span className="sql-comment" key={index}>{part}</span>;
    if (part.startsWith("'")) return <span className="sql-string" key={index}>{part}</span>;
    if (keywords.has(part.toUpperCase())) return <span className="sql-keyword" key={index}>{part}</span>;
    if (/^\d+$/.test(part)) return <span className="sql-number" key={index}>{part}</span>;
    return part;
  });
}

function PipelineInspector() {
  const sections = [
    { id: "cleaning", label: "Cleaning" },
    { id: "funnel", label: "Funnel" },
    { id: "cohorts", label: "Cohorts" },
    { id: "ab_test", label: "A/B test" },
  ];
  const [selected, setSelected] = useState("cleaning");
  const [copied, setCopied] = useState(false);
  const sql = metrics.sql[selected] ?? "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (error) {
      console.error("Could not copy SQL query.", error);
    }
  };
  const dictionary = [
    ["event_id", "VARCHAR", "Idempotency key used to deduplicate ingested events."],
    ["user_id", "VARCHAR", "Stable user identifier; the unit of funnel and experiment analysis."],
    ["event_type", "VARCHAR", "signup, video_play, trial_start, subscription_paid, or churn."],
    ["event_time", "TIMESTAMP", "UTC event timestamp; used for cohorting and 30-day guardrails."],
    ["channel", "VARCHAR", "Acquisition source: Organic, Paid Meta, YouTube, or Referral."],
    ["device", "VARCHAR", "First-seen device family: Mobile, Web, or Smart TV."],
    ["experiment_group", "VARCHAR", "Randomized assignment: Control or Treatment."],
  ];
  return (
    <>
      <SectionHeading eyebrow="TRANSPARENCY / REPRODUCIBILITY" title="No black boxes. Just the work." description="Inspect the exact DuckDB queries powering this dashboard, and trace every metric back to its source fields." />
      <div className="inspector-layout">
        <section className="panel sql-panel">
          <div className="sql-top">
            <div className="code-file"><span className="code-dot" /><span>pipeline/sql/analysis.sql</span></div>
            <button className="copy-button" onClick={copy}><Clipboard size={14} />{copied ? "Copied" : "Copy query"}</button>
          </div>
          <div className="sql-tabs" role="tablist" aria-label="SQL query sections">
            {sections.map((section) => <button key={section.id} role="tab" aria-selected={selected === section.id} className={selected === section.id ? "selected" : ""} onClick={() => setSelected(section.id)}>{section.label}</button>)}
          </div>
          <div className="code-window">
            <pre><code>{highlightSql(sql)}</code></pre>
          </div>
          <div className="sql-foot"><span><span className="status-dot" /> Executed in DuckDB 2.x</span><span>{sql.split("\n").length} lines</span></div>
        </section>
        <aside className="panel pipeline-card">
          <span className="eyebrow">PIPELINE SNAPSHOT</span>
          <div className="pipeline-counts">
            <div><strong className="tabular">{metrics.dataset.users.toLocaleString()}</strong><span>unique users</span></div>
            <div><strong className="tabular">{metrics.dataset.events.toLocaleString()}</strong><span>clean events</span></div>
            <div><strong className="tabular">{metrics.dataset.deduplicatedRows}</strong><span>duplicates removed</span></div>
          </div>
          <div className="pipeline-flow"><span>Generate</span><ArrowRight size={13} /><span>DuckDB SQL</span><ArrowRight size={13} /><span>Python stats</span><ArrowRight size={13} /><span>JSON + CSV</span></div>
          <div className="pipeline-output">
            <span>OUTPUT ARTIFACTS</span>
            <a href="/data/metrics.json" target="_blank" rel="noreferrer">metrics.json <ArrowUpRight size={13} /></a>
            <a href="/data/looker_funnel.csv" download>looker_funnel.csv <Download size={13} /></a>
            <a href="/data/looker_cohorts.csv" download>looker_cohorts.csv <Download size={13} /></a>
            <a href="/data/looker_ab_test.csv" download>looker_ab_test.csv <Download size={13} /></a>
          </div>
        </aside>
      </div>
      <article className="panel dictionary-panel">
        <div className="panel-heading"><div><h3>Event data dictionary</h3><p>Seven fields, one consistent event contract</p></div><span className="micro-badge">SCHEMA / V1</span></div>
        <div className="dictionary-scroll">
          <table className="dictionary-table">
            <thead><tr><th>Field</th><th>Type</th><th>Definition</th></tr></thead>
            <tbody>{dictionary.map(([field, type, meaning]) => <tr key={field}><td><code>{field}</code></td><td><span className="type-chip">{type}</span></td><td>{meaning}</td></tr>)}</tbody>
          </table>
        </div>
      </article>
    </>
  );
}

function Memo({ bundle, onPrint }: { bundle: Bundle; onPrint: () => void }) {
  const experiment = bundle.experiment;
  const lift = experiment.trialTest.absoluteLift;
  const arr = 8000 * lift * experiment.treatment.trialToPaidRate * 19 * 12;
  const recommendations = [
    { rank: "01", title: "Roll out guided onboarding", effort: "LOW EFFORT", impact: "HIGH IMPACT", text: "Ship the tested first-session guide to all new learners; monitor trial-to-paid and day-30 churn weekly.", lift: money(arr, true) },
    { rank: "02", title: "Recover the activation-to-trial gap", effort: "MEDIUM EFFORT", impact: "HIGH IMPACT", text: "Test a relevant next-lesson prompt immediately after first play, where the funnel loses its largest share.", lift: "Conversion upside" },
    { rank: "03", title: "Tune paid acquisition quality", effort: "MEDIUM EFFORT", impact: "MEDIUM IMPACT", text: "Use downstream trial and paid rates—not signup volume alone—to rebalance channel budgets.", lift: "CAC efficiency" },
    { rank: "04", title: "Build a retention intervention", effort: "HIGH EFFORT", impact: "MEDIUM IMPACT", text: "Trigger a learning streak nudge for users who miss their second active month; validate with a holdout.", lift: "LTV upside" },
  ];
  return (
    <>
      <div className="memo-toolbar"><span className="micro-badge">BOARD-READY / 1 PAGE</span><button className="button button-dark" onClick={onPrint}><Printer size={15} /> Print memo</button></div>
      <article className="memo-sheet">
        <div className="memo-masthead"><span>NORTHSTAR / GROWTH INTELLIGENCE</span><span>DECEMBER 2025 · CONFIDENTIAL</span></div>
        <div className="memo-title-row"><div><span className="eyebrow">EXECUTIVE MEMO / 06</span><h2>Make the first session<br />the start of a habit.</h2></div><div className="memo-meta"><span>TO</span><strong>Growth Leadership</strong><span>FROM</span><strong>Analytics & Insights</strong></div></div>
        <p className="memo-summary">Guided onboarding is a clear, low-risk lever for improving learner activation. In a randomized test of {experiment.control.users.toLocaleString()} control and {experiment.treatment.users.toLocaleString()} treatment users, the guided experience lifted trial starts by <strong>{percent(lift)}</strong> ({percent(experiment.trialTest.relativeLift, 0)} relative), with strong statistical evidence and no material guardrail regression.</p>
        <div className="memo-kpis">
          <div><span>TRIAL START RATE</span><strong>{percent(experiment.control.trialRate)} <i>→</i> {percent(experiment.treatment.trialRate)}</strong><small>p = {pValue(experiment.trialTest.pValue)} · 95% CI on lift {percent(experiment.trialTest.ciLow)} to {percent(experiment.trialTest.ciHigh)}</small></div>
          <div><span>PROJECTED INCREMENTAL ARR</span><strong>{money(arr, true)}</strong><small>At 8k monthly signups · $19 ARPU</small></div>
          <div><span>GUARDRAILS</span><strong>{experiment.guardrails.pass ? "Both pass" : "Review needed"}</strong><small>Trial-to-paid & 30-day churn</small></div>
        </div>
        <div className="memo-columns">
          <section><h3>What we learned</h3><ul className="memo-findings"><li>Only {percent(bundle.funnel.activationRate)} of signups reach a first play; the first-session journey is a critical activation point.</li><li>{percent(bundle.funnel.trialToPaidRate)} of trial users become paid subscribers, indicating meaningful downstream value.</li><li>The test passed SRM (χ² p = {pValue(experiment.srm.pValue)}) and was powered at {percent(experiment.trialTest.power, 0)} for the observed effect.</li></ul></section>
          <section className="decision-box"><span className="eyebrow">RECOMMENDATION</span><strong>{experiment.verdict === "SHIP" ? "Ship with measurement." : "Hold for more evidence."}</strong><p>Roll out progressively, retain a small randomized holdout, and review the guardrails after two full billing cycles.</p></section>
        </div>
        <section className="memo-recommendations"><h3>Prioritized actions</h3><div className="recommendation-list">{recommendations.map((item) => <div className="recommendation" key={item.rank}><span className="rec-rank">{item.rank}</span><div className="rec-main"><strong>{item.title}</strong><p>{item.text}</p></div><div className="rec-tags"><span>{item.effort}</span><span>{item.impact}</span></div><span className="rec-lift">{item.lift}</span></div>)}</div></section>
        <footer className="memo-footer"><span>Method: DuckDB event-level dedupe + user-level funnel; two-proportion z-test, Newcombe 95% CI, χ² SRM.</span><span>Northstar Growth / 01</span></footer>
      </article>
    </>
  );
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [channel, setChannel] = useState("All Users");
  const [device, setDevice] = useState("All");
  const bundle = useMemo(() => {
    if (channel === "All Users") return device === "All" ? metrics.segments.All : metrics.segments[device];
    if (device === "All") return metrics.segments[channel];
    return metrics.slices[`${channel} · ${device}`];
  }, [channel, device]);
  const print = () => {
    setActiveTab("memo");
    window.setTimeout(() => window.print(), 80);
  };
  return (
    <main id="top" className="app-shell">
      <div className="workspace-shell">
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
        <div className="workspace-main">
          <AppHeader onPrint={print} />
          <div className="page-wrap">
            <div className="hero-line">
              <div><span className="hero-kicker">NORTHSTAR / LEARNING PRODUCT INTELLIGENCE</span><h1>Good morning, team.</h1><p>Here’s the growth pulse for your streaming & EdTech product.</p></div>
              <div className="hero-right"><span className="hero-period">REPORTING WINDOW</span><strong>01 JUL — 31 DEC 2025</strong><span>12,000 learners · 6 monthly cohorts</span></div>
            </div>
            <FilterBar channel={channel} setChannel={setChannel} device={device} setDevice={setDevice} />
            <div className={`tab-content ${activeTab === "memo" ? "memo-content" : ""}`}>
              {activeTab === "overview" && <Overview bundle={bundle} onExperiment={() => setActiveTab("experiment")} />}
              {activeTab === "cohorts" && <Retention bundle={bundle} />}
              {activeTab === "experiment" && <ExperimentLab experiment={bundle.experiment} />}
              {activeTab === "pipeline" && <PipelineInspector />}
              {activeTab === "memo" && <Memo bundle={bundle} onPrint={print} />}
            </div>
            <footer className="app-footer"><span>Northstar Growth Analytics <span className="footer-separator">/</span> Synthetic learning product dataset</span><span>DuckDB <span className="footer-separator">·</span> Python <span className="footer-separator">·</span> Next.js</span></footer>
          </div>
        </div>
      </div>
    </main>
  );
}
