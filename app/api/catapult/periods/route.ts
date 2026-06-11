import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/lib/prisma";

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const teamName = search.get("team");
  const date = search.get("date"); // specific date MM/DD/YYYY or YYYY-MM-DD

  if (!teamName || !date) {
    return NextResponse.json(
      { error: "Missing team or date parameter" },
      { status: 400 }
    );
  }

  // Convert YYYY-MM-DD to MM/DD/YYYY if needed
  const formatDate = (d: string) => {
    if (d.includes("-")) {
      const [year, month, day] = d.split("-");
      return `${month}/${day}/${year}`;
    }
    return d;
  };

  const dateFormatted = formatDate(date);

  try {
    const result = await pool.query(
      `SELECT
        s.period_name,
        s.start_time_h,
        AVG(CAST(s.total_player_load AS NUMERIC)) as avg_player_load,
        AVG(CAST(s.player_load_per_minute AS NUMERIC)) as avg_pl_per_min,
        AVG(CAST(s.total_distance AS NUMERIC)) as avg_distance,
        AVG(CAST(s.velocity_band7_total_distance AS NUMERIC) +
            CAST(s.velocity_band8_total_distance AS NUMERIC)) as avg_hsr,
        COUNT(DISTINCT s.athlete_id) as athlete_count
      FROM catapult_statistic s
      JOIN catapult_athlete a ON s.athlete_id = a.id
      WHERE a.team_name = $1
        AND s.date = $2
        AND s.period_name != 'Session'
        AND s.total_player_load IS NOT NULL
        AND CAST(s.total_player_load AS NUMERIC) > 0
      GROUP BY s.period_name, s.start_time_h
      ORDER BY s.start_time_h ASC NULLS LAST, s.period_name ASC`,
      [teamName, dateFormatted]
    );

    return NextResponse.json({
      periods: result.rows,
      date: dateFormatted,
    });
  } catch (error) {
    console.error("Error fetching period data:", error);
    return NextResponse.json(
      { error: "Failed to fetch period data: " + (error as Error).message },
      { status: 500 }
    );
  }
}