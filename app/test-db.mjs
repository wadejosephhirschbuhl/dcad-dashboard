import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

try {
  const result = await pool.query("SELECT name FROM team ORDER BY name");
  console.log("Teams found:", result.rows.length);
  result.rows.forEach((t) => console.log("-", t.name));
} catch (err) {
  console.error("Error:", err.message);
} finally {
  await pool.end();
}