import { NextResponse } from 'next/server';
import { validateAndSyncUser } from '@/lib/auth-server';
import { logActivity, getClientDetails } from '@/lib/logger';
import { darwinboxClient } from '@/lib/darwinbox/client';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { latlng, verification_id, in_out, location_type, location, message, udid, token, checkin_id } = body;

    if (!token || !verification_id) {
      return NextResponse.json({ status: 0, error: 'Token and verification_id are required' }, { status: 400 });
    }

    // Validate user is active in database before performing checkin
    const localUser = await validateAndSyncUser(token, udid);

    const data = await darwinboxClient.submitCheckIn({
      latlng,
      verification_id,
      in_out,
      location_type: location_type || '1',
      location,
      message: message || '',
      udid,
      token,
      checkin_id,
    });

    // Log the checkin/checkout success
    if (data && data.status === 1) {
      const isMock = darwinboxClient.isMockMode;
      const action = in_out === 2 ? (isMock ? 'MOCK_CLOCK_OUT' : 'CLOCK_OUT') : (isMock ? 'MOCK_CLOCK_IN' : 'CLOCK_IN');
      let locText = '';
      try {
        locText = Buffer.from(location, 'base64').toString('utf-8');
      } catch (e) {
        locText = location;
      }
      const { ip, userAgent } = getClientDetails(request);
      const prefix = isMock ? '[MOCK] ' : '';
      await logActivity(
        localUser.employee_no,
        action,
        `${prefix}${in_out === 2 ? 'Clock Out' : 'Clock In'} sukses di: ${locText} (${latlng})`,
        ip,
        userAgent
      );
    }

    return NextResponse.json(data);
  } catch (error: any) {
    console.error('API CheckIn Proxy Error:', error.message);
    const status = error.statusCode || error.response?.status || 500;
    const errorData = error.response?.data || { success: false, message: error.message || 'Terjadi kesalahan pada server proxy' };
    return NextResponse.json(errorData, { status });
  }
}
