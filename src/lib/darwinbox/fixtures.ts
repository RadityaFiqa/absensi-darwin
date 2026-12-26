import {
  MockScenario,
  DarwinboxDashboardResponse,
  DarwinboxVerifyFaceResponse,
  DarwinboxCheckInPayload,
  DarwinboxCheckInResponse,
  DarwinboxValidateResponse,
} from './types';

// In-memory state for mock attendance simulation
interface MockUserState {
  checkedIn: boolean;
  checkedOut: boolean;
  checkInTime: string | null;
  checkOutTime: string | null;
  lastCheckinId: string;
}

const mockStateByUser: Record<string, MockUserState> = {};

function getOrCreateMockState(userKey: string): MockUserState {
  if (!mockStateByUser[userKey]) {
    mockStateByUser[userKey] = {
      checkedIn: false,
      checkedOut: false,
      checkInTime: null,
      checkOutTime: null,
      lastCheckinId: `mock-chk-${Date.now().toString(36)}`,
    };
  }
  return mockStateByUser[userKey];
}

export function resetMockState(userKey?: string) {
  if (userKey) {
    delete mockStateByUser[userKey];
  } else {
    for (const key of Object.keys(mockStateByUser)) {
      delete mockStateByUser[key];
    }
  }
}

/**
 * Generate mock Darwinbox validate user response
 */
export function getMockValidateUserResponse(
  token: string,
  udid: string,
  scenario: MockScenario
): DarwinboxValidateResponse {
  if (scenario === 'expired_session') {
    return {
      status: 0,
      message: 'Sesi kedaluwarsa atau token tidak valid',
      error: 'Invalid session token',
      is_mock: true,
    };
  }

  if (scenario === 'server_failure') {
    throw new Error('Upstream Darwinbox 500: Internal Server Error');
  }

  return {
    status: 1,
    message: 'User validated successfully',
    user_details: {
      employee_no: '0326056',
      name: 'RADITYA FIRMAN SYAPUTRA',
      email: 'xxx@perumbulog.onmicrosoft.com',
      department: 'IT',
      designation: 'Developer',
    },
    is_mock: true,
  };
}

/**
 * Generate mock Darwinbox dashboard response
 */
export function getMockDashboardResponse(
  token: string,
  scenario: MockScenario
): DarwinboxDashboardResponse {
  if (scenario === 'expired_session') {
    return {
      status: 0,
      error: 'Session expired. Please log in again.',
      message: {
        id: '',
        date: new Date().toISOString().split('T')[0],
        last_action: 0,
        button_stage: 'check_in',
        check_in_time: null,
        check_out_time: null,
        first_check_in_time: null,
      },
      is_mock: true,
    };
  }

  if (scenario === 'server_failure') {
    throw new Error('Upstream Darwinbox 500: Server error while fetching dashboard');
  }

  if (scenario === 'timeout') {
    const timeoutErr = new Error('timeout of 30000ms exceeded') as Error & { code?: string };
    timeoutErr.code = 'ECONNABORTED';
    throw timeoutErr;
  }

  const userKey = token || 'default';
  const state = getOrCreateMockState(userKey);

  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];

  let last_action = 0;
  let button_stage: 'check_in' | 'check_out' = 'check_in';

  if (state.checkedOut) {
    last_action = 2;
    button_stage = 'check_in';
  } else if (state.checkedIn) {
    last_action = 1;
    button_stage = 'check_out';
  }

  return {
    status: 1,
    message: {
      id: state.lastCheckinId,
      date: dateStr,
      last_action,
      button_stage,
      check_in_time: state.checkInTime,
      check_out_time: state.checkOutTime,
      first_check_in_time: state.checkInTime,
    },
    is_mock: true,
  };
}

/**
 * Generate mock Darwinbox face verification response
 */
export function getMockVerifyFaceResponse(
  token: string,
  imageBase64: string,
  scenario: MockScenario
): DarwinboxVerifyFaceResponse {
  if (scenario === 'expired_session') {
    return {
      status: 0,
      verification_result: 0,
      message: 'Token otentikasi tidak valid saat verifikasi wajah',
      is_mock: true,
    };
  }

  if (scenario === 'invalid_photo') {
    return {
      status: 0,
      verification_result: 0,
      message: 'Wajah tidak terdeteksi atau tingkat kemiripan di bawah ambang batas (Face match score: 32%)',
      error: 'Face verification failed: low confidence score',
      is_mock: true,
    };
  }

  if (scenario === 'timeout') {
    const timeoutErr = new Error('timeout of 45000ms exceeded in face verification') as Error & { code?: string };
    timeoutErr.code = 'ECONNABORTED';
    throw timeoutErr;
  }

  if (scenario === 'server_failure') {
    throw new Error('Darwinbox Face Service 503: Service Unavailable');
  }

  // Success scenario
  const verificationId = `mock-vf-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
  return {
    status: 1,
    verification_result: 1,
    verification_id: verificationId,
    message: 'Verifikasi wajah berhasil (Match confidence: 98.4%)',
    is_mock: true,
  };
}

/**
 * Generate mock Darwinbox check-in / check-out submission response
 */
export function getMockCheckInResponse(
  payload: DarwinboxCheckInPayload,
  scenario: MockScenario
): DarwinboxCheckInResponse {
  if (scenario === 'expired_session') {
    return {
      status: 0,
      message: 'Sesi telah kedaluwarsa. Presensi tidak tersimpan.',
      error: 'Invalid or expired session token',
      is_mock: true,
    };
  }

  if (scenario === 'duplicate_attendance') {
    return {
      status: 0,
      message: 'Anda sudah melakukan presensi ini sebelumnya untuk hari ini (Duplicate attendance rejected)',
      error: 'Duplicate attendance',
      is_mock: true,
    };
  }

  if (scenario === 'server_failure') {
    throw new Error('Darwinbox Mobileapi 500: Database lock or internal failure on punch registration');
  }

  if (scenario === 'timeout') {
    // Ambiguous timeout: the punch actually reached Darwinbox in the background!
    // This allows reconciliation testing!
    const userKey = payload.token || 'default';
    const state = getOrCreateMockState(userKey);
    const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Makassar' });
    if (payload.in_out === 1) {
      state.checkedIn = true;
      state.checkInTime = nowTimeStr;
    } else {
      state.checkedOut = true;
      state.checkOutTime = nowTimeStr;
    }

    const timeoutErr = new Error('timeout of 30000ms exceeded during checkin submission') as Error & { code?: string };
    timeoutErr.code = 'ECONNABORTED';
    throw timeoutErr;
  }

  // Check state for duplicate in normal flow
  const userKey = payload.token || 'default';
  const state = getOrCreateMockState(userKey);

  if (payload.in_out === 1 && state.checkedIn) {
    return {
      status: 0,
      message: 'Pemberitahuan: Anda telah melakukan Clock In hari ini.',
      is_mock: true,
    };
  }

  if (payload.in_out === 2 && state.checkedOut) {
    return {
      status: 0,
      message: 'Pemberitahuan: Anda telah melakukan Clock Out hari ini.',
      is_mock: true,
    };
  }

  const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Makassar' });

  if (payload.in_out === 1) {
    state.checkedIn = true;
    state.checkInTime = nowTimeStr;
    return {
      status: 1,
      message: `Clock In Sukses tercatat pada ${nowTimeStr} WITA [MOCK]`,
      checkin_id: state.lastCheckinId,
      is_mock: true,
    };
  } else {
    state.checkedOut = true;
    state.checkOutTime = nowTimeStr;
    return {
      status: 1,
      message: `Clock Out Sukses tercatat pada ${nowTimeStr} WITA [MOCK]`,
      checkin_id: state.lastCheckinId,
      is_mock: true,
    };
  }
}
