import { Pool, types } from 'pg';
import { runMigrations } from './migrations';

// Return DATE columns (e.g. attendance_jobs.job_date) as plain "YYYY-MM-DD".
// The default parser builds a JS Date at midnight in the *server's* timezone,
// which shifts the day when the server and the schedule are in different zones.
types.setTypeParser(1082, (value: string) => value);

let globalPool = (global as any).pgPool;
if (!globalPool) {
  globalPool = new Pool({
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || '5432'),
    // Fail fast instead of hanging forever when the DB is unreachable or a query stalls
    connectionTimeoutMillis: 10000,
    query_timeout: 20000,
    // Session timezone for SQL date functions (CURRENT_DATE, now()::text).
    // Set at connect time, so it never races with the first query on the connection.
    // Timestamps are stored as TIMESTAMPTZ, so this never changes stored instants;
    // per-user "today" is computed from the schedule timezone in the app.
    options: '-c timezone=Asia/Makassar',
  });
  (global as any).pgPool = globalPool;
}

const pool = globalPool;

let dbInitialized = false;

async function initDb() {
  if (dbInitialized) return;

  const client = await pool.connect();
  try {
    const report = await runMigrations(client);
    dbInitialized = true;

    const changes = [
      ...report.createdTables.map((t) => `created table ${t}`),
      ...report.addedColumns.map((c) => `added column ${c}`),
      ...report.createdIndexes.map((i) => `created index ${i}`),
      ...report.appliedDataMigrations.map((m) => `applied ${m}`),
    ];
    console.log(
      changes.length > 0
        ? `[DB] Migrations applied: ${changes.join('; ')}`
        : '[DB] Schema up to date, no migrations needed.'
    );
    for (const w of report.warnings) console.warn(`[DB] Migration warning: ${w}`);
  } catch (error) {
    console.error('[DB] Migration failed, no changes were applied:', error);
    throw error;
  } finally {
    client.release();
  }

  // Start background auto-attendance checker worker
  import('./attendance-cron').then(({ startAttendanceCron }) => {
    startAttendanceCron();
  }).catch((cronErr: unknown) => {
    console.error('Failed to start auto attendance background worker:', cronErr instanceof Error ? cronErr.message : String(cronErr));
  });
}

let initPromise: Promise<void> | null = null;

export async function query(text: string, params?: any[]) {
  if (!dbInitialized) {
    // Share one initialization between concurrent first requests
    initPromise ??= initDb().finally(() => { initPromise = null; });
    await initPromise;
  }
  return pool.query(text, params);
}

export { pool };
