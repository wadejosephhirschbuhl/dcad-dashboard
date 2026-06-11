import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/lib/prisma";

// Metric definition names we need for the CMJ report
const METRICS = {
  JH: "Jump Height (Flight Time)",
  RSI: "Best RSI (Jump Height/Contact Time)",
  F0: "Force at Zero Velocity",
  ECC_RFD: "Eccentric Deceleration RFD",
  CONC_IMP: "Concentric Impulse-100ms:Concentric Impulse",
};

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
      return NextResponse.json({ athletes: [], cmjData: [] });
    }

    // Look back 1 year for CMJ data (extended from 60 days so we always see something)
    const lookbackDate = new Date();
    lookbackDate.setDate(lookbackDate.getDate() - 365);
    const cutoff = lookbackDate.toISOString();

    const trialsRes = await pool.query(
      `SELECT
        athleteid,
        testid,
        recordedutc,
        definition_name,
        resultlimb,
        value
      FROM forcedecks_trial
      WHERE athleteid = ANY($1)
        AND recordedutc >= $2
        AND definition_name IN ($3, $4, $5, $6, $7)
        AND value IS NOT NULL`,
      [
        athleteIds,
        cutoff,
        METRICS.JH,
        METRICS.RSI,
        METRICS.F0,
        METRICS.ECC_RFD,
        METRICS.CONC_IMP,
      ]
    );

    // Group by athlete + test
    const testMap = new Map<string, Map<string, any>>();

    for (const row of trialsRes.rows) {
      const testKey = `${row.athleteid}|${row.testid}`;
      if (!testMap.has(testKey)) {
        testMap.set(testKey, new Map());
      }
      const dataMap = testMap.get(testKey)!;

      const key = `${row.definition_name}|${row.resultlimb}`;
      if (!dataMap.has(key)) dataMap.set(key, []);
      dataMap.get(key)!.push({
        value: Number(row.value),
        recorded: row.recordedutc,
        athleteId: row.athleteid,
      });
    }

    // For each test, compute the metric values (average of top 2 trials by JH)
    const testSummaries: any[] = [];
    testMap.forEach((dataMap, testKey) => {
      const [athleteId, testId] = testKey.split("|");

      const jhTrials = dataMap.get(`${METRICS.JH}|Trial`) || [];
      const recorded = jhTrials[0]?.recorded || "";

      if (jhTrials.length === 0) return;

      const sortedJh = [...jhTrials].sort((a, b) => b.value - a.value).slice(0, 2);
      const jhAvg = sortedJh.reduce((s, t) => s + t.value, 0) / sortedJh.length;

      const getAvg = (key: string) => {
        const arr = dataMap.get(key) || [];
        if (arr.length === 0) return null;
        return arr.reduce((s: number, t: any) => s + t.value, 0) / arr.length;
      };

      testSummaries.push({
        athleteId,
        testId,
        recorded,
        date: recorded.split("T")[0],
        JH: jhAvg,
        RSI: getAvg(`${METRICS.RSI}|Trial`),
        F0: getAvg(`${METRICS.F0}|Trial`),
        F0_asym: getAvg(`${METRICS.F0}|Asym`),
        ECC_asym: getAvg(`${METRICS.ECC_RFD}|Asym`),
        CONC_IMP: getAvg(`${METRICS.CONC_IMP}|Trial`),
      });
    });

    // For each athlete, run fatigue analysis
    const athleteResults: any[] = [];

    for (const a of athletes) {
      const aTests = testSummaries
        .filter((t) => t.athleteId === a.profileid)
        .sort((x, y) => (y.recorded > x.recorded ? 1 : -1));

      if (aTests.length === 0) {
        athleteResults.push({
          profileId: a.profileid,
          name: `${a.givenname} ${a.familyname}`,
          hasData: false,
        });
        continue;
      }

      // Keep one per day (most recent that day)
      const byDay = new Map<string, any>();
      aTests.forEach((t) => {
        if (!byDay.has(t.date) || byDay.get(t.date)!.recorded < t.recorded) {
          byDay.set(t.date, t);
        }
      });
      const dayTests = Array.from(byDay.values()).sort((x, y) =>
        y.date > x.date ? 1 : -1
      );

      const latest = dayTests[0];

      // Use most recent test's date as reference, not today
      const mostRecentDate = new Date(latest.recorded);
      const recent7Cutoff = new Date(mostRecentDate);
      recent7Cutoff.setDate(recent7Cutoff.getDate() - 7);
      const recent7 = dayTests.filter((t) => new Date(t.recorded) >= recent7Cutoff);

      // 60-day window relative to most recent test
      const last60Cutoff = new Date(mostRecentDate);
      last60Cutoff.setDate(last60Cutoff.getDate() - 60);
      const last60 = dayTests.filter((t) => new Date(t.recorded) >= last60Cutoff);

      // Compute fatigue flags
      const eccAsym = latest.ECC_asym;
      const f0Asym = latest.F0_asym;

      const eccFlag = eccAsym !== null && Math.abs(eccAsym) > 25;
      const eccLimb = eccFlag ? (eccAsym < 0 ? "R < L" : "L < R") : "";

      const f0Flag = f0Asym !== null && Math.abs(f0Asym) > 10;
      const f0Limb = f0Flag ? (f0Asym < 0 ? "R < L" : "L < R") : "";

      // JH 60-day average + SD
      const jhVals = last60.map((t) => t.JH).filter((v) => v !== null && !isNaN(v));
      const jhAvg = avg(jhVals);
      const jhSd = stddev(jhVals, jhAvg);
      const jhFlag = jhSd > 0 && latest.JH < jhAvg - jhSd;
      const jhUp = jhSd > 0 && latest.JH > jhAvg + jhSd;

      // RSI 60-day
      const rsiVals = last60.map((t) => t.RSI).filter((v) => v !== null && !isNaN(v));
      const rsiAvg = avg(rsiVals);
      const rsiSd = stddev(rsiVals, rsiAvg);
      const rsiFlag = rsiSd > 0 && latest.RSI !== null && latest.RSI < rsiAvg - rsiSd;
      const rsiUp = rsiSd > 0 && latest.RSI !== null && latest.RSI > rsiAvg + rsiSd;

      // F0 trend
      const f0Vals = last60.map((t) => t.F0).filter((v) => v !== null && !isNaN(v));
      const f0Avg = avg(f0Vals);
      const f0Sd = stddev(f0Vals, f0Avg);
      const f0Down = f0Sd > 0 && latest.F0 !== null && latest.F0 < f0Avg - f0Sd;
      const f0Up = f0Sd > 0 && latest.F0 !== null && latest.F0 > f0Avg + f0Sd;

      // Concentric impulse trend
      const ciVals = last60.map((t) => t.CONC_IMP).filter((v) => v !== null && !isNaN(v));
      const ciAvg = avg(ciVals);
      const ciSd = stddev(ciVals, ciAvg);
      const ciDown = ciSd > 0 && latest.CONC_IMP !== null && latest.CONC_IMP < ciAvg - ciSd;
      const ciUp = ciSd > 0 && latest.CONC_IMP !== null && latest.CONC_IMP > ciAvg + ciSd;

      // Trend flag: 3 consecutive worsening sessions for JH or RSI
      let trendFlag = false;
      if (dayTests.length >= 3) {
        const t0 = dayTests[0],
          t1 = dayTests[1],
          t2 = dayTests[2];
        const jhTrend =
          t0.JH !== null &&
          t1.JH !== null &&
          t2.JH !== null &&
          t0.JH < t1.JH &&
          t1.JH < t2.JH;
        const rsiTrend =
          t0.RSI !== null &&
          t1.RSI !== null &&
          t2.RSI !== null &&
          t0.RSI < t1.RSI &&
          t1.RSI < t2.RSI;
        trendFlag = jhTrend || rsiTrend;
      }

      const flagCount = [eccFlag, f0Flag, jhFlag, rsiFlag, trendFlag].filter(Boolean).length;
      const fatigueFlags = [eccFlag, f0Flag, jhFlag, rsiFlag].filter(Boolean).length;
      const nonAsymFlags = [jhFlag, rsiFlag, trendFlag].filter(Boolean).length;

      const jumpCount7 = recent7.length;

      let status: "High" | "Moderate" | "Minimal" | "?" = "?";
      let color = "#9ca3af";

      if (jumpCount7 === 0 || (jumpCount7 === 1 && !eccFlag && !f0Flag)) {
        status = "?";
        color = "#9ca3af";
      } else if ((eccFlag && nonAsymFlags >= 1) || flagCount >= 3) {
        status = "High";
        color = "#f97316";
      } else if ((f0Flag && nonAsymFlags >= 1) || flagCount === 2 || trendFlag) {
        status = "Moderate";
        color = "#a855f7";
      } else if (fatigueFlags <= 1 && !trendFlag) {
        status = "Minimal";
        color = "#7dd3fc";
      }

      const allJh = aTests.map((t) => t.JH).filter((v) => v !== null && !isNaN(v));
      const jhPR = allJh.length > 0 ? Math.max(...allJh) : null;
      const jhPRDate =
        jhPR !== null
          ? aTests.find((t) => t.JH === jhPR)?.recorded?.split("T")[0]
          : null;

      const asymSummary: string[] = [];
      if (eccFlag) asymSummary.push("Ecc");
      if (f0Flag) asymSummary.push("F0");
      const limbSummary: string[] = [];
      if (eccLimb) limbSummary.push(eccLimb);
      if (f0Limb && f0Limb !== eccLimb) limbSummary.push(f0Limb);

      athleteResults.push({
        profileId: a.profileid,
        name: `${a.givenname} ${a.familyname}`,
        hasData: true,
        date: latest.date,
        recorded: latest.recorded,
        status,
        statusColor: color,
        JH: latest.JH,
        JHTrend: jhFlag ? "down" : jhUp ? "up" : "",
        RSI: latest.RSI,
        RSITrend: rsiFlag ? "down" : rsiUp ? "up" : "",
        F0: latest.F0,
        F0Trend: f0Down ? "down" : f0Up ? "up" : "",
        ConcImp: latest.CONC_IMP,
        ConcImpTrend: ciDown ? "down" : ciUp ? "up" : "",
        eccAsym,
        f0Asym,
        asymFlags: asymSummary.join(", "),
        limb: limbSummary.join(", "),
        trendFlag,
        jhPR,
        jhPRDate,
        flagCount,
      });
    }

    return NextResponse.json({
      athletes: athleteResults,
    });
  } catch (error) {
    console.error("Error in CMJ API:", error);
    return NextResponse.json(
      { error: "Failed to load CMJ data: " + (error as Error).message },
      { status: 500 }
    );
  }
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function stddev(arr: number[], mean: number): number {
  if (arr.length < 2) return 0;
  const variance = arr.reduce((s, v) => s + (v - mean) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
}