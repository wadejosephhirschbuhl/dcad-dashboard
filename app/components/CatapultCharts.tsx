"use client";

import { useEffect, useState } from "react";
import DotPlot from "./DotPlot";
import PeriodBreakdown from "./PeriodBreakdown";

interface CatapultChartsProps {
  teamName: string;
  startDate: string;
  endDate: string;
}

export default function CatapultCharts({
  teamName,
  startDate,
  endDate,
}: CatapultChartsProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPosition, setSelectedPosition] = useState<string>("all");

  useEffect(() => {
    setLoading(true);
    setError("");

    fetch(
      `/api/catapult/charts?team=${encodeURIComponent(teamName)}&start=${startDate}&end=${endDate}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          setError(d.error);
        } else {
          setData(d);
          if (d.positions?.length > 0) {
            setSelectedPosition(d.positions[0]);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to load chart data");
        setLoading(false);
      });
  }, [teamName, startDate, endDate]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-gray-400">Loading charts...</div>
      </div>
    );
  }
  if (error) return <p className="text-red-400 py-4">{error}</p>;
  if (!data || !data.dotPlotData || data.dotPlotData.length === 0) {
    return (
      <p className="text-gray-400 py-4">
        No data available for this date range.
      </p>
    );
  }

  const {
    metrics,
    positions,
    dotPlotData,
    positionAverages,
    lookbackData,
    weekLookbackData,
    weekDates,
    palette,
  } = data;

  const posAthletes =
    selectedPosition === "all"
      ? dotPlotData
      : dotPlotData.filter((a: any) => a.position === selectedPosition);

  const posAvgs = positionAverages[selectedPosition] || {};

  return (
    <div>
      {/* Legend */}
      <div className="flex items-center gap-5 mb-5 flex-wrap bg-gray-900/50 rounded-lg px-4 py-3">
        <div className="flex items-center gap-1.5">
          <svg width="20" height="2">
            <line
              x1="0"
              y1="1"
              x2="20"
              y2="1"
              stroke="#16a34a"
              strokeWidth="2"
              strokeDasharray="4,3"
            />
          </svg>
          <span className="text-xs text-gray-400">Pos. Avg</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-gray-400 opacity-60"></div>
          <span className="text-xs text-gray-400">Recent 3 days</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-gray-400 opacity-30"></div>
          <span className="text-xs text-gray-400">Older</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-0.5 h-5 bg-white rounded"></div>
          <span className="text-xs text-gray-400">Indv. Avg</span>
        </div>
        <div className="h-4 w-px bg-gray-600"></div>
        {Object.entries(palette).map(([key, color]) => {
          const labels: Record<string, string> = {
            "1": "V.Low",
            "2": "Low",
            "3": "Mod",
            "4": "High",
            "5": "V.High",
          };
          return (
            <div key={key} className="flex items-center gap-1.5">
              <div
                className="w-4 h-4 rounded-sm border border-gray-600"
                style={{ backgroundColor: color as string }}
              ></div>
              <span className="text-xs text-gray-400">{labels[key]}</span>
            </div>
          );
        })}
      </div>

      {/* Position selector */}
      <div className="flex gap-2 mb-5">
        {positions.map((pos: string) => (
          <button
            key={pos}
            onClick={() => setSelectedPosition(pos)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              selectedPosition === pos
                ? "bg-green-700 text-white shadow-lg"
                : "bg-gray-700 text-gray-300 hover:bg-gray-600"
            }`}
          >
            {pos}
          </button>
        ))}
      </div>

      {/* Lookback bar chart */}
      {lookbackData.length > 0 && (
        <div className="bg-gray-900/50 rounded-lg border border-gray-700 p-5 mb-5">
          <h3 className="text-sm font-bold text-white mb-4">
            Team Averages — Lookback
          </h3>
          <div className="flex gap-0.5 items-end h-36">
            {lookbackData.map((day: any, i: number) => {
              const primaryMetric = metrics[0]?.key;
              const val = Number(day[primaryMetric]) || 0;
              const maxLookback = Math.max(
                ...lookbackData.map((d: any) => Number(d[primaryMetric]) || 0)
              );
              const heightPct =
                maxLookback > 0 ? (val / maxLookback) * 100 : 0;
              const color = day[primaryMetric + "_color"] || "#6b7280";

              return (
                <div
                  key={i}
                  className="flex-1 flex flex-col items-center gap-1 min-w-0"
                >
                  <span className="text-xs text-gray-300 font-medium truncate">
                    {val > 0 ? formatLookback(val) : ""}
                  </span>
                                <div className="w-full flex flex-col justify-end" style={{ height: "80px" }}>
                <div
                  className="w-full rounded-t transition-all"
                  style={{
                    height: `${Math.max(heightPct, val > 0 ? 3 : 0)}%`,
                    backgroundColor: color,
                    minWidth: "8px",
                  }}
                ></div>
              </div>
                  <span className="text-xs text-gray-500 -rotate-45 origin-top-left whitespace-nowrap">
                    {formatDateLabel(day.date)}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-gray-500 mt-3">
            {metrics[0]?.label} — Team Average
          </p>
        </div>
      )}

      {/* Week lookback dot grid */}
      {weekLookbackData.length > 0 && weekDates.length > 0 && (
        <div className="bg-gray-900/50 rounded-lg border border-gray-700 p-5 mb-5">
          <h3 className="text-sm font-bold text-white mb-4">
            {selectedPosition}: Week Lookback — {metrics[0]?.label}
          </h3>
          <div className="overflow-x-auto">
            <table className="text-sm w-full">
              <thead>
                <tr>
                  <th className="text-left text-gray-400 pr-6 py-2 font-medium">
                    Athlete
                  </th>
                  {weekDates.map((d: string) => (
                    <th
                      key={d}
                      className="text-center text-gray-400 px-3 py-2 font-medium"
                    >
                      {formatDateLabel(d)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weekLookbackData
                  .filter(
                    (a: any) =>
                      selectedPosition === "all" ||
                      a.position === selectedPosition
                  )
                  .map((athlete: any, i: number) => (
                    <tr
                      key={i}
                      className={i % 2 === 0 ? "" : "bg-white/[0.02]"}
                    >
                      <td className="text-gray-300 pr-6 py-2 whitespace-nowrap font-medium">
                        {athlete.name}
                      </td>
                      {weekDates.map((d: string) => {
                        const color =
                          athlete.days[d]?.[metrics[0]?.key] || "#000000";
                        const isBlack = color === "#000000";
                        return (
                          <td key={d} className="text-center px-3 py-2">
                            <div
                              className={`w-6 h-6 rounded-full mx-auto ${
                                isBlack
                                  ? "border border-gray-600"
                                  : "border border-gray-800"
                              }`}
                              style={{ backgroundColor: color }}
                              title={`${athlete.name} — ${d}`}
                            ></div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dot plots — responsive grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-4">
        {metrics.map((metric: any) => (
          <DotPlot
            key={metric.key}
            athletes={posAthletes}
            metricKey={metric.key}
            metricLabel={metric.label}
            positionAverage={posAvgs[metric.key] || 0}
            position={selectedPosition}
          />
        ))}
      </div>

      {/* Period Breakdown */}
      {data.latestDate && (
        <div className="bg-gray-900/50 rounded-lg border border-gray-700 p-5 mt-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white">
              Period Breakdown — {formatDateLabel(data.latestDate)}
            </h3>
            <span className="text-xs text-gray-500">Most recent session</span>
          </div>
          <PeriodBreakdown
            teamName={teamName}
            date={data.latestDate}
            sportType={data.sportType}
          />
        </div>
      )}
    </div>
  );
}

function formatLookback(val: number): string {
  if (val >= 1000) return Math.round(val).toLocaleString();
  if (val >= 100) return Math.round(val).toString();
  if (val < 1) return val.toFixed(2);
  return val.toFixed(1);
}

function formatDateLabel(dateStr: string): string {
  const parts = dateStr.match(/(\d+)\/(\d+)\/(\d+)/);
  if (!parts) return dateStr;
  return `${parts[1]}/${parts[2]}`;
}