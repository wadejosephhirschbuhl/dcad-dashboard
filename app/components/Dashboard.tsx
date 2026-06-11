"use client";

import { useState, useEffect } from "react";
import DateRangePicker from "./DateRangePicker";
import CatapultPanel from "./CatapultPanel";
import CatapultCharts from "./CatapultCharts";
import ForceDecksPanel from "./ForceDecksPanel";
import { exportDashboardToPdf } from "@/app/lib/exportPdf";

interface Team {
  name: string;
  hasCatapult: boolean;
  hasForceDecks: boolean;
}

interface DashboardProps {
  team: Team;
  onBack: () => void;
}

export default function Dashboard({ team, onBack }: DashboardProps) {
  const today = new Date();
  const threeWeeksAgo = new Date();
  threeWeeksAgo.setDate(today.getDate() - 21);

  const [startDate, setStartDate] = useState(
    threeWeeksAgo.toISOString().split("T")[0]
  );
  const [endDate, setEndDate] = useState(
    today.toISOString().split("T")[0]
  );
  const [catapultView, setCatapultView] = useState<"charts" | "table">("charts");
  const [loadingDates, setLoadingDates] = useState(false);
  const [dataInfo, setDataInfo] = useState<string>("");
  const [exporting, setExporting] = useState(false);

  // Which panel is active: auto-select based on what the team has
  const defaultPanel = team.hasCatapult ? "catapult" : "forcedecks";
  const [activePanel, setActivePanel] = useState<"catapult" | "forcedecks" | "both">(defaultPanel);

  // Auto-detect the team's data range when team changes
  useEffect(() => {
    setActivePanel(team.hasCatapult ? "catapult" : "forcedecks");

    if (!team.hasCatapult) {
      setLoadingDates(false);
      setDataInfo("");
      return;
    }

    setLoadingDates(true);
    fetch(`/api/catapult?mode=daterange&team=${encodeURIComponent(team.name)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.latest) {
          const latestDate = new Date(data.latest);
          const start = new Date(latestDate);
          start.setDate(start.getDate() - 21);
          setEndDate(data.latest);
          setStartDate(start.toISOString().split("T")[0]);
          setDataInfo(`Data available: ${data.earliest} to ${data.latest}`);
        } else {
          setDataInfo("No Catapult data found for this team.");
        }
        setLoadingDates(false);
      })
      .catch(() => setLoadingDates(false));
  }, [team]);

  const handleDateChange = (start: string, end: string) => {
    setStartDate(start);
    setEndDate(end);
  };

  // Determine which panels to show based on toggle
  const showCatapult = activePanel === "catapult" && team.hasCatapult;
  const showForceDecks = activePanel === "forcedecks" && team.hasForceDecks;
  const showBoth = activePanel === "both";

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 px-6 py-4">
        <div className="max-w-full mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded transition-colors text-sm"
              >
                ← Teams
              </button>
              <h1 className="text-2xl font-bold text-green-500">
                {team.name}
              </h1>
              <div className="flex gap-2">
                {team.hasCatapult && (
                  <span className="text-xs bg-blue-900 text-blue-300 px-2 py-1 rounded">
                    Catapult
                  </span>
                )}
                {team.hasForceDecks && (
                  <span className="text-xs bg-purple-900 text-purple-300 px-2 py-1 rounded">
                    ForceDecks
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Export PDF button */}
              <button
                onClick={async () => {
                  setExporting(true);
                  await exportDashboardToPdf(
                    "dashboard-content",
                    team.name,
                    startDate,
                    endDate
                  );
                  setExporting(false);
                }}
                disabled={exporting}
                className="bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white px-4 py-2 rounded transition-colors text-sm"
              >
                {exporting ? "Exporting..." : "📄 Export PDF"}
              </button>

              {/* Panel toggles */}
              <div className="flex gap-1 ml-4">
                {team.hasCatapult && (
                  <button
                    onClick={() => setActivePanel("catapult")}
                    className={`px-3 py-2 rounded text-sm transition-colors ${
                      activePanel === "catapult"
                        ? "bg-blue-700 text-white"
                        : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                    }`}
                  >
                    Catapult
                  </button>
                )}
                {team.hasCatapult && team.hasForceDecks && (
                  <button
                    onClick={() => setActivePanel("both")}
                    className={`px-3 py-2 rounded text-sm transition-colors ${
                      activePanel === "both"
                        ? "bg-green-700 text-white"
                        : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                    }`}
                  >
                    Both
                  </button>
                )}
                {team.hasForceDecks && (
                  <button
                    onClick={() => setActivePanel("forcedecks")}
                    className={`px-3 py-2 rounded text-sm transition-colors ${
                      activePanel === "forcedecks"
                        ? "bg-purple-700 text-white"
                        : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                    }`}
                  >
                    ForceDecks
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onDateChange={handleDateChange}
            />
            {dataInfo && (
              <span className="text-xs text-gray-500">{dataInfo}</span>
            )}
          </div>
        </div>
      </div>

      {/* Main Content — this div gets captured for PDF export */}
      <div className="p-6" id="dashboard-content">
        {loadingDates ? (
          <p className="text-gray-400">Detecting data range...</p>
        ) : (
          <div className="flex gap-6">
            {/* Catapult Panel */}
            {(showCatapult || showBoth) && team.hasCatapult && (
              <div className={showBoth ? "flex-1 min-w-0" : "w-full"}>
                <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-bold text-blue-400">
                      Catapult Data
                    </h2>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setCatapultView("charts")}
                        className={`px-3 py-1 rounded text-sm transition-colors ${
                          catapultView === "charts"
                            ? "bg-blue-700 text-white"
                            : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                        }`}
                      >
                        📊 Charts
                      </button>
                      <button
                        onClick={() => setCatapultView("table")}
                        className={`px-3 py-1 rounded text-sm transition-colors ${
                          catapultView === "table"
                            ? "bg-blue-700 text-white"
                            : "bg-gray-700 text-gray-300 hover:bg-gray-600"
                        }`}
                      >
                        📋 Table
                      </button>
                    </div>
                  </div>

                  {catapultView === "charts" ? (
                    <CatapultCharts
                      teamName={team.name}
                      startDate={startDate}
                      endDate={endDate}
                    />
                  ) : (
                    <CatapultPanel
                      teamName={team.name}
                      startDate={startDate}
                      endDate={endDate}
                    />
                  )}
                </div>
              </div>
            )}

            {/* ForceDecks Panel */}
            {(showForceDecks || showBoth) && team.hasForceDecks && (
              <div className={showBoth ? "flex-1 min-w-0" : "w-full"}>
                <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
                  <ForceDecksPanel
                    teamName={team.name}
                    startDate={startDate}
                    endDate={endDate}
                  />
                </div>
              </div>
            )}

            {/* No data sources at all */}
            {!team.hasCatapult && !team.hasForceDecks && (
              <div className="w-full">
                <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
                  <p className="text-gray-400">
                    No data sources configured for this team yet.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}