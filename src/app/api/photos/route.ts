import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-server';

// Allowed MIME types
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

interface UploadPhotoItem {
  name: string;
  data: string; // base64 data URL or raw base64
  type?: string;
  size?: number;
}

// GET /api/photos - List photos for the current user
export async function GET(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    const res = await query(
      `SELECT id, photo_name, file_type, file_size, is_enabled, created_at, photo_data 
       FROM user_photos 
       WHERE user_id = $1 
       ORDER BY created_at DESC`,
      [caller.id]
    );

    const photos = res.rows;
    const enabledCount = photos.filter((p: any) => p.is_enabled).length;

    return NextResponse.json({
      success: true,
      photos,
      total_count: photos.length,
      enabled_count: enabledCount,
    });
  } catch (error: any) {
    console.error('GET /api/photos Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal mengambil foto' }, { status: 500 });
  }
}

// POST /api/photos - Upload one or multiple photos
export async function POST(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    const body = await request.json();
    let photoItems: UploadPhotoItem[] = [];

    if (Array.isArray(body.photos)) {
      photoItems = body.photos;
    } else if (body.data) {
      photoItems = [{
        name: body.name || 'Selfie',
        data: body.data,
        type: body.type,
        size: body.size,
      }];
    }

    if (photoItems.length === 0) {
      return NextResponse.json({ success: false, message: 'Tidak ada foto yang diunggah' }, { status: 400 });
    }

    const insertedPhotos = [];

    for (const item of photoItems) {
      const { name, data } = item;
      if (!data || typeof data !== 'string') {
        continue;
      }

      // Detect MIME type
      let mimeType = item.type || 'image/jpeg';
      if (data.startsWith('data:image/png')) {
        mimeType = 'image/png';
      } else if (data.startsWith('data:image/jpeg') || data.startsWith('data:image/jpg')) {
        mimeType = 'image/jpeg';
      }

      if (!ALLOWED_MIME_TYPES.includes(mimeType.toLowerCase())) {
        return NextResponse.json({
          success: false,
          message: `Format file tidak didukung: ${mimeType}. Hanya diperbolehkan JPG atau PNG.`,
        }, { status: 400 });
      }

      // Estimate byte size from base64
      const base64Data = data.includes('base64,') ? data.split('base64,')[1] : data;
      const calculatedBytes = Math.ceil((base64Data.length * 3) / 4);
      const fileSize = item.size || calculatedBytes;

      if (fileSize > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json({
          success: false,
          message: `Ukuran file (${Math.round(fileSize / 1024)} KB) melebihi batas maksimum 5MB.`,
        }, { status: 400 });
      }

      // Insert into user_photos
      const photoName = name?.trim() || `Foto ${new Date().toLocaleDateString('id-ID')}`;
      const insertRes = await query(
        `INSERT INTO user_photos (user_id, photo_name, photo_data, file_type, file_size, is_enabled)
         VALUES ($1, $2, $3, $4, $5, true)
         RETURNING id, photo_name, file_type, file_size, is_enabled, created_at, photo_data`,
        [caller.id, photoName, data, mimeType, fileSize]
      );

      insertedPhotos.push(insertRes.rows[0]);

      // If user has no default_image, update it with this first photo
      await query(
        `UPDATE users 
         SET default_image = $1, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $2 AND (default_image IS NULL OR default_image = '')`,
        [data, caller.id]
      );
    }

    return NextResponse.json({
      success: true,
      message: `Berhasil mengunggah ${insertedPhotos.length} foto ke galeri`,
      photos: insertedPhotos,
    }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/photos Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal mengunggah foto' }, { status: 500 });
  }
}
