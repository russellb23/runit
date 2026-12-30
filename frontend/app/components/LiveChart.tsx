import type { AppModel } from "../hooks/useRelayOps";

/** Returns the render helper "liveChart" bound to the application model. */
export function makeLiveChart(m: AppModel) {
  const {
    analytics,
    applySummaryFilter,
    chartGeometry,
    chartPoints,
    livePaused,
    setLivePaused,
    summaryFilter,
    totalIncidents,
  } = m;
  const liveChart = () => (
    <article className="chart-card landing-chart">
      <div className="chart-heading">
        <div>
          <strong>Total relays</strong>
          <small>
            {analytics?.total ?? totalIncidents} relays in this tenant ·{" "}
            {chartPoints.length
              ? `last sample ${new Date(chartPoints[chartPoints.length - 1].at).toLocaleTimeString()}`
              : "waiting for first sample…"}
          </small>
        </div>
        <div className="chart-actions">
          <button
            type="button"
            className={`live-mark live-toggle ${livePaused ? "paused" : ""}`}
            aria-pressed={livePaused}
            title={livePaused ? "Live updates are paused. Click to resume." : "Click to pause live updates"}
            onClick={() => setLivePaused((v) => !v)}
          >
            <i /> {livePaused ? "PAUSED" : "LIVE · 10s"}
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={summaryFilter === "total"}
            onClick={() => applySummaryFilter("total")}
          >
            View all relays
          </button>
        </div>
      </div>
      <div className="chart-scroll">
        <svg
          className="incident-chart"
          viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
          role="img"
          aria-label="Total relays sampled every ten seconds"
        >
          <line
            x1={chartGeometry.pad}
            y1={chartGeometry.height - chartGeometry.pad}
            x2={chartGeometry.width - chartGeometry.pad}
            y2={chartGeometry.height - chartGeometry.pad}
            className="chart-axis"
          />
          <line
            x1={chartGeometry.pad}
            y1={chartGeometry.pad}
            x2={chartGeometry.pad}
            y2={chartGeometry.height - chartGeometry.pad}
            className="chart-axis"
          />
          <text x="4" y={chartGeometry.pad + 4} className="chart-label">
            {chartGeometry.max}
          </text>
          <text x="13" y={chartGeometry.height - chartGeometry.pad} className="chart-label">
            0
          </text>
          {chartGeometry.coords.length > 1 && <path d={chartGeometry.path} className="chart-line" />}
          {chartGeometry.coords.map((pt, i) => (
            <circle key={`${chartPoints[i].at}-${i}`} cx={pt.x} cy={pt.y} r="3.5" className="chart-dot">
              <title>
                {new Date(chartPoints[i].at).toLocaleTimeString()}: {chartPoints[i].total} relays
              </title>
            </circle>
          ))}
        </svg>
      </div>
      <div className="chart-foot">
        <span>Older</span>
        <span>Each point is a 10-second total snapshot · showing up to 10 minutes</span>
        <span>Now</span>
      </div>
    </article>
  );
  return liveChart;
}
