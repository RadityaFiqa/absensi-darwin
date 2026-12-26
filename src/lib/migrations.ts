import type { PoolClient } from 'pg';

/**
 * Database schema + migrations, applied automatically on server start.
 *
 * Rules (safe for a database that already holds data):
 * - Additive only: missing tables, columns and indexes are created. Nothing is
 *   ever dropped, renamed or retyped, and existing rows are never deleted.
 * - SCHEMA describes the tables the code needs. Every start compares it with the
 *   live database and adds whatever is missing, so an older database is brought
 *   up to date. Columns no longer in SCHEMA (e.g. attendance_jobs.is_mock) stay.
 * - DATA_MIGRATIONS (backfills/seeds) run exactly once each and are recorded in
 *   schema_migrations, so deleted data is never re-created on the next restart.
 * - A Postgres advisory lock makes concurrent starts (several processes, dev
 *   hot reloads) wait for each other instead of migrating twice.
 */

interface ColumnSpec {
  name: string;
  /** SQL type, e.g. 'VARCHAR(255)', 'SERIAL PRIMARY KEY' */
  type: string;
  notNull?: boolean;
  /** SQL default expression */
  default?: string;
  /** e.g. 'users(id) ON DELETE CASCADE' */
  references?: string;
  unique?: boolean;
}

interface TableSpec {
  name: string;
  columns: ColumnSpec[];
  /** Unique indexes: [indexName, columns] (also what ON CONFLICT relies on) */
  uniqueIndexes?: Array<[string, string[]]>;
  indexes?: Array<[string, string[]]>;
}

const TS = 'TIMESTAMP WITH TIME ZONE';

export const SCHEMA: TableSpec[] = [
  {
    name: 'users',
    columns: [
      { name: 'id', type: 'SERIAL PRIMARY KEY' },
      { name: 'employee_no', type: 'VARCHAR(50)', notNull: true },
      { name: 'name', type: 'VARCHAR(255)', notNull: true },
      { name: 'email', type: 'VARCHAR(255)', notNull: true },
      { name: 'department', type: 'VARCHAR(255)' },
      { name: 'designation', type: 'VARCHAR(255)' },
      { name: 'role', type: 'VARCHAR(50)', notNull: true, default: "'EMPLOYEE'" },
      { name: 'is_active', type: 'BOOLEAN', notNull: true, default: 'true' },
      { name: 'username', type: 'VARCHAR(255)' },
      { name: 'password', type: 'VARCHAR(255)' },
      { name: 'token', type: 'VARCHAR(255)' },
      { name: 'udid', type: 'VARCHAR(255)' },
      { name: 'default_image', type: 'TEXT' },
      { name: 'cutoff_clockin', type: 'VARCHAR(5)', default: "'07:30'" },
      { name: 'cutoff_checkout', type: 'VARCHAR(5)', default: "'17:00'" },
      { name: 'auto_attendance', type: 'BOOLEAN', default: 'false' },
      { name: 'preferred_location_id', type: 'INT' },
      { name: 'created_at', type: TS, default: 'CURRENT_TIMESTAMP' },
      { name: 'updated_at', type: TS, default: 'CURRENT_TIMESTAMP' },
    ],
    uniqueIndexes: [['users_employee_no_key', ['employee_no']]],
  },
  {
    name: 'activity_logs',
    columns: [
      { name: 'id', type: 'SERIAL PRIMARY KEY' },
      { name: 'employee_no', type: 'VARCHAR(50)', notNull: true },
      { name: 'action', type: 'VARCHAR(50)', notNull: true },
      { name: 'description', type: 'TEXT' },
      { name: 'ip_address', type: 'VARCHAR(100)' },
      { name: 'user_agent', type: 'TEXT' },
      { name: 'created_at', type: TS, default: 'CURRENT_TIMESTAMP' },
    ],
    indexes: [['idx_activity_logs_created_at', ['created_at']]],
  },
  {
    name: 'locations',
    columns: [
      { name: 'id', type: 'SERIAL PRIMARY KEY' },
      { name: 'name', type: 'VARCHAR(255)', notNull: true },
      { name: 'address', type: 'TEXT' },
      { name: 'latitude', type: 'DOUBLE PRECISION', notNull: true },
      { name: 'longitude', type: 'DOUBLE PRECISION', notNull: true },
      { name: 'is_active', type: 'BOOLEAN', notNull: true, default: 'true' },
      { name: 'created_at', type: TS, default: 'CURRENT_TIMESTAMP' },
      { name: 'updated_at', type: TS, default: 'CURRENT_TIMESTAMP' },
    ],
  },
  {
    name: 'user_photos',
    columns: [
      { name: 'id', type: 'SERIAL PRIMARY KEY' },
      { name: 'user_id', type: 'INT', notNull: true, references: 'users(id) ON DELETE CASCADE' },
      { name: 'photo_name', type: 'VARCHAR(255)', notNull: true },
      { name: 'photo_data', type: 'TEXT', notNull: true },
      { name: 'file_type', type: 'VARCHAR(50)', notNull: true, default: "'image/jpeg'" },
      { name: 'file_size', type: 'INT', notNull: true, default: '0' },
      { name: 'is_enabled', type: 'BOOLEAN', notNull: true, default: 'true' },
      { name: 'created_at', type: TS, default: 'CURRENT_TIMESTAMP' },
      { name: 'updated_at', type: TS, default: 'CURRENT_TIMESTAMP' },
    ],
    indexes: [['idx_user_photos_user', ['user_id']]],
  },
  {
    name: 'attendance_schedules',
    columns: [
      { name: 'id', type: 'SERIAL PRIMARY KEY' },
      { name: 'user_id', type: 'INT', notNull: true, references: 'users(id) ON DELETE CASCADE' },
      { name: 'is_enabled', type: 'BOOLEAN', notNull: true, default: 'false' },
      { name: 'checkin_enabled', type: 'BOOLEAN', notNull: true, default: 'true' },
      { name: 'checkin_start_time', type: 'VARCHAR(5)', notNull: true, default: "'07:45'" },
      { name: 'checkout_enabled', type: 'BOOLEAN', notNull: true, default: 'true' },
      { name: 'checkout_start_time', type: 'VARCHAR(5)', notNull: true, default: "'17:00'" },
      { name: 'working_days', type: 'VARCHAR(50)', notNull: true, default: "'1,2,3,4,5'" },
      { name: 'timezone', type: 'VARCHAR(50)', notNull: true, default: "'Asia/Makassar'" },
      { name: 'window_minutes', type: 'INT', notNull: true, default: '10' },
      { name: 'preferred_location_id', type: 'INT', references: 'locations(id) ON DELETE SET NULL' },
      { name: 'created_at', type: TS, default: 'CURRENT_TIMESTAMP' },
      { name: 'updated_at', type: TS, default: 'CURRENT_TIMESTAMP' },
    ],
    uniqueIndexes: [['attendance_schedules_user_id_key', ['user_id']]],
  },
  {
    name: 'attendance_jobs',
    columns: [
      { name: 'id', type: 'SERIAL PRIMARY KEY' },
      { name: 'user_id', type: 'INT', notNull: true, references: 'users(id) ON DELETE CASCADE' },
      { name: 'attendance_type', type: 'VARCHAR(20)', notNull: true },
      { name: 'job_date', type: 'DATE', notNull: true },
      { name: 'window_start_time', type: TS, notNull: true },
      { name: 'window_end_time', type: TS, notNull: true },
      { name: 'scheduled_time', type: TS, notNull: true },
      { name: 'photo_id', type: 'INT', references: 'user_photos(id) ON DELETE SET NULL' },
      { name: 'location_id', type: 'INT', references: 'locations(id) ON DELETE SET NULL' },
      { name: 'status', type: 'VARCHAR(30)', notNull: true, default: "'PENDING'" },
      { name: 'attempts', type: 'INT', notNull: true, default: '0' },
      { name: 'max_attempts', type: 'INT', notNull: true, default: '3' },
      { name: 'last_error', type: 'TEXT' },
      { name: 'result_details', type: 'JSONB' },
      { name: 'executed_at', type: TS },
      { name: 'created_at', type: TS, default: 'CURRENT_TIMESTAMP' },
      { name: 'updated_at', type: TS, default: 'CURRENT_TIMESTAMP' },
    ],
    uniqueIndexes: [['uq_attendance_jobs_user_date_type', ['user_id', 'job_date', 'attendance_type']]],
    indexes: [
      ['idx_attendance_jobs_status_scheduled', ['status', 'scheduled_time']],
      ['idx_attendance_jobs_user_date', ['user_id', 'job_date']],
    ],
  },
];

interface DataMigration {
  id: string;
  description: string;
  up: (client: PoolClient) => Promise<void>;
}

/** One-time data changes. Append new entries; never edit or reorder applied ones. */
export const DATA_MIGRATIONS: DataMigration[] = [
  {
    id: '2026-10-19-seed-default-locations',
    description: 'Seed default locations when the table is empty',
    up: async (client) => {
      const res = await client.query('SELECT count(*)::int AS n FROM locations');
      if (res.rows[0].n > 0) return;
      await client.query(`
        INSERT INTO locations (name, address, latitude, longitude, is_active)
        VALUES
        ('Gudang BULOG Pantai Hambawang Timur', 'Gudang BULOG Pantai Hambawang Timur\nKabupaten Hulu Sungai Tengah\nKalimantan Selatan', -2.6411002644013295, 115.33504681162752, true),
        ('Gudang BULOG Andang', 'Gudang BULOG Andang\nKabupaten Hulu Sungai Tengah\nKalimantan Selatan', -2.6810775314690543, 115.32615174419966, true)
      `);
    },
  },
  {
    id: '2026-10-19-backfill-user-photos',
    description: 'Copy users.default_image into the photo gallery for users without photos',
    up: async (client) => {
      await client.query(`
        INSERT INTO user_photos (user_id, photo_name, photo_data, file_type, file_size, is_enabled)
        SELECT id, 'Selfie Utama (Default)', default_image, 'image/jpeg', LENGTH(default_image), true
        FROM users
        WHERE default_image IS NOT NULL AND default_image != ''
          AND id NOT IN (SELECT DISTINCT user_id FROM user_photos)
      `);
    },
  },
  {
    id: '2026-10-19-backfill-attendance-schedules',
    description: 'Create attendance_schedules rows from legacy users settings',
    up: async (client) => {
      await client.query(`
        INSERT INTO attendance_schedules (
          user_id, is_enabled, checkin_enabled, checkin_start_time,
          checkout_enabled, checkout_start_time, preferred_location_id
        )
        SELECT id, COALESCE(auto_attendance, false), true, COALESCE(cutoff_clockin, '07:45'),
               true, COALESCE(cutoff_checkout, '17:00'), preferred_location_id
        FROM users
        WHERE id NOT IN (SELECT user_id FROM attendance_schedules)
        ON CONFLICT (user_id) DO NOTHING
      `);
    },
  },
];

/** Runs on every start: keeps the admin account active (insert or re-activate only). */
async function ensureAdminUser(client: PoolClient) {
  await client.query(`
    INSERT INTO users (employee_no, name, email, department, designation, role, is_active)
    VALUES ('0326056', 'RADITYA FIRMAN SYAPUTRA', 'xxx@perumbulog.onmicrosoft.com', 'IT', 'Developer', 'ADMIN', true)
    ON CONFLICT (employee_no) DO UPDATE SET is_active = true, role = 'ADMIN'
  `);
}

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

function columnDefinition(col: ColumnSpec, forAlter: boolean): string {
  let sql = `${ident(col.name)} ${col.type}`;
  if (col.default !== undefined) sql += ` DEFAULT ${col.default}`;
  // Adding NOT NULL without a default would fail on a table that already has rows
  if (col.notNull && (!forAlter || col.default !== undefined)) sql += ' NOT NULL';
  if (col.unique) sql += ' UNIQUE';
  if (col.references) sql += ` REFERENCES ${col.references}`;
  return sql;
}

export interface MigrationReport {
  createdTables: string[];
  addedColumns: string[];
  createdIndexes: string[];
  appliedDataMigrations: string[];
  warnings: string[];
}

/** Bring one table up to SCHEMA without touching existing data. */
async function ensureTable(client: PoolClient, table: TableSpec, report: MigrationReport) {
  const existing = await client.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`,
    [table.name]
  );

  if (existing.rowCount === 0) {
    const cols = table.columns.map((c) => '  ' + columnDefinition(c, false)).join(',\n');
    await client.query(`CREATE TABLE IF NOT EXISTS ${ident(table.name)} (\n${cols}\n)`);
    report.createdTables.push(table.name);
  } else {
    const have = new Set(existing.rows.map((r: { column_name: string }) => r.column_name));
    for (const col of table.columns) {
      if (have.has(col.name)) continue;
      await client.query(`ALTER TABLE ${ident(table.name)} ADD COLUMN IF NOT EXISTS ${columnDefinition(col, true)}`);
      report.addedColumns.push(`${table.name}.${col.name}`);
      if (col.notNull && col.default === undefined) {
        report.warnings.push(`${table.name}.${col.name} was added as NULLable (no default for existing rows)`);
      }
    }
  }

  for (const [indexName, cols] of table.uniqueIndexes || []) {
    const has = await hasUniqueOn(client, table.name, cols);
    if (has) continue;
    // Savepoint: duplicate rows make this fail, which must not abort the rest
    await client.query('SAVEPOINT uq');
    try {
      await client.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS ${ident(indexName)} ON ${ident(table.name)} (${cols.map(ident).join(', ')})`
      );
      await client.query('RELEASE SAVEPOINT uq');
      report.createdIndexes.push(indexName);
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT uq');
      report.warnings.push(
        `Could not create unique index ${indexName} on ${table.name}(${cols.join(', ')}): ${(err as Error).message}. ` +
        'Existing duplicate rows were left untouched; resolve them manually.'
      );
    }
  }

  for (const [indexName, cols] of table.indexes || []) {
    const res = await client.query(
      `SELECT 1 FROM pg_indexes WHERE schemaname = current_schema() AND indexname = $1`,
      [indexName]
    );
    if (res.rowCount) continue;
    await client.query(`CREATE INDEX IF NOT EXISTS ${ident(indexName)} ON ${ident(table.name)} (${cols.map(ident).join(', ')})`);
    report.createdIndexes.push(indexName);
  }
}

/** True when a unique constraint or unique index covers exactly these columns. */
async function hasUniqueOn(client: PoolClient, table: string, cols: string[]): Promise<boolean> {
  const res = await client.query(
    `SELECT array_agg(a.attname::text ORDER BY a.attname::text) AS cols
     FROM pg_index i
     JOIN pg_class t ON t.oid = i.indrelid
     JOIN pg_namespace n ON n.oid = t.relnamespace AND n.nspname = current_schema()
     JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(i.indkey)
     WHERE t.relname = $1 AND i.indisunique
     GROUP BY i.indexrelid`,
    [table]
  );
  const want = [...cols].sort().join(',');
  return res.rows.some((r: { cols: string[] }) => [...r.cols].sort().join(',') === want);
}

// Arbitrary constant key for pg_advisory_xact_lock ("absensi" schema lock)
const MIGRATION_LOCK_KEY = 482_015_331;

/**
 * Apply schema + pending data migrations in one transaction.
 * Safe to call on every start; does nothing when the database is up to date.
 */
export async function runMigrations(client: PoolClient): Promise<MigrationReport> {
  const report: MigrationReport = {
    createdTables: [],
    addedColumns: [],
    createdIndexes: [],
    appliedDataMigrations: [],
    warnings: [],
  };

  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id VARCHAR(255) PRIMARY KEY,
        description TEXT,
        applied_at ${TS} DEFAULT CURRENT_TIMESTAMP
      )
    `);

    for (const table of SCHEMA) {
      await ensureTable(client, table, report);
    }

    await ensureAdminUser(client);

    const applied = await client.query('SELECT id FROM schema_migrations');
    const done = new Set(applied.rows.map((r: { id: string }) => r.id));
    for (const m of DATA_MIGRATIONS) {
      if (done.has(m.id)) continue;
      await m.up(client);
      await client.query('INSERT INTO schema_migrations (id, description) VALUES ($1, $2)', [m.id, m.description]);
      report.appliedDataMigrations.push(m.id);
    }

    await client.query('COMMIT');
    return report;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}
