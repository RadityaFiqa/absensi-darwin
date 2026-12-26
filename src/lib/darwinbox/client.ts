import { postJson } from '@/lib/http';
import {
  DarwinboxDashboardResponse,
  DarwinboxVerifyFaceResponse,
  DarwinboxCheckInPayload,
  DarwinboxCheckInResponse,
  DarwinboxValidateResponse,
  hasCheckedInToday,
  hasCheckedOutToday,
} from './types';

class DarwinboxClient {
  private get baseApiUrl(): string {
    return process.env.NEXT_PUBLIC_API_BASE || 'https://insantangguh-bulog.darwinbox.com';
  }

  /**
   * Validate user token and UDID with Darwinbox
   */
  public async validateUser(token: string, udid: string): Promise<DarwinboxValidateResponse> {
    const targetUrl = `${this.baseApiUrl}/Mobileapi/index`;
    return postJson(targetUrl, { token, UDID: udid }, 30000);
  }

  /**
   * Fetch current dashboard clock-in/check-in status
   */
  public async getDashboardStatus(token: string): Promise<DarwinboxDashboardResponse> {
    const targetUrl = `${this.baseApiUrl}/attendance/AttendanceMobileApi/DashboardClockinCheckin`;
    return postJson(targetUrl, { token }, 30000);
  }

  /**
   * Verify face image with Darwinbox
   */
  public async verifyFace(token: string, imageBase64: string): Promise<DarwinboxVerifyFaceResponse> {
    const cleanImage = imageBase64.includes('base64,')
      ? imageBase64.split('base64,')[1]
      : imageBase64;

    const targetUrl = `${this.baseApiUrl}/attendance/attendanceMobileApi/verifyFace`;
    return postJson(targetUrl, { token, image: cleanImage }, 45000);
  }

  /**
   * Submit check-in or check-out to Darwinbox
   */
  public async submitCheckIn(payload: DarwinboxCheckInPayload): Promise<DarwinboxCheckInResponse> {
    const targetUrl = `${this.baseApiUrl}/Mobileapi/CheckInPost`;
    return postJson(targetUrl, payload, 30000);
  }

  /**
   * Reconcile attendance status after an ambiguous timeout
   * Checks if the expected action is actually reflected in the upstream record
   */
  public async reconcileAttendanceStatus(
    token: string,
    actionType: 1 | 2
  ): Promise<{ isRecorded: boolean; message: string; dashboardData: import('./types').DarwinboxDashboardData | null }> {
    try {
      console.log(`[RECONCILE] Performing post-timeout status check for action ${actionType === 1 ? 'CLOCK_IN' : 'CLOCK_OUT'}...`);
      const dash = await this.getDashboardStatus(token);
      if (dash.status === 1 && dash.message) {
        const d = dash.message;
        const hasCheckedIn = hasCheckedInToday(d);
        const hasCheckedOut = hasCheckedOutToday(d);

        if (actionType === 1 && hasCheckedIn) {
          return {
            isRecorded: true,
            message: `Clock In confirmed recorded on server at ${d.check_in_time || d.first_check_in_time}`,
            dashboardData: d,
          };
        }

        if (actionType === 2 && hasCheckedOut) {
          return {
            isRecorded: true,
            message: `Clock Out confirmed recorded on server at ${d.check_out_time}`,
            dashboardData: d,
          };
        }

        return {
          isRecorded: false,
          message: 'Upstream record indicates punch was NOT registered before timeout',
          dashboardData: d,
        };
      }
      return {
        isRecorded: false,
        message: 'Unable to parse dashboard status during reconciliation',
        dashboardData: null,
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error('[RECONCILE] Reconciliation lookup failed:', errMsg);
      return {
        isRecorded: false,
        message: `Reconciliation query error: ${errMsg}`,
        dashboardData: null,
      };
    }
  }
}

export const darwinboxClient = new DarwinboxClient();
export default darwinboxClient;
