import { NextRequest, NextResponse } from "next/server";
import pool from "@/app/lib/prisma";

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const teamName = search.get("team");
  const start = search.get("start");
  const end = search.get("end");

  if (!teamName || !start || !end) {
    return NextResponse.json(
      { error: "Missing team, start, or end parameter" },
      { status: 400 }
    );
  }

  // Look up the ForceDecks group_id for the team
  let groupId: string | null = null;
  try {
    const teamRes = await pool.query(
      `SELECT forcedecks_group_id FROM team WHERE name = $1`,
      [teamName]
    );
    if (teamRes.rowCount === 0 || !teamRes.rows[0].forcedecks_group_id) {
      return NextResponse.json(
        { error: "Team does not have a ForceDecks group ID" },
        { status: 404 }
      );
    }
    groupId = teamRes.rows[0].forcedecks_group_id;
  } catch (e) {
    console.error("Error looking up team:", e);
    return NextResponse.json({ error: "Failed to look up team" }, { status: 500 });
  }

  // Get athletes for this group
  let athletes: any[] = [];
  try {
    const aRes = await pool.query(
      `SELECT profileid, givenname, familyname
       FROM forcedecks_profile
       WHERE groupid = $1
       ORDER BY familyname, givenname`,
      [groupId]
    );
    athletes = aRes.rows;
  } catch (e) {
    console.error("Error pulling athletes:", e);
    return NextResponse.json({ error: "Failed to load athletes" }, { status: 500 });
  }

  // Get tests — extract the date from raw_json since recorded_utc is NULL
  try {
    const tRes = await pool.query(
      `SELECT
         profile_id,
         test_type,
         raw_json
       FROM forcedecks
       WHERE group_id = $1
         AND (raw_json::jsonb ->> 'recordedDateUtc')::timestamptz >= $2::timestamptz
         AND (raw_json::jsonb ->> 'recordedDateUtc')::timestamptz <= $3::timestamptz
       ORDER BY (raw_json::jsonb ->> 'recordedDateUtc')::timestamptz DESC`,
      [groupId, `${start}T00:00:00.000Z`, `${end}T23:59:59.999Z`]
    );

    const tests = tRes.rows.map((row: any) => {
      let weight: number | null = null;
      let recordedDateUtc: string | null = null;
      try {
        const json = JSON.parse(row.raw_json);
        weight = json.weight ?? null;
        recordedDateUtc = json.recordedDateUtc ?? null;
      } catch {
        // ignore parse errors
      }

      return {
        profile_id: row.profile_id,
        test_type: row.test_type,
        recorded_utc: recordedDateUtc,
        weight,
      };
    });

    console.log(`ForceDecks API → ${athletes.length} athletes, ${tests.length} tests`);

    return NextResponse.json({ athletes, tests });
  } catch (e) {
    console.error("Error pulling ForceDecks tests:", e);
    return NextResponse.json(
      { error: "Failed to load ForceDecks tests: " + (e as Error).message },
      { status: 500 }
    );
  }
}