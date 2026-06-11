"use client";

import { useEffect, useState } from "react";

interface ChangeData {
  bw?: number;
  prevBw?: number;
  pctChange: number;
  daysSince?: number;
  isHigh: boolean;
  show: boolean;
}

interface BWAthlete {
  profileId: string;
  name: string;
  hasData: boolean;
  date?: string;
  recorded?: string;
  bw?: number;
  avg30?: number | null;
  min30?: number | null;
  max30?: number | null;
  lastChange?: ChangeData | null;
  change30?: ChangeData | null;
  change90?: ChangeData | null;
  change365?: ChangeData | null;
}

interface BWReportProps {
  teamName: string;
}

function ChangeCell({ change, threshold }: { change?: ChangeData | null; threshold: number }) {
  if (!change || !change.show) {
    if (change?.bw !== undefined && change.bw !== null) {
      return <span className="text-gray-500">{change.bw}</span>;
    }
    return <span className="text-gray-600">-</span>;
  }
  const isHigh = Math.abs(change.pctChange) >= threshold;
  const sign = change.pctChange > 0 ? "+" : "";
  return (
    <span
      className={`${
        isHigh
          ? "font-bold text-yellow-300 bg-yellow-900/30 px-1.5 py-0.5 rounded"
          : "text-gray-300"
      }`}
    >
      {change.bw} <span className="text-xs">({sign}{change.pctChange}%)</span>
    </span>
  );
}

export default function BWReport({ teamName }: BWReportProps) {
  const [data, setData] = useState<BWAthlete[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    fetch(`/api/forcedecks/bw?team=${encodeURIComponent(teamName)}`)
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
        setError("Failed to load bodyweight data");
        setLoading(false);
      });
  }, [teamName]);

  if (loading) return <p className="text-gray-400">Loading bodyweight report...</p>;
  if (error) return <p className="text-red-400">{error}</p>;

  const withData = data.filter((a) => a.hasData);
  const withoutData = data.filter((a) => !a.hasData);

  // Find athletes with high changes
  const highChange = withData.filter((a) => {
    return (
      (a.lastChange && Math.abs(a.lastChange.pctChange) >= 3) ||
      (a.change30 && Math.abs(a.change30.pctChange) >= 3) ||
      (a.change90 && Math.abs(a.change90.pctChange) >= 10) ||
      (a.change365 && Math.abs(a.change365.pctChange) >= 10)
    );
  });

  withData.sort((a, b) => a.name.localeCompare(b.name));
  highChange.sort((a, b) => a.name.localeCompare(b.name));

  const today = new Date();
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(today.getDate() - 7);

  if (withData.length === 0 && withoutData.length === 0) {
    return <p className="text-gray-400">No athletes found.</p>;
  }

  return (
    <div>
      {/* High Change section */}
      {highChange.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-bold text-yellow-300 mb-2">
            ⚠ High Change ({highChange.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700 bg-yellow-900/20">
                  <th className="text-left py-2 px-3 text-gray-400 font-medium">Player</th>
                  <th className="text-left py-2 px-2 text-gray-400 font-medium">Date</th>
                  <th className="text-right py-2 px-2 text-gray-400 font-medium">BW (lb)</th>
                  <th className="text-right py-2 px-2 text-gray-400 font-medium">ΔLast</th>
                  <th className="text-right py-2 px-2 text-gray-400 font-medium">Δ30</th>
                  <th className="text-right py-2 px-2 text-gray-400 font-medium">Δ90</th>
                  <th className="text-right py-2 px-2 text-gray-400 font-medium">Δ365</th>
                </tr>
              </thead>
              <tbody>
                {highChange.map((a, i) => (
                  <tr
                    key={a.profileId}
                    className={`border-b border-gray-700/50 ${
                      i % 2 === 0 ? "" : "bg-white/[0.02]"
                    }`}
                  >
                    <td className="py-2 px-3 text-white font-medium">{a.name}</td>
                    <td className="py-2 px-2 text-xs text-gray-400">{a.date}</td>
                    <td className="py-2 px-2 text-right font-bold text-white">{a.bw}</td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.lastChange} threshold={3} />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.change30} threshold={3} />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.change90} threshold={10} />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.change365} threshold={10} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full team table */}
      <div>
        <h3 className="text-sm font-bold text-white mb-2">Full Roster</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-700 bg-gray-900/50">
                <th className="text-left py-2 px-3 text-gray-400 font-medium">Player</th>
                <th className="text-left py-2 px-2 text-gray-400 font-medium">Date</th>
                <th className="text-right py-2 px-2 text-gray-400 font-medium">BW (lb)</th>
                <th className="text-right py-2 px-2 text-gray-400 font-medium">30d Avg (Range)</th>
                <th className="text-right py-2 px-2 text-gray-400 font-medium">ΔLast</th>
                <th className="text-right py-2 px-2 text-gray-400 font-medium">Δ30</th>
                <th className="text-right py-2 px-2 text-gray-400 font-medium">Δ90</th>
                <th className="text-right py-2 px-2 text-gray-400 font-medium">Δ365</th>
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
                    <td className="py-2 px-3 text-white font-medium">{a.name}</td>
                    <td className={`py-2 px-2 text-xs ${dateOld ? "text-gray-500" : "text-gray-300"}`}>
                      {a.date}
                    </td>
                    <td className="py-2 px-2 text-right font-bold text-white">{a.bw}</td>
                    <td className="py-2 px-2 text-right text-xs text-gray-400">
                      {a.avg30 ? (
                        <>
                          {a.avg30}{" "}
                          <span className="text-gray-500">
                            ({a.min30}-{a.max30})
                          </span>
                        </>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.lastChange} threshold={3} />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.change30} threshold={3} />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.change90} threshold={10} />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <ChangeCell change={a.change365} threshold={10} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {withoutData.length > 0 && (
        <div className="mt-4 text-xs text-gray-500">
          <span className="font-semibold">No tests on record:</span>{" "}
          {withoutData.map((a) => a.name).join(", ")}
        </div>
      )}
    </div>
  );
}