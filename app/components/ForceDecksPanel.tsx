"use client";

import { useEffect, useState } from "react";
import CMJReport from "./CMJReports";
import BWReport from "./BWReport";

interface Profile {
  profileid: string;
  givenname: string;
  familyname: string;
}

interface Test {
  profile_id: string;
  test_type: string;
  recorded_utc: string;
  weight: number | null;
}

interface AthleteSummary {
  name: string;
  profileId: string;
  testCount: number;
  testTypes: string[];
  latestTest: string;
  latestWeight: number | null;
}

interface ForceDecksPanelProps {
  teamName: string;
  startDate: string;
  endDate: string;
}

type TabId = "cmj" | "bw" | "overview";

export default function ForceDecksPanel({
  teamName,
  startDate,
  endDate,
}: ForceDecksPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>("cmj");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Reset tab when team changes
  useEffect(() => {
    setActiveTab("cmj");
  }, [teamName]);

  // Load overview data only when overview tab is active
  useEffect(() => {
    if (activeTab !== "overview") return;
    setLoading(true);
    setError("");
    fetch(
      `/api/forcedecks?team=${encodeURIComponent(teamName)}&start=${startDate}&end=${endDate}`
    )
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setProfiles(data.athletes || []);
          setTests(data.tests || []);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to fetch ForceDecks data");
        setLoading(false);
      });
  }, [teamName, startDate, endDate, activeTab]);

  const tabs: { id: TabId; label: string }[] = [
    { id: "cmj", label: "CMJ Report" },
    { id: "bw", label: "Bodyweight" },
    { id: "overview", label: "Overview" },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-purple-400">ForceDecks Data</h2>
      </div>

      {/* Tab buttons */}
      <div className="flex gap-1 mb-4 border-b border-gray-700">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
              activeTab === tab.id
                ? "border-purple-500 text-purple-400"
                : "border-transparent text-gray-400 hover:text-gray-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "cmj" && <CMJReport teamName={teamName} />}
      {activeTab === "bw" && <BWReport teamName={teamName} />}
      {activeTab === "overview" && (
        <OverviewView
          profiles={profiles}
          tests={tests}
          loading={loading}
          error={error}
          startDate={startDate}
          endDate={endDate}
        />
      )}
    </div>
  );
}

// Overview view (the old simple table)
function OverviewView({
  profiles,
  tests,
  loading,
  error,
  startDate,
  endDate,
}: {
  profiles: Profile[];
  tests: Test[];
  loading: boolean;
  error: string;
  startDate: string;
  endDate: string;
}) {
  const [selectedAthlete, setSelectedAthlete] = useState<string>("all");

  if (loading) return <p className="text-gray-400">Loading overview...</p>;
  if (error) return <p className="text-red-400">{error}</p>;

  if (tests.length === 0) {
    return (
      <div>
        <p className="text-gray-400">
          No ForceDecks tests found for this date range.
        </p>
        <p className="text-gray-500 text-sm mt-2">
          Showing date range: {startDate} to {endDate}
        </p>
      </div>
    );
  }

  // Build profile lookup
  const profileMap = new Map<string, Profile>();
  profiles.forEach((p) => profileMap.set(p.profileid, p));

  // Build athlete summaries
  const summaryMap = new Map<string, AthleteSummary>();

  tests.forEach((t) => {
    const profile = profileMap.get(t.profile_id);
    const name = profile ? `${profile.givenname} ${profile.familyname}` : "Unknown";

    let summary = summaryMap.get(t.profile_id);
    if (!summary) {
      summary = {
        name,
        profileId: t.profile_id,
        testCount: 0,
        testTypes: [],
        latestTest: "",
        latestWeight: null,
      };
      summaryMap.set(t.profile_id, summary);
    }

    summary.testCount++;

    if (!summary.testTypes.includes(t.test_type)) {
      summary.testTypes.push(t.test_type);
    }

    if (!summary.latestTest || t.recorded_utc > summary.latestTest) {
      summary.latestTest = t.recorded_utc;
      summary.latestWeight = t.weight;
    }
  });

  const summaries = Array.from(summaryMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const filteredTests =
    selectedAthlete === "all"
      ? tests
      : tests.filter((t) => t.profile_id === selectedAthlete);

  return (
    <div>
      <div className="flex gap-4 mb-4">
        <div className="flex items-center gap-2">
          <label className="text-gray-400 text-sm">Athlete:</label>
          <select
            value={selectedAthlete}
            onChange={(e) => setSelectedAthlete(e.target.value)}
            className="bg-gray-700 text-white border border-gray-600 rounded px-3 py-1 text-sm"
          >
            <option value="all">All Athletes</option>
            {summaries.map((s) => (
              <option key={s.profileId} value={s.profileId}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <p className="text-gray-500 text-sm self-center">
          {filteredTests.length} tests
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-700">
              <th className="text-left py-2 px-2 text-gray-400">Athlete</th>
              <th className="text-right py-2 px-2 text-gray-400">Tests</th>
              <th className="text-left py-2 px-2 text-gray-400">Types</th>
              <th className="text-right py-2 px-2 text-gray-400">
                Latest Weight (kg)
              </th>
              <th className="text-left py-2 px-2 text-gray-400">Last Tested</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((s) => (
              <tr
                key={s.profileId}
                className="border-b border-gray-700/50 hover:bg-gray-700/30"
              >
                <td className="py-2 px-2 text-white">{s.name}</td>
                <td className="py-2 px-2 text-right text-gray-300">
                  {s.testCount}
                </td>
                <td className="py-2 px-2 text-gray-300">
                  {s.testTypes.join(", ")}
                </td>
                <td className="py-2 px-2 text-right text-gray-300">
                  {s.latestWeight ? s.latestWeight.toFixed(1) : "-"}
                </td>
                <td className="py-2 px-2 text-gray-300">
                  {s.latestTest
                    ? new Date(s.latestTest).toLocaleDateString()
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}