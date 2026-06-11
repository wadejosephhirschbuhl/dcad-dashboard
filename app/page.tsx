"use client";

import { useState, useEffect } from "react";
import Login from "./login";
import Dashboard from "./components/Dashboard";

interface Team {
  name: string;
  hasCatapult: boolean;
  hasForceDecks: boolean;
}

export default function Home() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [loadingTeams, setLoadingTeams] = useState(false);

  useEffect(() => {
    const auth = localStorage.getItem("dcad-auth");
    if (auth === "true") {
      setAuthenticated(true);
    }
    setChecking(false);
  }, []);

  useEffect(() => {
    if (authenticated) {
      setLoadingTeams(true);
      fetch("/api/teams")
        .then((res) => res.json())
        .then((data) => {
          setTeams(data);
          setLoadingTeams(false);
        })
        .catch(() => setLoadingTeams(false));
    }
  }, [authenticated]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900">
        <p className="text-white">Loading...</p>
      </div>
    );
  }

  if (!authenticated) {
    return <Login onSuccess={() => setAuthenticated(true)} />;
  }

  if (selectedTeam) {
    return (
      <Dashboard
        team={selectedTeam}
        onBack={() => setSelectedTeam(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-center text-green-500 mb-2">
          DCAD Athletics Dashboard
        </h1>
        <p className="text-center text-gray-400 mb-8">Select a team</p>

        {loadingTeams ? (
          <p className="text-center text-gray-400">Loading teams...</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {teams.map((team) => (
              <button
                key={team.name}
                onClick={() => setSelectedTeam(team)}
                className="bg-gray-800 hover:bg-gray-700 border border-gray-700 hover:border-green-500 rounded-lg p-4 text-left transition-colors"
              >
                <p className="font-semibold">{team.name}</p>
                <div className="flex gap-2 mt-2">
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
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}