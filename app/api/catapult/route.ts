import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/lib/prisma";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const teamName = searchParams.get("team");
  const startDate = searchParams.get("start");
  const endDate = searchParams.get("end");
  const mode = searchParams.get("mode");

  // Special mode: return the date range of available data
  if (mode === "daterange" && teamName) {
    try {
      const res = await pool.query(
        `SELECT MIN(s.date) as earliest, MAX(s.date) as latest
         FROM catapult_statistic s
         JOIN catapult_athlete a ON s.athlete_id = a.id
         WHERE a.team_name = $1`,
        [teamName]
      );
      const row = res.rows[0];
      if (!row || !row.latest) {
        return NextResponse.json({ earliest: null, latest: null });
      }
      const toISO = (d: string) => {
        const parts = d.match(/(\d+)\/(\d+)\/(\d+)/);
        if (!parts) return null;
        return `${parts[3]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
      };
      return NextResponse.json({
        earliest: toISO(row.earliest),
        latest: toISO(row.latest),
      });
    } catch (error) {
      console.error("Error fetching date range:", error);
      return NextResponse.json({ earliest: null, latest: null });
    }
  }

  if (!teamName || !startDate || !endDate) {
    return NextResponse.json(
      { error: "Missing team, start, or end parameter" },
      { status: 400 }
    );
  }

  const formatDate = (d: string) => {
    const [year, month, day] = d.split("-");
    return `${month}/${day}/${year}`;
  };

  const startFormatted = formatDate(startDate);
  const endFormatted = formatDate(endDate);

  try {
    const athletesResult = await pool.query(
      `SELECT id, first_name, last_name, jersey, position_name
       FROM catapult_athlete
       WHERE team_name = $1
       ORDER BY last_name, first_name`,
      [teamName]
    );

    const statsResult = await pool.query(
      `SELECT 
        s.athlete_id,
        s.date,
        s.activity_name,
        COALESCE(s.position_name, a.position_name) as position_name,
        SUM(CAST(s.total_duration AS NUMERIC)) as total_duration,
        SUM(CAST(s.total_player_load AS NUMERIC)) as total_player_load,
        AVG(CAST(s.player_load_per_minute AS NUMERIC)) as player_load_per_minute,
        MAX(CAST(s.max_vel AS NUMERIC)) as max_vel,
        MAX(s.max_heart_rate) as max_heart_rate,
        MAX(CAST(s.percentage_max_heart_rate AS NUMERIC)) as percentage_max_heart_rate,
        SUM(CAST(s.total_distance AS NUMERIC)) as total_distance,
        SUM(s.total_hockey_stride_count) as total_hockey_stride_count,
        AVG(CAST(s.band3_force_stride_ratio AS NUMERIC)) as band3_force_stride_ratio,
        SUM(CAST(s.high_intensity_work_duration_total AS NUMERIC)) as high_intensity_work_duration_total,
        SUM(s.total_num_band3_force_strides) as total_num_band3_force_strides,
        SUM(s.ihg_down_count_total) as ihg_down_count_total,
        SUM(CAST(s.ihg_load_total AS NUMERIC)) as ihg_load_total,
        SUM(CAST(s.trimp AS NUMERIC)) as trimp,
        SUM(s.total_lineman_contact_count) as total_lineman_contact_count,
        SUM(s.total_qb_throw_count) as total_qb_throw_count,
        SUM(s.explosive_efforts) as explosive_efforts,
        SUM(s.contactinvolvement_total_count) as contactinvolvement_total_count
      FROM catapult_statistic s
      JOIN catapult_athlete a ON s.athlete_id = a.id
      WHERE a.team_name = $1
        AND TO_DATE(s.date, 'MM/DD/YYYY') BETWEEN TO_DATE($2, 'MM/DD/YYYY') AND TO_DATE($3, 'MM/DD/YYYY')
      GROUP BY s.athlete_id, s.date, s.activity_name, s.position_name, a.position_name
      ORDER BY TO_DATE(s.date, 'MM/DD/YYYY') DESC`,
      [teamName, startFormatted, endFormatted]
    );

    return NextResponse.json({
      athletes: athletesResult.rows,
      statistics: statsResult.rows,
    });
  } catch (error) {
    console.error("Error fetching catapult data:", error);
    return NextResponse.json(
      { error: "Failed to fetch catapult data: " + (error as Error).message },
      { status: 500 }
    );
  }
}