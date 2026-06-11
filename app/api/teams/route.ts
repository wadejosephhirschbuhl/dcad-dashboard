import { NextResponse } from "next/server";
import pool from "@/app/lib/prisma";

export async function GET() {
  try {
    const result = await pool.query(
      `SELECT 
        name,
        catapult_api_key,
        catapult_team_id,
        forcedecks_group_id
      FROM team 
      ORDER BY name`
    );

    const teams = result.rows.map((row) => ({
      name: row.name,
      hasCatapult: row.catapult_api_key !== null,
      hasForceDecks: row.forcedecks_group_id !== null,
    }));

    return NextResponse.json(teams);
  } catch (error) {
    console.error("Error fetching teams:", error);
    return NextResponse.json(
      { error: "Failed to fetch teams" },
      { status: 500 }
    );
  }
}