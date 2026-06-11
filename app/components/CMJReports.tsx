"use client";

import { useEffect, useState } from "react";

interface CMJAthlete {
  profileId: string;
  name: string;
  hasData: boolean;
  date?: string;
  recorded?: string;
  status?: "High" | "Moderate" | "Minimal" | "?";
  statusColor?: string;
  JH?: number | null;
  JHTrend?: "up" | "down" | "";
  RSI?: number | null;
  RSITrend?: "up" | "down" | "";
  F0?: number | null;
  F0Trend?: "up" | "down" | "";
  ConcImp?: number | null;
  ConcImpTrend?: "up" | "down" | "";
  asymFlags?: string;
  limb?: string;
  trendFlag?: boolean;
  jhPR?: number | null;
  jhPRDate?: string | null;
}

interface CMJReportProps {
  teamName: string;
}

function formatNum(v: number | null | undefined, decimals = 1): string {
  if (v === null || v === undefined || isNaN(v)) return "-";
  return v.toFixed(decimals);
}

function TrendArrow({ trend }: { trend?: "up" | "down" | "" }) {
  if (!trend) return null;
  if (trend === "up") return <span className="text-green-400">▲</span>;
  return <span className="text-red-400">▼</span>;
}

export default function CMJReport({ teamName }: CMJReportProps) {
  const [data, setData] = useState<CMJAthlete[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    fetch(`/api/forcedecks/cmj?team=${encodeURIComponent(teamName)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          setError(d.error);
        } else {
          setData(d.athletes || []);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to load CMJ data");
        setLoading(false);
      });
  }, [teamName]);

  if (loading) return <p className="text-gray-400">Loading CMJ report...</p>;
  if (error) return <p className="text-red-400">{error}</p>;

  const withData = data.filter((a) => a.hasData);
  const withoutData = data.filter((a) => !a.hasData);

  const statusOrder: Record<string, number> = { High: 1, Moderate: 2, Minimal: 3, "?": 4 };
  withData.sort((a, b) => {
    const ao = statusOrder[a.status || "?"] || 5;
    const bo = statusOrder[b.status || "?"] || 5;
    if (ao !== bo) return ao - bo;
    return a.name.localeCompare(b.name);
  });

  if (withData.length === 0 && withoutData.length === 0) {
    return <p className="text-gray-400">No athletes found.</p>;
  }

  const today = new Date();
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(today.getDate() - 7);

  return (
    <div>
      <div className="bg-gray-900/50 rounded-lg p-3 mb-4">
        <div className="flex gap-4 flex-wrap text-xs">
          <span className="text-gray-400 font-semibold mr-2">Δ CMJ Status:</span>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded" style={{ backgroundColor: "#f97316" }}></div>
            <span className="text-gray-300">High</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded" style={{ backgroundColor: "#a855f7" }}></div>
            <span className="text-gray-300">Moderate</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded" style={{ backgroundColor: "#7dd3fc" }}></div>
            <span className="text-gray-300">Minimal</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded" style={{ backgroundColor: "#9ca3af" }}></div>
            <span className="text-gray-300">No recent test</span>
          </div>
          <div className="h-4 w-px bg-gray-600 mx-1"></div>
          <span className="text-green-400">▲ Up &gt;1SD</span>
          <span className="text-red-400">▼ Down &gt;1SD</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-700 bg-gray-900/50">
              <th className="text-left py-2 px-3 text-gray-400 font-medium">Player</th>
              <th className="text-left py-2 px-2 text-gray-400 font-medium">Date</th>
              <th className="text-center py-2 px-2 text-gray-400 font-medium">Δ CMJ</th>
              <th className="text-center py-2 px-2 text-gray-400 font-medium">JH (cm)</th>
              <th className="text-center py-2 px-2 text-gray-400 font-medium">Load (F0)</th>
              <th className="text-center py-2 px-2 text-gray-400 font-medium">Explode (RSI)</th>
              <th className="text-center py-2 px-2 text-gray-400 font-medium">Drive (CI)</th>
              <th className="text-center py-2 px-2 text-gray-400 font-medium">Trend</th>
              <th className="text-left py-2 px-2 text-gray-400 font-medium">Asym</th>
              <th className="text-left py-2 px-2 text-gray-400 font-medium">Limb</th>
              <th className="text-right py-2 px-2 text-gray-400 font-medium">JH PR</th>
            </tr>
          </thead>
          <tbody>
            {withData.map((a, i) => {
              const dateOld = a.recorded ? new Date(a.recorded) < sevenDaysAgo : true;
              return (
                <tr
                  key={a.profileId}
                  className={`border-b border-gray-700/50 ${i % 2 === 0 ? "" : "bg-white/[0.02]"}`}
                >
                  <td className="py-2 px-3 text-white font-medium whitespace-nowrap">
                    {a.name}
                  </td>
                  <td className={`py-2 px-2 text-xs whitespace-nowrap ${dateOld ? "text-gray-500" : "text-gray-300"}`}>
                    {a.date}
                  </td>
                  <td className="py-2 px-2 text-center">
                    <span
                      className="inline-block px-2 py-0.5 rounded font-bold text-xs text-gray-900"
                      style={{ backgroundColor: a.statusColor }}
                    >
                      {a.status}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-center text-gray-300">
                    <span className="mr-1">{formatNum(a.JH)}</span>
                    <TrendArrow trend={a.JHTrend} />
                  </td>
                  <td className="py-2 px-2 text-center text-gray-300">
                    <span className="mr-1">{formatNum(a.F0, 0)}</span>
                    <TrendArrow trend={a.F0Trend} />
                  </td>
                  <td className="py-2 px-2 text-center text-gray-300">
                    <span className="mr-1">{formatNum(a.RSI, 2)}</span>
                    <TrendArrow trend={a.RSITrend} />
                  </td>
                  <td className="py-2 px-2 text-center text-gray-300">
                    <span className="mr-1">{formatNum(a.ConcImp, 0)}</span>
                    <TrendArrow trend={a.ConcImpTrend} />
                  </td>
                  <td className="py-2 px-2 text-center">
                    {a.trendFlag && <span className="text-red-400 font-bold">▼</span>}
                  </td>
                  <td className="py-2 px-2 text-xs text-gray-300 whitespace-nowrap">
                    {a.asymFlags || "-"}
                  </td>
                  <td className="py-2 px-2 text-xs text-gray-300 whitespace-nowrap">
                    {a.limb || "-"}
                  </td>
                  <td className="py-2 px-2 text-right text-gray-300 whitespace-nowrap">
                    {a.jhPR !== null && a.jhPR !== undefined ? (
                      <>
                        <span>{formatNum(a.jhPR)}</span>
                        {a.jhPRDate && (
                          <span className="text-gray-500 ml-1 text-xs">
                            {formatPRDate(a.jhPRDate)}
                          </span>
                        )}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {withoutData.length > 0 && (
        <div className="mt-4 text-xs text-gray-500">
          <span className="font-semibold">No test in last 60 days:</span>{" "}
          {withoutData.map((a) => a.name).join(", ")}
        </div>
      )}
    </div>
  );
}

function formatPRDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[1]}/${parts[2]}`;
}