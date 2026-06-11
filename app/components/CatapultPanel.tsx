"use client";

import { useState, useEffect } from "react";

interface Athlete {
  id: string;
  first_name: string;
  last_name: string;
  jersey: string;
  position_name: string;
}

interface Statistic {
  athlete_id: string;
  date: string;
  period_name: string;
  activity_name: string;
  position_name: string;
  total_duration: number | null;
  total_player_load: number | null;
  player_load_per_minute: number | null;
  max_vel: number | null;
  max_heart_rate: number | null;
  percentage_max_heart_rate: number | null;
  total_distance: number | null;
  total_hockey_stride_count: number | null;
  total_num_band3_force_strides: number | null;
  ihg_down_count_total: number | null;
  ihg_load_total: number | null;
  trimp: number | null;
  total_lineman_contact_count: number | null;
  total_qb_throw_count: number | null;
  explosive_efforts: number | null;
  contactinvolvement_total_count: number | null;
}

interface CatapultPanelProps {
  teamName: string;
  startDate: string;
  endDate: string;
}

type SportType = "hockey" | "football" | "rugby" | "field";

function detectSport(teamName: string): SportType {
  const name = teamName.toLowerCase();
  if (name.includes("ice hockey")) return "hockey";
  if (name.includes("football")) return "football";
  if (name.includes("rugby")) return "rugby";
  return "field";
}

function getMetricColumns(sport: SportType) {
  const common = [
    { key: "total_player_load", label: "Player Load" },
    { key: "player_load_per_minute", label: "PL/Min" },
    { key: "total_duration", label: "Duration (s)" },
  ];

  switch (sport) {
    case "hockey":
      return [
        ...common,
        { key: "total_hockey_stride_count", label: "Strides" },
        { key: "total_num_band3_force_strides", label: "HF Strides" },
        { key: "ihg_load_total", label: "IHG Load" },
        { key: "ihg_down_count_total", label: "Down Count" },
        { key: "trimp", label: "TRIMP" },
        { key: "max_heart_rate", label: "Max HR" },
        { key: "percentage_max_heart_rate", label: "% Max HR" },
      ];
    case "football":
      return [
        ...common,
        { key: "total_distance", label: "Distance (m)" },
        { key: "max_vel", label: "Max Vel" },
        { key: "total_lineman_contact_count", label: "Contacts" },
        { key: "total_qb_throw_count", label: "QB Throws" },
        { key: "explosive_efforts", label: "Explosive" },
      ];
    case "rugby":
      return [
        ...common,
        { key: "total_distance", label: "Distance (m)" },
        { key: "max_vel", label: "Max Vel" },
        { key: "contactinvolvement_total_count", label: "Contacts" },
      ];
    default:
      return [
        ...common,
        { key: "total_distance", label: "Distance (m)" },
        { key: "max_vel", label: "Max Vel" },
      ];
  }
}

function formatValue(value: number | null | string, key: string): string {
  if (value === null || value === undefined) return "-";
  const num = Number(value);
  if (isNaN(num)) return "-";
  if (key === "total_duration") return (num / 60).toFixed(1);
  if (key === "total_distance") return Math.round(num).toLocaleString();
  if (key === "max_heart_rate" || key === "ihg_down_count_total") return Math.round(num).toString();
  if (key === "total_hockey_stride_count" || key === "total_num_band3_force_strides") return Math.round(num).toString();
  if (key === "percentage_max_heart_rate") return num.toFixed(1) + "%";
  return num.toFixed(2);
}

export default function CatapultPanel({
  teamName,
  startDate,
  endDate,
}: CatapultPanelProps) {
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [statistics, setStatistics] = useState<Statistic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [selectedPosition, setSelectedPosition] = useState<string>("all");

  const sport = detectSport(teamName);
  const metrics = getMetricColumns(sport);

  useEffect(() => {
    setLoading(true);
    setError("");
    fetch(
      `/api/catapult?team=${encodeURIComponent(teamName)}&start=${startDate}&end=${endDate}`
    )
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setAthletes(data.athletes);
          setStatistics(data.statistics);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to load data");
        setLoading(false);
      });
  }, [teamName, startDate, endDate]);

  if (loading) {
    return <p className="text-gray-400">Loading Catapult data...</p>;
  }

  if (error) {
    return <p className="text-red-400">{error}</p>;
  }

  if (!statistics || statistics.length === 0) {
    return <p className="text-gray-400">No Catapult data found for this date range.</p>;
  }

  // Get unique dates and positions
  const dates = [...new Set(statistics.map((s) => s.date).filter(Boolean))].sort().reverse();
  const positions = [...new Set(athletes.map((a) => a.position_name).filter(Boolean))].sort();

  // Filter statistics
  let filtered = statistics;
  if (selectedDate !== "all") {
    filtered = filtered.filter((s) => s.date === selectedDate);
  }
  if (selectedPosition !== "all") {
    const athleteIds = athletes
      .filter((a) => a.position_name === selectedPosition)
      .map((a) => a.id);
    filtered = filtered.filter((s) => athleteIds.includes(s.athlete_id));
  }

  // Group by athlete, showing most recent session per athlete
  const athleteMap = new Map<string, Athlete>();
  athletes.forEach((a) => athleteMap.set(a.id, a));

  return (
    <div>
      <h2 className="text-xl font-bold mb-4 text-blue-400">Catapult Data</h2>

      {/* Filters */}
      <div className="flex gap-4 mb-4">
        <div className="flex items-center gap-2">
          <label className="text-gray-400 text-sm">Date:</label>
          <select
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-gray-700 text-white border border-gray-600 rounded px-3 py-1 text-sm"
          >
            <option value="all">All Dates</option>
            {dates.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-gray-400 text-sm">Position:</label>
          <select
            value={selectedPosition}
            onChange={(e) => setSelectedPosition(e.target.value)}
            className="bg-gray-700 text-white border border-gray-600 rounded px-3 py-1 text-sm"
          >
            <option value="all">All Positions</option>
            {positions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <p className="text-gray-500 text-sm self-center">
          {filtered.length} sessions
        </p>
      </div>

      {/* Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-700">
              <th className="text-left py-2 px-2 text-gray-400 sticky left-0 bg-gray-800">
                Date
              </th>
              <th className="text-left py-2 px-2 text-gray-400">Player</th>
              <th className="text-left py-2 px-2 text-gray-400">Pos</th>
              {metrics.map((m) => (
                <th key={m.key} className="text-right py-2 px-2 text-gray-400">
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((stat, i) => {
              const athlete = athleteMap.get(stat.athlete_id);
              return (
                <tr
                  key={i}
                  className="border-b border-gray-700/50 hover:bg-gray-700/30"
                >
                  <td className="py-2 px-2 text-gray-300 sticky left-0 bg-gray-800">
                    {stat.date}
                  </td>
                  <td className="py-2 px-2 text-white">
                    {athlete
                      ? `${athlete.first_name} ${athlete.last_name}`
                      : "Unknown"}
                  </td>
                  <td className="py-2 px-2 text-gray-400">
                    {athlete?.position_name || stat.position_name || "-"}
                  </td>
                  {metrics.map((m) => (
                    <td key={m.key} className="py-2 px-2 text-right text-gray-300">
                      {formatValue(
                        stat[m.key as keyof Statistic] as number | null,
                        m.key
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}