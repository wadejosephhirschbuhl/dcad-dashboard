"use client";

import { useEffect, useState } from "react";

interface Period {
  period_name: string;
  start_time_h: string | null;
  avg_player_load: number;
  avg_pl_per_min: number;
  avg_distance: number;
  avg_hsr: number;
  athlete_count: number;
}

interface PeriodBreakdownProps {
  teamName: string;
  date: string;
  sportType: string;
}

const PALETTE: Record<string, string> = {
  "1": "#678FFE",
  "2": "#B8CBFF",
  "3": "#FFFFEE",
  "4": "#FEE2B8",
  "5": "#FDB953",
};

function assignQuantile(value: number, values: number[]): string {
  if (values.length === 0 || value === 0) return "3";
  const sorted = [...values].filter((v) => v > 0).sort((a, b) => a - b);
  if (sorted.length < 2) return "3";
  const qs = [
    sorted[0],
    sorted[Math.floor(sorted.length * 0.1)],
    sorted[Math.floor(sorted.length * 0.25)],
    sorted[Math.floor(sorted.length * 0.75)],
    sorted[Math.floor(sorted.length * 0.9)],
    sorted[sorted.length - 1],
  ];
  if (value <= qs[1]) return "1";
  if (value <= qs[2]) return "2";
  if (value <= qs[3]) return "3";
  if (value <= qs[4]) return "4";
  return "5";
}

function formatVal(v: number | string, decimals = 1): string {
  const n = Number(v);
  if (!n || isNaN(n)) return "0";
  if (n >= 1000) return Math.round(n).toLocaleString();
  return n.toFixed(decimals);
}

// Periods to exclude from team view (position-specific warmups etc.)
const EXCLUDE_PERIODS = ["GOALIE ICE", "Pre Practice", "Post Practice"];

export default function PeriodBreakdown({
  teamName,
  date,
  sportType,
}: PeriodBreakdownProps) {
  const [allPeriods, setAllPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [sortBy, setSortBy] = useState<"order" | "pl" | "ppm">("order");

  useEffect(() => {
    if (!date) return;
    setLoading(true);
    setError("");

    fetch(
      `/api/catapult/periods?team=${encodeURIComponent(teamName)}&date=${date}`
    )
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setAllPeriods(data.periods || []);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to load period data");
        setLoading(false);
      });
  }, [teamName, date]);

  if (loading)
    return (
      <p className="text-gray-400 text-sm">Loading period breakdown...</p>
    );
  if (error) return <p className="text-red-400 text-sm">{error}</p>;
  if (allPeriods.length === 0)
    return (
      <p className="text-gray-400 text-sm">
        No period data available for this date.
      </p>
    );

  // Filter and sort
  const periods = allPeriods
    .filter((p) => showAll || !EXCLUDE_PERIODS.includes(p.period_name))
    .sort((a, b) => {
      if (sortBy === "pl")
        return Number(b.avg_player_load) - Number(a.avg_player_load);
      if (sortBy === "ppm")
        return Number(b.avg_pl_per_min) - Number(a.avg_pl_per_min);
      return 0; // keep original order
    });

  const isField = sportType === "field";

  const plValues = periods
    .map((p) => Number(p.avg_player_load) || 0)
    .filter((v) => v > 0);
  const ppmValues = periods
    .map((p) => Number(p.avg_pl_per_min) || 0)
    .filter((v) => v > 0);
  const distValues = periods
    .map((p) => Number(p.avg_distance) || 0)
    .filter((v) => v > 0);
  const hsrValues = periods
    .map((p) => Number(p.avg_hsr) || 0)
    .filter((v) => v > 0);

  const maxPL = Math.max(...plValues, 1);
  const maxDist = Math.max(...distValues, 1);

  return (
    <div>
      {/* Controls */}
      <div className="flex items-center gap-4 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400">Sort:</span>
          <div className="flex gap-1">
            {(["order", "pl", "ppm"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSortBy(s)}
                className={`px-2 py-1 rounded text-xs transition-colors ${
                  sortBy === s
                    ? "bg-green-700 text-white"
                    : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                }`}
              >
                {s === "order" ? "Time" : s === "pl" ? "Player Load" : "PL/Min"}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => setShowAll(!showAll)}
          className={`px-2 py-1 rounded text-xs transition-colors ${
            showAll
              ? "bg-blue-700 text-white"
              : "bg-gray-700 text-gray-300 hover:bg-gray-600"
          }`}
        >
          {showAll ? "Hide warmup/cooldown" : "Show all periods"}
        </button>

        <span className="text-xs text-gray-500">
          {periods.length} periods
        </span>
      </div>

      {/* Chart: Player Load vs PL/Min */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-3">
          <h4 className="text-sm font-bold text-white">
            Player Load v. PL/Min
          </h4>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="flex items-center gap-1">
              <div className="w-3 h-2 rounded-sm bg-gray-500 inline-block"></div>
              Bar = Player Load
            </span>
            <span className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-gray-300 inline-block"></div>
              Circle = PL/Min
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div
            className="flex gap-3 items-end pb-10 pt-2 px-2"
            style={{ minWidth: `${periods.length * 72}px` }}
          >
            {periods.map((p, i) => {
              const pl = Number(p.avg_player_load) || 0;
              const ppm = Number(p.avg_pl_per_min) || 0;
              const barHeight =
                maxPL > 0 ? Math.max((pl / maxPL) * 140, pl > 0 ? 4 : 0) : 0;
              const plColor = PALETTE[assignQuantile(pl, plValues)];
              const ppmColor = PALETTE[assignQuantile(ppm, ppmValues)];

              return (
                <div
                  key={i}
                  className="flex flex-col items-center gap-1 flex-shrink-0"
                  style={{ width: "60px" }}
                >
                  {/* PL/Min circle */}
                  <div
                    className="w-10 h-10 rounded-full border border-gray-600 flex items-center justify-center text-xs font-bold"
                    style={{
                      backgroundColor: ppmColor,
                      color: "#1a1a1a",
                      flexShrink: 0,
                    }}
                    title={`PL/Min: ${formatVal(ppm)}`}
                  >
                    {formatVal(ppm)}
                  </div>

                  {/* Bar area */}
                  <div
                    className="flex flex-col items-center justify-end w-full"
                    style={{ height: "140px" }}
                  >
                    <span className="text-xs text-gray-300 font-medium mb-1 text-center">
                      {pl > 0 ? formatVal(pl) : ""}
                    </span>
                    <div
                      className="w-10 rounded-t"
                      style={{
                        height: `${barHeight}px`,
                        backgroundColor: plColor,
                        minHeight: pl > 0 ? "4px" : "0px",
                      }}
                    ></div>
                  </div>

                  {/* Period name */}
                  <div
                    className="text-xs text-gray-400 text-center leading-tight w-full overflow-hidden"
                    style={{
                      maxHeight: "2.5rem",
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                    title={p.period_name}
                  >
                    {p.period_name}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Color key */}
        <div className="flex gap-3 mt-1">
          {Object.entries(PALETTE).map(([key, color]) => {
            const labels: Record<string, string> = {
              "1": "V.Low",
              "2": "Low",
              "3": "Mod",
              "4": "High",
              "5": "V.High",
            };
            return (
              <div key={key} className="flex items-center gap-1">
                <div
                  className="w-3 h-3 rounded-sm"
                  style={{ backgroundColor: color }}
                ></div>
                <span className="text-xs text-gray-500">{labels[key]}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chart 2: Distance vs HSR (field sports only) */}
      {isField && distValues.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-3">
            <h4 className="text-sm font-bold text-white">Distance v. HSR</h4>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span>Bar = Distance (m)</span>
              <span>Circle = HSR (m)</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div
              className="flex gap-3 items-end pb-10 pt-2 px-2"
              style={{ minWidth: `${periods.length * 72}px` }}
            >
              {periods.map((p, i) => {
                const dist = Number(p.avg_distance) || 0;
                const hsr = Number(p.avg_hsr) || 0;
                const barHeight =
                  maxDist > 0
                    ? Math.max((dist / maxDist) * 140, dist > 0 ? 4 : 0)
                    : 0;
                const distColor = PALETTE[assignQuantile(dist, distValues)];
                const hsrColor = PALETTE[assignQuantile(hsr, hsrValues)];

                return (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-1 flex-shrink-0"
                    style={{ width: "60px" }}
                  >
                    <div
                      className="w-10 h-10 rounded-full border border-gray-600 flex items-center justify-center text-xs font-bold"
                      style={{ backgroundColor: hsrColor, color: "#1a1a1a" }}
                      title={`HSR: ${formatVal(hsr)}`}
                    >
                      {formatVal(hsr)}
                    </div>
                    <div
                      className="flex flex-col items-center justify-end w-full"
                      style={{ height: "140px" }}
                    >
                      <span className="text-xs text-gray-300 font-medium mb-1">
                        {dist > 0 ? formatVal(dist, 0) : ""}
                      </span>
                      <div
                        className="w-10 rounded-t"
                        style={{
                          height: `${barHeight}px`,
                          backgroundColor: distColor,
                          minHeight: dist > 0 ? "4px" : "0px",
                        }}
                      ></div>
                    </div>
                    <div
                      className="text-xs text-gray-400 text-center leading-tight w-full"
                      style={{ maxHeight: "2.5rem", overflow: "hidden" }}
                      title={p.period_name}
                    >
                      {p.period_name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Period Details Table */}
      <div className="mt-2">
        <h4 className="text-sm font-bold text-white mb-2">Period Details</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-700">
                <th
                  className="text-left py-2 px-3 text-gray-400 cursor-pointer hover:text-white"
                  onClick={() => setSortBy("order")}
                >
                  Period {sortBy === "order" && "↑"}
                </th>
                <th
                  className="text-right py-2 px-3 text-gray-400 cursor-pointer hover:text-white"
                  onClick={() => setSortBy("pl")}
                >
                  Player Load {sortBy === "pl" && "↓"}
                </th>
                <th
                  className="text-right py-2 px-3 text-gray-400 cursor-pointer hover:text-white"
                  onClick={() => setSortBy("ppm")}
                >
                  PL/Min {sortBy === "ppm" && "↓"}
                </th>
                {isField && (
                  <th className="text-right py-2 px-3 text-gray-400">
                    Distance (m)
                  </th>
                )}
                {isField && (
                  <th className="text-right py-2 px-3 text-gray-400">
                    HSR (m)
                  </th>
                )}
                <th className="text-right py-2 px-3 text-gray-400">
                  Athletes
                </th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p, i) => {
                const pl = Number(p.avg_player_load) || 0;
                const ppm = Number(p.avg_pl_per_min) || 0;
                const plColor = PALETTE[assignQuantile(pl, plValues)];
                const ppmColor = PALETTE[assignQuantile(ppm, ppmValues)];

                return (
                  <tr
                    key={i}
                    className={`border-b border-gray-700/50 hover:bg-gray-700/20 ${
                      i % 2 === 0 ? "" : "bg-white/[0.02]"
                    }`}
                  >
                    <td className="py-2 px-3 text-gray-200 font-medium">
                      {p.period_name}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <span
                        className="inline-block px-2 py-0.5 rounded text-gray-900 font-bold text-xs"
                        style={{ backgroundColor: plColor }}
                      >
                        {formatVal(pl)}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <span
                        className="inline-block px-2 py-0.5 rounded text-gray-900 font-bold text-xs"
                        style={{ backgroundColor: ppmColor }}
                      >
                        {formatVal(ppm, 2)}
                      </span>
                    </td>
                    {isField && (
                      <td className="py-2 px-3 text-right text-gray-300">
                        {formatVal(Number(p.avg_distance), 0)}
                      </td>
                    )}
                    {isField && (
                      <td className="py-2 px-3 text-right text-gray-300">
                        {formatVal(Number(p.avg_hsr), 0)}
                      </td>
                    )}
                    <td className="py-2 px-3 text-right text-gray-400">
                      {p.athlete_count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}