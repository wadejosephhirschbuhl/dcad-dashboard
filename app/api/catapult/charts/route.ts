import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/lib/prisma";

const PALETTE: Record<string, string> = {
  "1": "#678FFE",
  "2": "#B8CBFF",
  "3": "#FFFFEE",
  "4": "#FEE2B8",
  "5": "#FDB953",
};

function assignQuantile(value: number, quantiles: number[]): string {
  if (quantiles.length < 6 || isNaN(value)) return "3";
  if (value <= quantiles[1]) return "1";
  if (value <= quantiles[2]) return "2";
  if (value <= quantiles[3]) return "3";
  if (value <= quantiles[4]) return "4";
  return "5";
}

function getColor(quantile: string): string {
  return PALETTE[quantile] || PALETTE["3"];
}

// All possible metrics with labels, grouped by sport category
const ALL_METRICS: Record<string, { key: string; label: string; computed?: boolean }[]> = {
  // Common to all sports
  common: [
    { key: "total_player_load", label: "Player Load" },
    { key: "player_load_per_minute", label: "PL/Min" },
  ],
  // Field sports (soccer, lacrosse, field hockey, etc.)
  field: [
    { key: "total_distance", label: "Distance (m)" },
    { key: "hispeed", label: "HSR Dist.", computed: true },
    { key: "sprint", label: "Sprint Dist.", computed: true },
    { key: "accel_decel", label: "Accels/Decels", computed: true },
    { key: "max_vel", label: "Max Velocity" },
  ],
  // Ice hockey
  hockey: [
    { key: "total_hockey_stride_count", label: "Strides" },
    { key: "total_num_band3_force_strides", label: "HF Strides" },
    { key: "ihg_load_total", label: "Goalie Load" },
    { key: "ihg_down_count_total", label: "Down Count" },
    { key: "trimp", label: "TRIMP" },
    { key: "max_heart_rate", label: "Max HR" },
    { key: "percentage_max_heart_rate", label: "% Max HR" },
  ],
  // Football specific
  football: [
    { key: "total_distance", label: "Distance (m)" },
    { key: "max_vel", label: "Max Velocity" },
    { key: "total_lineman_contact_count", label: "Lineman Contacts" },
    { key: "total_qb_throw_count", label: "QB Throws" },
    { key: "explosive_efforts", label: "Explosive Efforts" },
  ],
  // Rugby specific
  rugby: [
    { key: "total_distance", label: "Distance (m)" },
    { key: "hispeed", label: "HSR Dist.", computed: true },
    { key: "sprint", label: "Sprint Dist.", computed: true },
    { key: "accel_decel", label: "Accels/Decels", computed: true },
    { key: "max_vel", label: "Max Velocity" },
    { key: "contactinvolvement_total_count", label: "Contact Count" },
  ],
};

function detectSportType(teamName: string): string {
  const name = teamName.toLowerCase();
  if (name.includes("ice hockey")) return "hockey";
  if (name.includes("football")) return "football";
  if (name.includes("rugby")) return "rugby";
  return "field"; // soccer, lacrosse, field hockey, etc.
}

function isWomensSoccer(teamName: string): boolean {
  const name = teamName.toLowerCase();
  return name.includes("women") && name.includes("soccer");
}

function getMetricsForSport(sportType: string) {
  const common = ALL_METRICS.common;
  const sportSpecific = ALL_METRICS[sportType] || ALL_METRICS.field;
  return [...common, ...sportSpecific];
}

// Compute derived metrics (HSR, sprint, accel/decel) from velocity/IMA bands
function computeDerivedMetrics(session: any, teamName: string) {
  const womens = isWomensSoccer(teamName);

  // HSR: bands 7+8 for men, bands 5-8 for women
  if (womens) {
    session.hispeed =
      Number(session.velocity_band5_total_distance || 0) +
      Number(session.velocity_band6_total_distance || 0) +
      Number(session.velocity_band7_total_distance || 0) +
      Number(session.velocity_band8_total_distance || 0);
    session.sprint =
      Number(session.velocity_band7_total_distance || 0) +
      Number(session.velocity_band8_total_distance || 0);
  } else {
    session.hispeed =
      Number(session.velocity_band7_total_distance || 0) +
      Number(session.velocity_band8_total_distance || 0);
    session.sprint = Number(session.velocity_band8_total_distance || 0);
  }

  // Accel/Decel efforts
  session.accel_decel =
    Number(session.ima_band1_accel_count || 0) +
    Number(session.ima_band1_decel_count || 0) +
    Number(session.ima_band2_accel_count || 0) +
    Number(session.ima_band2_decel_count || 0) +
    Number(session.ima_band3_accel_count || 0) +
    Number(session.ima_band3_decel_count || 0);
}

// Parse MM/DD/YYYY to a Date object
function parseDate(dateStr: string): Date {
  const parts = dateStr.match(/(\d+)\/(\d+)\/(\d+)/);
  if (!parts) return new Date(0);
  return new Date(Number(parts[3]), Number(parts[1]) - 1, Number(parts[2]));
}

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const teamName = search.get("team");
  const startDate = search.get("start");
  const endDate = search.get("end");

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
  const sportType = detectSportType(teamName);
  const allMetrics = getMetricsForSport(sportType);

  try {
    // Get athletes
    const athletesResult = await pool.query(
      `SELECT id, first_name, last_name, jersey, position_name
       FROM catapult_athlete
       WHERE team_name = $1
       ORDER BY position_name, last_name`,
      [teamName]
    );
    const athletes = athletesResult.rows;

    // Get all session data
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
        SUM(s.total_num_band3_force_strides) as total_num_band3_force_strides,
        SUM(s.ihg_down_count_total) as ihg_down_count_total,
        SUM(CAST(s.ihg_load_total AS NUMERIC)) as ihg_load_total,
        SUM(CAST(s.trimp AS NUMERIC)) as trimp,
        SUM(s.total_lineman_contact_count) as total_lineman_contact_count,
        SUM(s.total_qb_throw_count) as total_qb_throw_count,
        SUM(s.explosive_efforts) as explosive_efforts,
        SUM(s.contactinvolvement_total_count) as contactinvolvement_total_count,
        SUM(CAST(s.velocity_band5_total_distance AS NUMERIC)) as velocity_band5_total_distance,
        SUM(CAST(s.velocity_band6_total_distance AS NUMERIC)) as velocity_band6_total_distance,
        SUM(CAST(s.velocity_band7_total_distance AS NUMERIC)) as velocity_band7_total_distance,
        SUM(CAST(s.velocity_band8_total_distance AS NUMERIC)) as velocity_band8_total_distance,
        SUM(COALESCE(s.ima_band1_accel_count,0)) as ima_band1_accel_count,
        SUM(COALESCE(s.ima_band1_decel_count,0)) as ima_band1_decel_count,
        SUM(COALESCE(s.ima_band2_accel_count,0)) as ima_band2_accel_count,
        SUM(COALESCE(s.ima_band2_decel_count,0)) as ima_band2_decel_count,
        SUM(COALESCE(s.ima_band3_accel_count,0)) as ima_band3_accel_count,
        SUM(COALESCE(s.ima_band3_decel_count,0)) as ima_band3_decel_count
      FROM catapult_statistic s
      JOIN catapult_athlete a ON s.athlete_id = a.id
      WHERE a.team_name = $1
        AND TO_DATE(s.date, 'MM/DD/YYYY') BETWEEN TO_DATE($2, 'MM/DD/YYYY') AND TO_DATE($3, 'MM/DD/YYYY')
      GROUP BY s.athlete_id, s.date, s.activity_name, s.position_name, a.position_name
      ORDER BY TO_DATE(s.date, 'MM/DD/YYYY') DESC`,
      [teamName, startFormatted, endFormatted]
    );

    const sessions = statsResult.rows;

    // Compute derived metrics for each session
    sessions.forEach((s: any) => computeDerivedMetrics(s, teamName));

    // Determine which metrics actually have data
    const activeMetrics = allMetrics.filter((metric) => {
      return sessions.some((s: any) => {
        const val = Number(s[metric.key]);
        return !isNaN(val) && val > 0;
      });
    });

    // Get unique positions and dates
    const positions = [...new Set(sessions.map((s: any) => s.position_name).filter(Boolean))].sort();
    const latestDate = sessions.length > 0 ? sessions[0].date : null;

    // Compute quantiles per position for each active metric
    const quantiles: Record<string, Record<string, number[]>> = {};
    positions.forEach((pos) => {
      quantiles[pos] = {};
      const posSessions = sessions.filter((s: any) => s.position_name === pos);

      activeMetrics.forEach((metric) => {
        const values = posSessions
          .map((s: any) => Number(s[metric.key]))
          .filter((v) => !isNaN(v) && v > 0)
          .sort((a, b) => a - b);

        if (values.length >= 5) {
          quantiles[pos][metric.key] = [
            values[0],
            values[Math.floor(values.length * 0.1)],
            values[Math.floor(values.length * 0.25)],
            values[Math.floor(values.length * 0.75)],
            values[Math.floor(values.length * 0.9)],
            values[values.length - 1],
          ];
        } else {
          quantiles[pos][metric.key] = [0, 0, 0, 100, 200, 300];
        }
      });
    });

    // Build athlete lookup
    const athleteMap = new Map<string, any>();
    athletes.forEach((a: any) => athleteMap.set(a.id, a));

    // Group sessions by athlete
    const athleteSessions = new Map<string, any[]>();
    sessions.forEach((s: any) => {
      const list = athleteSessions.get(s.athlete_id) || [];
      list.push(s);
      athleteSessions.set(s.athlete_id, list);
    });

    // Build dot plot data per athlete
    const dotPlotData: any[] = [];

    athleteSessions.forEach((sessArr, athleteId) => {
      const athlete = athleteMap.get(athleteId);
      if (!athlete) return;

      const pos = sessArr[0]?.position_name || athlete.position_name || "Unknown";
      const posQuantiles = quantiles[pos] || {};

      // Sort by date descending
      const sorted = [...sessArr].sort((a, b) => {
        return parseDate(b.date).getTime() - parseDate(a.date).getTime();
      });

      const metricData: Record<string, any> = {};
      activeMetrics.forEach((metric) => {
        const values = sorted.map((s) => Number(s[metric.key]) || 0);
        const nonZero = values.filter((v) => v > 0);
        const avg = nonZero.length > 0 ? nonZero.reduce((a, b) => a + b, 0) / nonZero.length : 0;
        const todayValue = values.length > 0 ? values[0] : 0;
        const qs = posQuantiles[metric.key] || [0, 0, 0, 100, 200, 300];
        const quantile = assignQuantile(todayValue, qs);

        metricData[metric.key] = {
          today: todayValue,
          average: avg,
          quantile,
          color: getColor(quantile),
          history: sorted.slice(0, 21).map((s, i) => ({
            value: Number(s[metric.key]) || 0,
            date: s.date,
            dayRank: i + 1,
          })),
        };
      });

      dotPlotData.push({
        athleteId,
        name: `${athlete.first_name} ${athlete.last_name}`,
        shortName: `${athlete.first_name.charAt(0)}. ${athlete.last_name}`,
        position: pos,
        jersey: athlete.jersey,
        metrics: metricData,
      });
    });

    // Position averages (EMA-like: average of most recent day's values)
    const positionAverages: Record<string, Record<string, number>> = {};
    positions.forEach((pos) => {
      positionAverages[pos] = {};
      const posAthletes = dotPlotData.filter((d) => d.position === pos);

      activeMetrics.forEach((metric) => {
        const todayValues = posAthletes
          .map((a) => a.metrics[metric.key]?.today || 0)
          .filter((v) => v > 0);
        positionAverages[pos][metric.key] =
          todayValues.length > 0
            ? todayValues.reduce((a, b) => a + b, 0) / todayValues.length
            : 0;
      });
    });

    // Lookback data (team averages per day for bar chart)
    const dateSet = [...new Set(sessions.map((s: any) => s.date))];
    const lookbackData = dateSet
      .map((date) => {
        const daySessions = sessions.filter((s: any) => s.date === date);
        const row: Record<string, any> = { date };

        activeMetrics.forEach((metric) => {
          const vals = daySessions
            .map((s: any) => Number(s[metric.key]) || 0)
            .filter((v) => v > 0);
          row[metric.key] =
            vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        });

        return row;
      })
      .sort((a, b) => parseDate(a.date).getTime() - parseDate(b.date).getTime());

    // Week lookback data (last 7 days, one color-coded dot per athlete per day)
    const last7Dates = dateSet
      .sort((a, b) => parseDate(b).getTime() - parseDate(a).getTime())
      .slice(0, 7)
      .reverse();

    const weekLookbackData = dotPlotData.map((athlete) => {
      const days: Record<string, Record<string, string>> = {};
      last7Dates.forEach((date) => {
        const session = sessions.find(
          (s: any) => s.athlete_id === athlete.athleteId && s.date === date
        );
        days[date] = {};
        activeMetrics.forEach((metric) => {
          if (session) {
            const val = Number(session[metric.key]) || 0;
            const qs = (quantiles[athlete.position] || {})[metric.key] || [0, 0, 0, 100, 200, 300];
            days[date][metric.key] = getColor(assignQuantile(val, qs));
          } else {
            days[date][metric.key] = "#000000";
          }
        });
      });

      return {
        name: athlete.shortName,
        position: athlete.position,
        days,
      };
    });

    return NextResponse.json({
      sportType,
      metrics: activeMetrics,
      athletes,
      latestDate,
      positions,
      quantiles,
      positionAverages,
      dotPlotData,
      lookbackData,
      weekLookbackData,
      weekDates: last7Dates,
      palette: PALETTE,
    });
  } catch (error) {
    console.error("Error fetching chart data:", error);
    return NextResponse.json(
      { error: "Failed to fetch chart data: " + (error as Error).message },
      { status: 500 }
    );
  }
}