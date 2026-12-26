import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { darwinboxClient } from '@/lib/darwinbox/client';
import { MockScenario } from '@/lib/darwinbox/types';

const AVAILABLE_SCENARIOS: Array<{ id: MockScenario; name: string; description: string }> = [
  {
    id: 'success',
    name: 'Berhasil (Success)',
    description: 'Presensi dan verifikasi wajah berhasil sukses seperti kondisi normal upstream.',
  },
  {
    id: 'expired_session',
    name: 'Sesi Kedaluwarsa (Expired Session)',
    description: 'Menirukan respon Darwinbox ketika token otentikasi kedaluwarsa atau invalid.',
  },
  {
    id: 'invalid_photo',
    name: 'Foto Tidak Valid / Wajah Gagal (Invalid Photo)',
    description: 'Menirukan respon Darwinbox verifikasi wajah gagal (confidence score rendah / wajah tidak cocok).',
  },
  {
    id: 'duplicate_attendance',
    name: 'Presensi Duplikat (Duplicate Attendance)',
    description: 'Menirukan penolakan Darwinbox jika karyawan sudah pernah melakukan absensi pada slot waktu tersebut.',
  },
  {
    id: 'timeout',
    name: 'Batas Waktu Timeout (Submission Timeout)',
    description: 'Menirukan ECONNABORTED / gateway timeout, memicu rekonsiliasi status presensi otomatis.',
  },
  {
    id: 'server_failure',
    name: 'Gangguan Server Upstream (Server Failure)',
    description: 'Menirukan HTTP 500/503 kegagalan sistem upstream Darwinbox.',
  },
];

// GET /api/jobs/mock-scenario - Get current scenario and available scenarios
export async function GET(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    return NextResponse.json({
      success: true,
      is_mock_mode: darwinboxClient.isMockMode,
      active_scenario: darwinboxClient.mockScenario,
      scenarios: AVAILABLE_SCENARIOS,
    });
  } catch (error: any) {
    console.error('GET /api/jobs/mock-scenario Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal mengambil scenario' }, { status: 500 });
  }
}

// POST /api/jobs/mock-scenario - Switch current mock scenario
export async function POST(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    const body = await request.json();
    const { scenario } = body;

    const validIds = AVAILABLE_SCENARIOS.map((s) => s.id);
    if (!validIds.includes(scenario)) {
      return NextResponse.json({
        success: false,
        message: `Scenario tidak valid: ${scenario}. Pilihan: ${validIds.join(', ')}`,
      }, { status: 400 });
    }

    darwinboxClient.setMockScenario(scenario);

    return NextResponse.json({
      success: true,
      message: `Scenario mock berhasil diubah ke: ${scenario}`,
      active_scenario: darwinboxClient.mockScenario,
      is_mock_mode: darwinboxClient.isMockMode,
    });
  } catch (error: any) {
    console.error('POST /api/jobs/mock-scenario Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal mengatur scenario' }, { status: 500 });
  }
}
