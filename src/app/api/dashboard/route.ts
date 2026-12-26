import { NextResponse } from 'next/server';
import { validateAndSyncUser } from '@/lib/auth-server';
import { darwinboxClient } from '@/lib/darwinbox/client';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { token } = body;
    const udid = request.headers.get('x-udid') || '';

    if (!token) {
      return NextResponse.json({ status: 0, error: 'Token is required' }, { status: 400 });
    }

    // Validate and sync user locally
    const localUser = await validateAndSyncUser(token, udid);

    // 1. Fetch current dashboard status through Darwinbox client
    const attendanceData = await darwinboxClient.getDashboardStatus(token);

    // Automatic clock-in/out is handled only by the scheduled worker
    // (attendance-worker.ts), which respects working days, windows and the
    // verified photo gallery. The dashboard just reports status.

    return NextResponse.json({
      ...attendanceData,
      user: localUser,
    });
  } catch (error: any) {
    console.error('API Dashboard Proxy Error:', error.message);
    const status = error.statusCode || error.response?.status || 500;
    const errorData = error.response?.data || { success: false, message: error.message || 'Terjadi kesalahan pada server proxy' };
    return NextResponse.json(errorData, { status });
  }
}
