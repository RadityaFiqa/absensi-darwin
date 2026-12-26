import { Pool } from 'pg';

let globalPool = (global as any).pgPool;
if (!globalPool) {
  globalPool = new Pool({
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || '5432'),
  });
  (global as any).pgPool = globalPool;
}

const pool = globalPool;

// Automatically configure Makassar (GMT+8) timezone for all queries in the connection pool
pool.on('connect', (client: any) => {
  client.query("SET timezone = 'Asia/Makassar';").catch((err: any) => {
    console.error('Failed to set timezone on pool connection:', err.message);
  });
});

let dbInitialized = false;

async function initDb() {
  if (dbInitialized) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Create users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        employee_no VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        department VARCHAR(255),
        designation VARCHAR(255),
        role VARCHAR(50) NOT NULL DEFAULT 'EMPLOYEE',
        is_active BOOLEAN NOT NULL DEFAULT true,
        username VARCHAR(255),
        password VARCHAR(255),
        token VARCHAR(255),
        udid VARCHAR(255),
        default_image TEXT,
        cutoff_clockin VARCHAR(5) DEFAULT '07:30',
        cutoff_checkout VARCHAR(5) DEFAULT '17:00',
        auto_attendance BOOLEAN DEFAULT false,
        preferred_location_id INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Ensure columns exist in case the table was created before
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(255)');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS password VARCHAR(255)');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS token VARCHAR(255)');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS udid VARCHAR(255)');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS default_image TEXT');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS cutoff_clockin VARCHAR(5) DEFAULT \'07:30\'');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS cutoff_checkout VARCHAR(5) DEFAULT \'17:00\'');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_attendance BOOLEAN DEFAULT false');
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_location_id INT');

    // Create activity_logs table
    await client.query(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id SERIAL PRIMARY KEY,
        employee_no VARCHAR(50) NOT NULL,
        action VARCHAR(50) NOT NULL,
        description TEXT,
        ip_address VARCHAR(100),
        user_agent TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create locations table
    await client.query(`
      CREATE TABLE IF NOT EXISTS locations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        address TEXT,
        latitude DOUBLE PRECISION NOT NULL,
        longitude DOUBLE PRECISION NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Seed admin user
    await client.query(`
      INSERT INTO users (employee_no, name, email, department, designation, role, is_active)
      VALUES ('0326056', 'RADITYA FIRMAN SYAPUTRA', 'xxx@perumbulog.onmicrosoft.com', 'IT', 'Developer', 'ADMIN', true)
      ON CONFLICT (employee_no) DO UPDATE SET is_active = true, role = 'ADMIN'
    `);

    // Seed default locations if table is empty
    const locationsCount = await client.query('SELECT count(*) FROM locations');
    if (parseInt(locationsCount.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO locations (name, address, latitude, longitude, is_active)
        VALUES 
        ('Gudang BULOG Pantai Hambawang Timur', 'Gudang BULOG Pantai Hambawang Timur\nKabupaten Hulu Sungai Tengah\nKalimantan Selatan', -2.6411002644013295, 115.33504681162752, true),
        ('Gudang BULOG Andang', 'Gudang BULOG Andang\nKabupaten Hulu Sungai Tengah\nKalimantan Selatan', -2.6810775314690543, 115.32615174419966, true)
      `);
    }

    // 1. Create user_photos table for photo gallery
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_photos (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        photo_name VARCHAR(255) NOT NULL,
        photo_data TEXT NOT NULL,
        file_type VARCHAR(50) NOT NULL DEFAULT 'image/jpeg',
        file_size INT NOT NULL DEFAULT 0,
        is_enabled BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_user_photos_user ON user_photos (user_id)');

    // Backfill user_photos from existing users.default_image if user has no photos yet
    await client.query(`
      INSERT INTO user_photos (user_id, photo_name, photo_data, file_type, file_size, is_enabled)
      SELECT id, 'Selfie Utama (Default)', default_image, 'image/jpeg', LENGTH(default_image), true
      FROM users
      WHERE default_image IS NOT NULL 
        AND default_image != ''
        AND id NOT IN (SELECT DISTINCT user_id FROM user_photos)
      ON CONFLICT DO NOTHING
    `);

    // 2. Create attendance_schedules table
    await client.query(`
      CREATE TABLE IF NOT EXISTS attendance_schedules (
        id SERIAL PRIMARY KEY,
        user_id INT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        is_enabled BOOLEAN NOT NULL DEFAULT false,
        checkin_enabled BOOLEAN NOT NULL DEFAULT true,
        checkin_start_time VARCHAR(5) NOT NULL DEFAULT '07:45',
        checkout_enabled BOOLEAN NOT NULL DEFAULT true,
        checkout_start_time VARCHAR(5) NOT NULL DEFAULT '17:00',
        working_days VARCHAR(50) NOT NULL DEFAULT '1,2,3,4,5',
        timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Makassar',
        window_minutes INT NOT NULL DEFAULT 10,
        preferred_location_id INT REFERENCES locations(id) ON DELETE SET NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Backfill attendance_schedules from existing users settings
    await client.query(`
      INSERT INTO attendance_schedules (
        user_id, is_enabled, checkin_enabled, checkin_start_time, 
        checkout_enabled, checkout_start_time, preferred_location_id
      )
      SELECT 
        id, COALESCE(auto_attendance, false), true, COALESCE(cutoff_clockin, '07:45'), 
        true, COALESCE(cutoff_checkout, '17:00'), preferred_location_id
      FROM users
      WHERE id NOT IN (SELECT user_id FROM attendance_schedules)
      ON CONFLICT (user_id) DO NOTHING
    `);

    // 3. Create attendance_jobs table with UNIQUE(user_id, job_date, attendance_type)
    await client.query(`
      CREATE TABLE IF NOT EXISTS attendance_jobs (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        attendance_type VARCHAR(20) NOT NULL,
        job_date DATE NOT NULL,
        window_start_time TIMESTAMP WITH TIME ZONE NOT NULL,
        window_end_time TIMESTAMP WITH TIME ZONE NOT NULL,
        scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
        photo_id INT REFERENCES user_photos(id) ON DELETE SET NULL,
        location_id INT REFERENCES locations(id) ON DELETE SET NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
        attempts INT NOT NULL DEFAULT 0,
        max_attempts INT NOT NULL DEFAULT 3,
        last_error TEXT,
        is_mock BOOLEAN NOT NULL DEFAULT false,
        result_details JSONB,
        executed_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_attendance_jobs_user_date_type UNIQUE (user_id, job_date, attendance_type)
      )
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_attendance_jobs_status_scheduled ON attendance_jobs (status, scheduled_time)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_attendance_jobs_user_date ON attendance_jobs (user_id, job_date)');

    await client.query('COMMIT');
    dbInitialized = true;
    console.log('Database initialized successfully and migrations applied.');
    
    // Start background auto-attendance checker worker
    import('./attendance-cron').then(({ startAttendanceCron }) => {
      startAttendanceCron();
    }).catch((cronErr: unknown) => {
      console.error('Failed to start auto attendance background worker:', cronErr instanceof Error ? cronErr.message : String(cronErr));
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Database migration/initialization error:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function query(text: string, params?: any[]) {
  if (!dbInitialized) {
    await initDb();
  }
  return pool.query(text, params);
}

export { pool };
