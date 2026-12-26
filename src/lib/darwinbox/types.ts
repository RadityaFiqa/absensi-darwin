export interface DarwinboxDashboardData {
  id: string;
  date: string;
  last_action: number; // 0 = not checked in, 1 = checked in, 2 = checked out
  button_stage: 'check_in' | 'check_out' | string;
  check_in_time: string | null;
  check_out_time: string | null;
  first_check_in_time: string | null;
}

/**
 * Darwinbox may send null, "" or omit these fields when there is no punch, so
 * check truthiness (same as the dashboard UI), never `!== null`.
 */
export function hasCheckedInToday(d: DarwinboxDashboardData): boolean {
  return Boolean(d.check_in_time || d.first_check_in_time);
}

export function hasCheckedOutToday(d: DarwinboxDashboardData): boolean {
  return Boolean(d.check_out_time);
}

export interface DarwinboxDashboardResponse {
  status: number;
  message: DarwinboxDashboardData;
  error?: string;
}

export interface DarwinboxVerifyFaceResponse {
  status: number;
  verification_result: number; // 1 = success, 0 = fail
  verification_id?: string;
  message: string;
  error?: string;
}

export interface DarwinboxCheckInPayload {
  latlng: string;
  verification_id: string;
  in_out: number; // 1 = check in, 2 = check out
  location_type: string;
  location: string; // base64 encoded string
  message: string;
  udid: string;
  token: string;
  checkin_id?: string;
}

export interface DarwinboxCheckInResponse {
  status: number;
  message: string;
  error?: string;
  checkin_id?: string;
}

export interface DarwinboxValidateResponse {
  status: number;
  message?: string;
  error?: string;
  user_details?: {
    employee_no: string;
    name: string;
    email: string;
    department: string;
    designation: string;
  };
}
