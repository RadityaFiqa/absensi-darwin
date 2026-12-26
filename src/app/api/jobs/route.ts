import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-server';
import { executeDueAttendanceJobs, planDailyJobsForUser } from '@/lib/attendance-worker';

// GET /api/jobs - List user attendance jobs (today and recent history)
export async function GET(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20', 10);

    const jobsRes = await query(
      `SELECT j.*, 
              p.photo_name, p.file_type,
              l.name as location_name
       FROM attendance_jobs j
       LEFT JOIN user_photos p ON p.id = j.photo_id
       LEFT JOIN locations l ON l.id = j.location_id
       WHERE j.user_id = $1
       ORDER BY j.job_date DESC, j.scheduled_time DESC
       LIMIT $2`,
      [caller.id, limit]
    );

    return NextResponse.json({
      success: true,
      jobs: jobsRes.rows,
    });
  } catch (error: any) {
    console.error('GET /api/jobs Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal mengambil riwayat pekerjaan absensi' }, { status: 500 });
  }
}

// POST /api/jobs/trigger - Trigger execution cycle manually for dev/review testing
export async function POST(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    // 1. Plan jobs for user
    await planDailyJobsForUser(caller.id);

    // 2. Run due jobs check
    const result = await executeDueAttendanceJobs();

    return NextResponse.json({
      success: true,
      message: 'Siklus eksekusi pekerja berhasil dijalankan',
      summary: result,
    });
  } catch (error: any) {
    console.error('POST /api/jobs Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal menjalankan siklus eksekusi' }, { status: 500 });
  }
}
