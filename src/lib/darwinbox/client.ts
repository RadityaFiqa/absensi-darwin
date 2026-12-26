import { postJson } from '@/lib/http';
import {
  MockScenario,
  DarwinboxDashboardResponse,
  DarwinboxVerifyFaceResponse,
  DarwinboxCheckInPayload,
  DarwinboxCheckInResponse,
  DarwinboxValidateResponse,
} from './types';
import {
  getMockDashboardResponse,
  getMockVerifyFaceResponse,
  getMockCheckInResponse,
  getMockValidateUserResponse,
} from './fixtures';

class DarwinboxClient {
  private _runtimeScenario: MockScenario | null = null;

  public get isMockMode(): boolean {
    // Default development execution to mock mode (true unless explicitly set to 'false')
    return process.env.MOCK_MODE !== 'false';
  }

  public get mockScenario(): MockScenario {
    if (this._runtimeScenario) {
      return this._runtimeScenario;
    }
    const envScenario = (process.env.MOCK_SCENARIO || 'success') as MockScenario;
    return envScenario;
  }

  public setMockScenario(scenario: MockScenario) {
    console.log(`[DARWINBOX MOCK] Switching active scenario to: ${scenario}`);
    this._runtimeScenario = scenario;
  }

  public resetMockScenario() {
    this._runtimeScenario = null;
  }

  private assertOutboundProductionAllowed(endpoint: string) {
    if (this.isMockMode) {
      const msg = `[OUTBOUND GUARD BLOCKED] Attempted outbound request to Darwinbox (${endpoint}) while MOCK_MODE is active. Request was blocked.`;
      console.warn(msg);
      throw new Error(msg);
    }
  }

  private get baseApiUrl(): string {
    return process.env.NEXT_PUBLIC_API_BASE || 'https://insantangguh-bulog.darwinbox.com';
  }

  /**
   * Validate user token and UDID with Darwinbox
   */
  public async validateUser(token: string, udid: string): Promise<DarwinboxValidateResponse> {
    if (this.isMockMode) {
      console.log(`[DARWINBOX MOCK] validateUser executing under scenario: ${this.mockScenario}`);
      return getMockValidateUserResponse(token, udid, this.mockScenario);
    }

    this.assertOutboundProductionAllowed('/Mobileapi/index');
    const targetUrl = `${this.baseApiUrl}/Mobileapi/index`;
    const data = await postJson(targetUrl, { token, UDID: udid }, 30000);
    return { ...data, is_mock: false };
  }

  /**
   * Fetch current dashboard clock-in/check-in status
   */
  public async getDashboardStatus(token: string): Promise<DarwinboxDashboardResponse> {
    if (this.isMockMode) {
      console.log(`[DARWINBOX MOCK] getDashboardStatus executing under scenario: ${this.mockScenario}`);
      return getMockDashboardResponse(token, this.mockScenario);
    }

    this.assertOutboundProductionAllowed('/attendance/AttendanceMobileApi/DashboardClockinCheckin');
    const targetUrl = `${this.baseApiUrl}/attendance/AttendanceMobileApi/DashboardClockinCheckin`;
    const data = await postJson(targetUrl, { token }, 30000);
    return { ...data, is_mock: false };
  }

  /**
   * Verify face image with Darwinbox
   */
  public async verifyFace(token: string, imageBase64: string): Promise<DarwinboxVerifyFaceResponse> {
    const cleanImage = imageBase64.includes('base64,')
      ? imageBase64.split('base64,')[1]
      : imageBase64;

    if (this.isMockMode) {
      console.log(`[DARWINBOX MOCK] verifyFace executing under scenario: ${this.mockScenario}`);
      return getMockVerifyFaceResponse(token, cleanImage, this.mockScenario);
    }

    this.assertOutboundProductionAllowed('/attendance/attendanceMobileApi/verifyFace');
    const targetUrl = `${this.baseApiUrl}/attendance/attendanceMobileApi/verifyFace`;
    const data = await postJson(targetUrl, { token, image: cleanImage }, 45000);
    return { ...data, is_mock: false };
  }

  /**
   * Submit check-in or check-out to Darwinbox
   */
  public async submitCheckIn(payload: DarwinboxCheckInPayload): Promise<DarwinboxCheckInResponse> {
    if (this.isMockMode) {
      console.log(`[DARWINBOX MOCK] submitCheckIn executing under scenario: ${this.mockScenario}`);
      return getMockCheckInResponse(payload, this.mockScenario);
    }

    this.assertOutboundProductionAllowed('/Mobileapi/CheckInPost');
    const targetUrl = `${this.baseApiUrl}/Mobileapi/CheckInPost`;
    const data = await postJson(targetUrl, payload, 30000);
    return { ...data, is_mock: false };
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
        const hasCheckedIn = d.check_in_time !== null || d.first_check_in_time !== null;
        const hasCheckedOut = d.check_out_time !== null;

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
