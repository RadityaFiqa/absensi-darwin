import { NextResponse } from 'next/server';
import type { Response as ImpersResponse } from 'impers';
import { createSession, postJson, UpstreamHttpError } from '@/lib/http';
import { query } from '@/lib/db';
import { validateAndSyncUser } from '@/lib/auth-server';
import { logActivity, getClientDetails } from '@/lib/logger';

// @ts-ignore
import QrCodeReader from 'qrcode-reader';
import { Jimp } from 'jimp';

async function decodeQrCode(base64Data: string): Promise<string> {
  return new Promise(async (resolve, reject) => {
    try {
      const base64Str = base64Data.split('base64,')[1] || base64Data;
      const buffer = Buffer.from(base64Str, 'base64');
      
      const image = await Jimp.read(buffer);
      
      // Preprocess image: convert transparent/semi-transparent pixels to solid white
      const data = image.bitmap.data;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha < 200) {
          // Transparent / Semi-transparent -> Solid White
          data[i] = 255;
          data[i + 1] = 255;
          data[i + 2] = 255;
          data[i + 3] = 255;
        } else {
          // Ensure opaque
          data[i + 3] = 255;
        }
      }
      
      const qr = new QrCodeReader();
      qr.callback = function(err: any, value: any) {
        if (err) {
          reject(err);
        } else if (!value || !value.result) {
          reject(new Error('QR reader completed but returned no value'));
        } else {
          resolve(value.result);
        }
      };
      
      qr.decode(image.bitmap);
    } catch (error) {
      reject(error);
    }
  });
}

const DARWINBOX_BASE = 'https://insantangguh-bulog.darwinbox.com';
/** Per-request timeout for each SSO hop (seconds). */
const SSO_STEP_TIMEOUT_S = 15;

/** Log how long each step of the login flow takes, to find slow hops. */
function createStepTimer(flow: string) {
  const start = Date.now();
  return async function timed<T>(step: string, fn: () => Promise<T>): Promise<T> {
    const t0 = Date.now();
    try {
      const result = await fn();
      const status = (result as any)?.status;
      console.log(`[${flow}] ${step}: ${Date.now() - t0}ms${typeof status === 'number' ? ` (HTTP ${status})` : ''} | total ${Date.now() - start}ms`);
      return result;
    } catch (err) {
      console.error(`[${flow}] ${step}: FAILED after ${Date.now() - t0}ms | total ${Date.now() - start}ms:`, (err as Error)?.message);
      throw err;
    }
  };
}
const FORM_HEADERS = { 'Content-Type': 'application/x-www-form-urlencoded' };

/** Throw (like axios' validateStatus 200-399 did) on 4xx/5xx responses. */
function assertOk(res: ImpersResponse, step: string): ImpersResponse {
  if (res.status < 200 || res.status >= 400) {
    throw new UpstreamHttpError(`${step} failed with status code ${res.status}`, {
      response: { status: res.status, data: res.text },
    });
  }
  return res;
}

/** Absolute URL of the response's Location header, or null. */
function locationOf(res: ImpersResponse): string | null {
  const loc = res.headers.get('location');
  return loc ? new URL(loc, res.url || DARWINBOX_BASE).toString() : null;
}

async function performSsoLoginAndGetToken(username: string, password: string): Promise<{ token: string | null; userDetails: any | null; error: string | null }> {
  // One impersonated browser session for the whole SSO flow: it keeps the
  // cookie jar across darwinbox and the ADFS/SAML domain. Redirects are
  // followed manually (as before) so intermediate Location headers can be read.
  const client = createSession(SSO_STEP_TIMEOUT_S);
  const timed = createStepTimer('SSO FLOW');
  const get = async (url: string, headers: Record<string, string> = {}, step = 'GET') =>
    assertOk(await timed(step, () => client.get(url, { headers, allowRedirects: false })), step);
  const postForm = async (url: string, body: URLSearchParams | Record<string, string>, headers: Record<string, string> = {}, step = 'POST') =>
    assertOk(
      await timed(step, () => client.post(url, { content: new URLSearchParams(body).toString(), headers: { ...FORM_HEADERS, ...headers }, allowRedirects: false })),
      step
    );

  try {
    const loginUrl = `${DARWINBOX_BASE}/user/login`;
    await get(loginUrl, {}, 'Login page');

    const adfsPostUrl = `${DARWINBOX_BASE}/user/adfs/login`;
    const adfsResponse = await postForm(adfsPostUrl, {
      'UserLogin[SSOpage]': 'a6971d9fd10ec9498386847',
      'UserLogin[SSOtype]': 'saml'
    }, { 'Referer': loginUrl }, 'ADFS login');

    let redirectUrl = locationOf(adfsResponse);
    if (!redirectUrl) {
      return { token: null, userDetails: null, error: 'Failed to follow SSO redirection URL' };
    }

    let ssoResponse = await get(redirectUrl, { 'Referer': loginUrl }, 'SSO redirect');

    while ([301, 302, 303, 307].includes(ssoResponse.status)) {
      const nextRedir = locationOf(ssoResponse);
      if (!nextRedir) break;
      const referer = redirectUrl;
      redirectUrl = nextRedir;
      ssoResponse = await get(redirectUrl, { 'Referer': referer }, 'SSO redirect');
    }

    const ssoUrl = ssoResponse.url || redirectUrl;
    const html = ssoResponse.text;
    const authStateMatch = html.match(/name="AuthState"\s+value="([^"]+)"/);
    if (!authStateMatch) {
      return { token: null, userDetails: null, error: 'Could not find AuthState value in SSO page. Check credentials or site status.' };
    }
    const authState = authStateMatch[1].replace(/&amp;/g, '&');
    const formActionMatch = html.match(/<form[^>]+action="([^"]+)"/);
    const formActionUrl = formActionMatch ? new URL(formActionMatch[1].replace(/&amp;/g, '&'), ssoUrl).toString() : ssoUrl;

    const ssoPostResponse = await postForm(formActionUrl, {
      'AuthState': authState,
      'username': username,
      'password': password
    }, { 'Referer': ssoUrl }, 'SSO credentials');

    const ssoPostHtml = ssoPostResponse.text;
    if (ssoPostHtml.includes('Username atau password salah') || ssoPostHtml.includes('salah') || ssoPostHtml.includes('invalid') || ssoPostHtml.includes('Password salah')) {
      return { token: null, userDetails: null, error: 'Username atau password SSO Bulog salah.' };
    }

    const samlResponseMatch = ssoPostHtml.match(/name="SAMLResponse"\s+value="([^"]+)"/);
    if (!samlResponseMatch) {
      return { token: null, userDetails: null, error: 'Gagal login: Username/Password SSO salah atau akun terkunci.' };
    }
    const samlResponse = samlResponseMatch[1];
    const relayStateMatch = ssoPostHtml.match(/name="RelayState"\s+value="([^"]+)"/);
    const relayState = relayStateMatch ? relayStateMatch[1] : '';

    const acsFormActionMatch = ssoPostHtml.match(/<form[^>]+action="([^"]+)"/);
    if (!acsFormActionMatch) {
      return { token: null, userDetails: null, error: 'Could not find ACS action endpoint in SAML response form.' };
    }
    const acsUrl = new URL(acsFormActionMatch[1].replace(/&amp;/g, '&'), ssoUrl).toString();

    const acsPayload: Record<string, string> = { SAMLResponse: samlResponse };
    if (relayState) {
      acsPayload.RelayState = relayState;
    }

    const acsResponse = await postForm(acsUrl, acsPayload, { 'Referer': ssoUrl }, 'SAML ACS');

    const nextUrl = locationOf(acsResponse);
    if (nextUrl) {
      const nextResponse = await get(nextUrl, { 'Referer': acsUrl }, 'Post-ACS redirect');

      const redirectHtml = nextResponse.text;
      const formMatch = redirectHtml.match(/<form[^>]+action="([^"]+)"/);
      if (formMatch) {
        const postRedirAction = new URL(formMatch[1].replace(/&amp;/g, '&'), nextUrl).toString();
        const inputMatches = redirectHtml.matchAll(/<input\s+type="hidden"\s+name="([^"]+)"\s+value="([^"]*)"/g);
        const redirParams = new URLSearchParams();
        for (const inputMatch of inputMatches) {
          redirParams.append(inputMatch[1], inputMatch[2].replace(/&amp;/g, '&'));
        }

        const finalRedirRes = await postForm(postRedirAction, redirParams, { 'Referer': nextUrl }, 'Final redirect form');

        const target = locationOf(finalRedirRes);
        if (target) {
          await get(target, {}, 'Final redirect');
        }
      }
    }

    const qrResponse = await get(`${DARWINBOX_BASE}/dashboard/mobileqrcode`, {}, 'QR code page');

    const qrHtml = qrResponse.text;
    console.log('[SSO FLOW] fetched QR Code Page, HTML length:', qrHtml ? qrHtml.length : 0);
    
    let base64Data = null;
    const splitParts = qrHtml.split('data:image/png;base64,');
    if (splitParts.length > 1) {
      base64Data = splitParts[1].split(/[>\s'"]/)[0];
    }

    console.log('[SSO FLOW] Parsed base64Data found:', !!base64Data, base64Data ? `Length: ${base64Data.length}, Prefix: ${base64Data.substring(0, 30)}` : '');

    if (!base64Data) {
      return { token: null, userDetails: null, error: 'Failed to find QR code on Darwinbox dashboard.' };
    }

    console.log('[SSO FLOW] Decoding QR Code...');
    const decodedValue = await timed('Decode QR', () => decodeQrCode(base64Data));

    const authData = await timed('Mobileapi/auth', () => postJson(`${DARWINBOX_BASE}/Mobileapi/auth`, { qrcode: decodedValue }, SSO_STEP_TIMEOUT_S * 1000));
    let token = authData.token;
    if (!token && authData.message) {
      if (typeof authData.message === 'string') {
        token = authData.message;
      } else if (typeof authData.message === 'object' && 'token' in authData.message) {
        token = authData.message.token;
      }
    }

    if (authData.status === 1 && token) {
      return { token, userDetails: authData.user_details, error: null };
    } else {
      return { token: null, userDetails: null, error: authData.message || 'Mobile access is not enabled or authentication rejected by Darwinbox.' };
    }

  } catch (err: any) {
    console.error('performSsoLoginAndGetToken Error:', err);
    const errMsg = (err && typeof err === 'object') ? (err.message || JSON.stringify(err)) : String(err);
    return { token: null, userDetails: null, error: errMsg || 'Network error authenticating with SSO Bulog.' };
  } finally {
    await client.close();
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { qrcode, username, password } = body;
    const udid = request.headers.get('x-udid') || '';

    const { ip, userAgent } = getClientDetails(request);

    // Flow 1: SSO credentials provided
    if (username && password) {
      const timed = createStepTimer('AUTH SSO');
      const loginResult = await timed('Darwinbox SSO login', () => performSsoLoginAndGetToken(username, password));

      if (loginResult.error || !loginResult.token || !loginResult.userDetails) {
        return NextResponse.json({ status: 0, error: loginResult.error || 'Gagal login via SSO' }, { status: 400 });
      }

      const { token, userDetails } = loginResult;

      // Upsert the user profile in the database and save credentials + session + udid
      const dbRes = await timed('DB upsert user', () => query(
        `INSERT INTO users (employee_no, name, email, department, designation, username, password, token, udid, is_active, role)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, 'EMPLOYEE')
         ON CONFLICT (employee_no) 
         DO UPDATE SET 
           name = EXCLUDED.name,
           email = EXCLUDED.email,
           department = EXCLUDED.department,
           designation = EXCLUDED.designation,
           username = EXCLUDED.username,
           password = EXCLUDED.password,
           token = EXCLUDED.token,
           udid = EXCLUDED.udid,
           updated_at = CURRENT_TIMESTAMP
         RETURNING id, employee_no, name, email, department, designation, role, is_active`,
        [
          userDetails.employee_no,
          userDetails.name,
          userDetails.email,
          userDetails.department || '',
          userDetails.designation || '',
          username,
          password,
          token,
          udid
        ]
      ));

      const localUser = dbRes.rows[0];

      // Record successful LOGIN activity
      await timed('DB log activity', () => logActivity(localUser.employee_no, 'LOGIN', 'Logged in via SSO Credentials', ip, userAgent));

      return NextResponse.json({
        status: 1,
        message: 'Login Success',
        token,
        user: localUser
      });
    }

    // Flow 2: QR code provided
    if (qrcode) {
      const base = process.env.NEXT_PUBLIC_API_BASE || 'https://insantangguh-bulog.darwinbox.com';
      const targetUrl = `${base}/Mobileapi/auth`;

      const data = await postJson(targetUrl, { qrcode }, 30000);
      
      let token = data.token;
      if (!token && data.message) {
        if (typeof data.message === 'string') {
          token = data.message;
        } else if (typeof data.message === 'object' && 'token' in data.message) {
          token = data.message.token;
        }
      }

      if (data.status === 1 && token) {
        const localUser = await validateAndSyncUser(token, udid);

        // Save token and udid to database for QR-authenticated user
        await query(
          'UPDATE users SET token = $1, udid = $2, updated_at = CURRENT_TIMESTAMP WHERE employee_no = $3',
          [token, udid, localUser.employee_no]
        );

        await logActivity(localUser.employee_no, 'LOGIN', 'Logged in via QR Code', ip, userAgent);

        return NextResponse.json({
          ...data,
          user: localUser,
        });
      }

      return NextResponse.json(data);
    }

    return NextResponse.json({ status: 0, error: 'Invalid request parameters' }, { status: 400 });

  } catch (error: any) {
    console.error('API Auth Proxy Error:', error);

    if (error.statusCode === 403 && error.employee_no) {
      try {
        const { ip, userAgent } = getClientDetails(request);
        await logActivity(error.employee_no, 'LOGIN', 'Gagal login: User tidak terdaftar atau tidak aktif', ip, userAgent);
      } catch (logErr) {
        console.error('Failed to log failed login attempt:', logErr);
      }
    }

    const status = error.statusCode || error.response?.status || 500;
    const errorData = error.response?.data || { success: false, message: error.message || 'Terjadi kesalahan pada server proxy' };
    return NextResponse.json(errorData, { status });
  }
}
