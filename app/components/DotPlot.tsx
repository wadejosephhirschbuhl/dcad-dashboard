"use client";

interface HistoryPoint {
  value: number;
  date: string;
  dayRank: number;
}

interface MetricData {
  today: number;
  average: number;
  quantile: string;
  color: string;
  history: HistoryPoint[];
}

interface AthleteData {
  athleteId: string;
  name: string;
  shortName: string;
  position: string;
  jersey: string;
  metrics: Record<string, MetricData>;
}

interface DotPlotProps {
  athletes: AthleteData[];
  metricKey: string;
  metricLabel: string;
  positionAverage: number;
  position: string;
}

export default function DotPlot({
  athletes,
  metricKey,
  metricLabel,
  positionAverage,
  position,
}: DotPlotProps) {
  if (athletes.length === 0) return null;

  const ROW_HEIGHT = 48;
  const LEFT_MARGIN = 140;
  const RIGHT_MARGIN = 30;
  const TOP_MARGIN = 45;
  const BOTTOM_MARGIN = 15;
  const WIDTH = 520;
  const CHART_WIDTH = WIDTH - LEFT_MARGIN - RIGHT_MARGIN;
  const HEIGHT = TOP_MARGIN + athletes.length * ROW_HEIGHT + BOTTOM_MARGIN;

  // Find the max value across all athletes for this metric
  let maxVal = 0;
  athletes.forEach((a) => {
    const m = a.metrics[metricKey];
    if (!m) return;
    if (m.today > maxVal) maxVal = m.today;
    if (m.average > maxVal) maxVal = m.average;
    m.history.forEach((h) => {
      if (h.value > maxVal) maxVal = h.value;
    });
  });
  if (positionAverage > maxVal) maxVal = positionAverage;
  maxVal = maxVal * 1.2;
  if (maxVal === 0) maxVal = 1;

  const xScale = (val: number) => LEFT_MARGIN + (val / maxVal) * CHART_WIDTH;
  const yScale = (index: number) => TOP_MARGIN + index * ROW_HEIGHT + ROW_HEIGHT / 2;

  const formatValue = (val: number): string => {
    if (val === 0) return "";
    if (val < 1) return val.toFixed(2).replace(/^0/, "");
    if (val >= 1000) return Math.round(val).toLocaleString();
    if (val >= 100) return Math.round(val).toString();
    return val.toFixed(1);
  };

  return (
    <div className="bg-gray-850 rounded-lg border border-gray-700 p-3">
      {/* Title */}
      <div className="flex items-center gap-2 mb-1 px-1">
        <h3 className="text-sm font-bold text-white">
          {position !== "all" ? `${position}: ` : ""}{metricLabel}
        </h3>
      </div>

      <svg
        width="100%"
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMinYMin meet"
        className="overflow-visible"
      >
        {/* Background alternating rows */}
        {athletes.map((_, i) => (
          <rect
            key={`bg-${i}`}
            x={0}
            y={TOP_MARGIN + i * ROW_HEIGHT}
            width={WIDTH}
            height={ROW_HEIGHT}
            fill={i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.02)"}
          />
        ))}

        {/* Position average vertical line */}
        {positionAverage > 0 && (
          <>
            <line
              x1={xScale(positionAverage)}
              y1={TOP_MARGIN - 2}
              x2={xScale(positionAverage)}
              y2={HEIGHT - BOTTOM_MARGIN}
              stroke="#16a34a"
              strokeWidth={1.5}
              strokeDasharray="6,4"
            />
            <text
              x={xScale(positionAverage)}
              y={TOP_MARGIN - 8}
              fill="#16a34a"
              fontSize={11}
              fontWeight="bold"
              textAnchor="middle"
            >
              {formatValue(positionAverage)}
            </text>
          </>
        )}

        {/* Horizontal grid lines per row */}
        {athletes.map((_, i) => (
          <line
            key={`grid-${i}`}
            x1={LEFT_MARGIN}
            y1={yScale(i)}
            x2={WIDTH - RIGHT_MARGIN}
            y2={yScale(i)}
            stroke="#374151"
            strokeWidth={0.5}
          />
        ))}

        {/* Each athlete row */}
        {athletes.map((athlete, i) => {
          const m = athlete.metrics[metricKey];
          if (!m) return null;

          const y = yScale(i);

          return (
            <g key={athlete.athleteId}>
              {/* Name label */}
              <text
                x={LEFT_MARGIN - 10}
                y={y + 4}
                fill="#e5e7eb"
                fontSize={12}
                fontWeight="normal"
                textAnchor="end"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {athlete.shortName}
              </text>

              {/* Historical dots — older (day_rank > 4): lighter, smaller */}
              {m.history
                .filter((h) => h.dayRank > 4 && h.value > 0)
                .map((h, j) => (
                  <circle
                    key={`old-${j}`}
                    cx={xScale(h.value)}
                    cy={y}
                    r={3.5}
                    fill="#9ca3af"
                    opacity={0.3}
                  />
                ))}

              {/* Historical dots — recent 3 days (day_rank 2-4): darker, medium */}
              {m.history
                .filter((h) => h.dayRank > 1 && h.dayRank <= 4 && h.value > 0)
                .map((h, j) => (
                  <circle
                    key={`recent-${j}`}
                    cx={xScale(h.value)}
                    cy={y}
                    r={4}
                    fill="#9ca3af"
                    opacity={0.65}
                  />
                ))}

              {/* Individual average — black tick mark */}
              {m.average > 0 && (
                <line
                  x1={xScale(m.average)}
                  y1={y - 12}
                  x2={xScale(m.average)}
                  y2={y + 12}
                  stroke="#ffffff"
                  strokeWidth={2.5}
                />
              )}

              {/* Today's value — large colored circle with number inside */}
              {m.today > 0 && (
                <>
                  <circle
                    cx={xScale(m.today)}
                    cy={y}
                    r={16}
                    fill={m.color}
                    stroke="#1f2937"
                    strokeWidth={1.5}
                  />
                  <text
                    x={xScale(m.today)}
                    y={y + 4}
                    fill="#000000"
                    fontSize={10}
                    fontWeight="bold"
                    textAnchor="middle"
                    fontFamily="system-ui, -apple-system, sans-serif"
                  >
                    {formatValue(m.today)}
                  </text>
                </>
              )}

              {/* Zero value indicator */}
              {m.today === 0 && m.history.every((h) => h.value === 0) && (
                <circle
                  cx={LEFT_MARGIN + 10}
                  cy={y}
                  r={5}
                  fill="#1f2937"
                  stroke="#4b5563"
                  strokeWidth={1}
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}