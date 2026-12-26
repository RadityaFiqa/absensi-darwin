import { query } from './db';
import { darwinboxClient } from './darwinbox/client';
import { UpstreamHttpError } from './http';

export interface DarwinboxUser {
  employee_no: string;
  name: string;
  email: string;
  department: string;
  designation: string;
}

export interface LocalUser extends DarwinboxUser {
  id: number;
  role: 'ADMIN' | 'SUPERVISOR' | 'EMPLOYEE';
  is_active: boolean;
  cutoff_clockin?: string;
  cutoff_checkout?: string;
  auto_attendance?: boolean;
  preferred_location_id?: number | null;
  has_image?: boolean;
  default_image?: string | null;
}

/**
 * Custom error class representing a Forbidden action (e.g. user inactive or unregistered)
 */
export class AuthForbiddenError extends Error {
  statusCode: number;
  employee_no?: string;

  constructor(message: string, employee_no?: string) {
    super(message);
    this.name = 'AuthForbiddenError';
    this.statusCode = 403;
    this.employee_no = employee_no;
  }
}

/** Darwinbox rejected the token: the session is really over (HTTP 401). */
export class AuthInvalidError extends Error {
  statusCode = 401;
  constructor(message: string) {
    super(message);
    this.name = 'AuthInvalidError';
  }
}

/**
 * Darwinbox could not be reached or answered with an error that says nothing
 * about the token (timeout, Cloudflare block, 5xx). Reported as 503 so the
 * client keeps the session instead of logging out.
 */
export class AuthUnavailableError extends Error {
  statusCode = 503;
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'AuthUnavailableError';
  }
}

// Every API call re-validates the token with Darwinbox. A short cache of
// successful checks avoids a burst of upstream calls per page load, which is
// what gets requests blocked or timed out (and used to log users out).
const SESSION_CACHE_TTL_MS = 5 * 60 * 1000;
const sessionCache = new Map<string, { user: LocalUser; expires: number }>();

/**
 * Validates a token and UDID with Darwinbox, and checks local database registration.
 * Updates local database user details automatically on success.
 */
export async function validateAndSyncUser(token: string, udid: string): Promise<LocalUser> {
  if (!token) {
    throw new AuthInvalidError('Token is required');
  }

  const cacheKey = `${token}|${udid}`;
  const cached = sessionCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    return cached.user;
  }

  try {
    let data;
    try {
      data = await darwinboxClient.validateUser(token, udid);
    } catch (err) {
      const status = err instanceof UpstreamHttpError ? err.response?.status : undefined;
      // Logged so a rejected session can be told apart from a blocked request.
      const body = err instanceof UpstreamHttpError ? err.response?.data : undefined;
      console.error(
        `[auth] Darwinbox validate failed: status=${status ?? 'none'} udid=${udid ? 'set' : 'empty'} body=${
          typeof body === 'string' ? body.slice(0, 200) : JSON.stringify(body ?? null).slice(0, 200)
        }`
      );
      if (status === 401) {
        throw new AuthInvalidError('Sesi Darwinbox tidak valid atau sudah berakhir');
      }
      throw new AuthUnavailableError(
        'Server Darwinbox sedang tidak dapat dihubungi. Silakan coba lagi.',
        err
      );
    }

    if (!data || data.status !== 1 || !data.user_details) {
      const errMsg = data?.message || data?.error || 'Darwinbox authentication failed';
      throw new AuthInvalidError(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
    }

    const details: DarwinboxUser = data.user_details;
    const { employee_no, name, email, department, designation } = details;

    // Search local database
    const dbRes = await query(
      'SELECT id, employee_no, name, email, department, designation, role, is_active, default_image, cutoff_clockin, cutoff_checkout, auto_attendance, preferred_location_id FROM users WHERE employee_no = $1',
      [employee_no]
    );

    if (dbRes.rowCount === 0) {
      throw new AuthForbiddenError('User tidak terdaftar atau tidak aktif', employee_no);
    }

    const localUser: LocalUser = dbRes.rows[0];
    if (!localUser.is_active) {
      throw new AuthForbiddenError('User tidak terdaftar atau tidak aktif', employee_no);
    }

    // Update/Sync local user data with Darwinbox details
    await query(
      `UPDATE users 
       SET name = $1, email = $2, department = $3, designation = $4, updated_at = CURRENT_TIMESTAMP
       WHERE employee_no = $5`,
      [name, email, department, designation, employee_no]
    );

    const { default_image, ...userData } = localUser;
    const has_image = default_image !== null && default_image !== '';

    const result: LocalUser = {
      ...userData,
      has_image,
      name,
      email,
      department,
      designation,
    };
    sessionCache.set(cacheKey, { user: result, expires: Date.now() + SESSION_CACHE_TTL_MS });
    if (sessionCache.size > 500) {
      const now = Date.now();
      for (const [k, v] of sessionCache) if (v.expires <= now) sessionCache.delete(k);
    }
    return result;
  } catch (error: any) {
    sessionCache.delete(cacheKey);
    if (error instanceof AuthForbiddenError) {
      throw error;
    }
    // Handle standard network error or timeout
    console.error('validateAndSyncUser Error:', error.message);
    throw error;
  }
}

/** Darwinbox session token from the `Authorization: Bearer <token>` header, or null. */
export function getBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  return authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
}

/**
 * Standard utility to parse session and resolve current user context from incoming NextRequest headers
 */
export async function getSessionUser(request: Request): Promise<LocalUser | null> {
  const authHeader = request.headers.get('authorization');
  const udid = request.headers.get('x-udid') || '';

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.substring(7);
  try {
    return await validateAndSyncUser(token, udid);
  } catch (err) {
    console.error('getSessionUser Error:', err);
    // Only a rejected token or an unregistered user means "not signed in".
    // Upstream outages are rethrown so the route answers 5xx, not 401.
    if (err instanceof AuthInvalidError || err instanceof AuthForbiddenError) {
      return null;
    }
    throw err;
  }
}
