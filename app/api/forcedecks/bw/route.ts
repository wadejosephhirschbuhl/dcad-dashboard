import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/lib/prisma";

const BW_METRIC = "Bodyweight in Kilograms";

interface BWTest {
  date: string;
  recorded: string;
  bw: number;
}

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const teamName = search.get("team");

  if (!teamName) {
    return NextResponse.json({ error: "Missing team parameter" }, { status: 400 });
  }

  try {
    // Get group ID
    const teamRes = await pool.query(
      `SELECT forcedecks_group_id FROM team WHERE name = $1`,
      [teamName]
    );
    const groupId = teamRes.rows[0]?.forcedecks_group_id;
    if (!groupId) {
      return NextResponse.json({ error: "Team has no ForceDecks group" }, { status: 404 });
    }

    // Get athletes
    const aRes = await pool.query(
      `SELECT profileid, givenname, familyname
       FROM forcedecks_profile
       WHERE groupid = $1
       ORDER BY familyname, givenname`,
      [groupId]
    );
    const athletes = aRes.rows;
    const athleteIds = athletes.map((a: any) => a.profileid);

    if (athleteIds.length === 0) {
      return NextResponse.json({ athletes: [] });
    }

    // Get all bodyweight trials (last 2 years)
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 730);

    const trialsRes = await pool.query(
      `SELECT
        athleteid,
        testid,
        recordedutc,
        value
      FROM forcedecks_trial
      WHERE athleteid = ANY($1)
        AND recordedutc >= $2
        AND definition_name = $3
        AND value IS NOT NULL
        AND resultlimb = 'Trial'`,
      [athleteIds, cutoff.toISOString(), BW_METRIC]
    );

    // Group by athlete + test, average to get one BW per test
    const testMap = new Map<string, { values: number[]; recorded: string; date: string }>();
    for (const row of trialsRes.rows) {
      const key = `${row.athleteid}|${row.testid}`;
      if (!testMap.has(key)) {
        testMap.set(key, {
          values: [],
          recorded: row.recordedutc,
          date: row.recordedutc.split("T")[0],
        });
      }
      testMap.get(key)!.values.push(Number(row.value) * 2.20462); // kg to lb
    }

    // For each athlete, build their BW history
    const athleteResults: any[] = [];

    for (const a of athletes) {
      const tests: BWTest[] = [];
      testMap.forEach((data, key) => {
        const [athId] = key.split("|");
        if (athId !== a.profileid) return;
        const bw = Math.round(data.values.reduce((s, v) => s + v, 0) / data.values.length);
        tests.push({ date: data.date, recorded: data.recorded, bw });
      });

      // Keep one per day (latest in case of multiple)
      const byDay = new Map<string, BWTest>();
      tests.forEach((t) => {
        if (!byDay.has(t.date) || byDay.get(t.date)!.recorded < t.recorded) {
          byDay.set(t.date, t);
        }
      });
      const dayTests = Array.from(byDay.values()).sort((x, y) =>
        y.date > x.date ? 1 : -1
      );

      if (dayTests.length === 0) {
        athleteResults.push({
          profileId: a.profileid,
          name: `${a.givenname} ${a.familyname}`,
          hasData: false,
        });
        continue;
      }

      const latest = dayTests[0];
      const latestDate = new Date(latest.recorded);

      // Last 30 days range and average
      const last30 = dayTests.filter((t) => {
        const days = (latestDate.getTime() - new Date(t.recorded).getTime()) / (1000 * 60 * 60 * 24);
        return days <= 30;
      });
      const last30Vals = last30.map((t) => t.bw);
      const avg30 = last30Vals.length > 0
        ? Math.round(last30Vals.reduce((s, v) => s + v, 0) / last30Vals.length)
        : null;
      const min30 = last30Vals.length > 0 ? Math.min(...last30Vals) : null;
      const max30 = last30Vals.length > 0 ? Math.max(...last30Vals) : null;

      // Previous test
      const prev = dayTests[1];
      let lastChange: any = null;
      if (prev) {
        const pctChange = ((latest.bw - prev.bw) / prev.bw) * 100;
        const daysSince = Math.round(
          (latestDate.getTime() - new Date(prev.recorded).getTime()) / (1000 * 60 * 60 * 24)
        );
        lastChange = {
          prevBw: prev.bw,
          pctChange: Math.round(pctChange * 10) / 10,
          daysSince,
          isHigh: Math.abs(pctChange) >= 3,
          show: Math.abs(pctChange) >= 1.5,
        };
      }

      // Change vs 30 days ago (+/- 7 day window)
      const change30 = computeChangeVsAnchor(dayTests, latest, 30, 7, 3);
      // Change vs 90 days ago (+/- 7)
      const change90 = computeChangeVsAnchor(dayTests, latest, 90, 7, 10);
      // Change vs 365 days ago (+/- 14)
      const change365 = computeChangeVsAnchor(dayTests, latest, 365, 14, 10);

      athleteResults.push({
        profileId: a.profileid,
        name: `${a.givenname} ${a.familyname}`,
        hasData: true,
        date: latest.date,
        recorded: latest.recorded,
        bw: latest.bw,
        avg30,
        min30,
        max30,
        lastChange,
        change30,
        change90,
        change365,
      });
    }

    return NextResponse.json({ athletes: athleteResults });
  } catch (error) {
    console.error("Error in BW API:", error);
    return NextResponse.json(
      { error: "Failed to load bodyweight data: " + (error as Error).message },
      { status: 500 }
    );
  }
}

function computeChangeVsAnchor(
  dayTests: BWTest[],
  latest: BWTest,
  daysBack: number,
  windowDays: number,
  highThreshold: number
) {
  const latestDate = new Date(latest.recorded);
  const anchor = new Date(latestDate);
  anchor.setDate(anchor.getDate() - daysBack);
  const minDate = new Date(anchor);
  minDate.setDate(minDate.getDate() - windowDays);
  const maxDate = new Date(anchor);
  maxDate.setDate(maxDate.getDate() + windowDays);

  const matches = dayTests.filter((t) => {
    const d = new Date(t.recorded);
    return d >= minDate && d <= maxDate;
  });

  if (matches.length === 0) return null;

  const avgBw = Math.round(matches.reduce((s, t) => s + t.bw, 0) / matches.length);
  const pctChange = ((latest.bw - avgBw) / avgBw) * 100;
  return {
    bw: avgBw,
    pctChange: Math.round(pctChange * 10) / 10,
    isHigh: Math.abs(pctChange) >= highThreshold,
    show: Math.abs(pctChange) >= 1.5,
  };
}