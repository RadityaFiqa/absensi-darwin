import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-server';

// PATCH /api/photos/[id] - Toggle enable/disable or update photo name
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    const { id } = await context.params;
    const photoId = parseInt(id, 10);
    if (isNaN(photoId)) {
      return NextResponse.json({ success: false, message: 'ID foto tidak valid' }, { status: 400 });
    }

    const body = await request.json();
    const { is_enabled, photo_name } = body;

    const fields: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (is_enabled !== undefined) {
      fields.push(`is_enabled = $${paramIndex++}`);
      params.push(Boolean(is_enabled));
    }

    if (photo_name !== undefined) {
      fields.push(`photo_name = $${paramIndex++}`);
      params.push(String(photo_name).trim());
    }

    if (fields.length === 0) {
      return NextResponse.json({ success: false, message: 'Tidak ada perubahan yang dikirim' }, { status: 400 });
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    params.push(photoId);
    params.push(caller.id);

    const updateRes = await query(
      `UPDATE user_photos 
       SET ${fields.join(', ')} 
       WHERE id = $${paramIndex++} AND user_id = $${paramIndex}
       RETURNING id, photo_name, file_type, file_size, is_enabled, updated_at`,
      params
    );

    if (updateRes.rowCount === 0) {
      return NextResponse.json({ success: false, message: 'Foto tidak ditemukan atau bukan milik Anda' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Status foto berhasil diperbarui',
      photo: updateRes.rows[0],
    });
  } catch (error: any) {
    console.error('PATCH /api/photos/[id] Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal memperbarui status foto' }, { status: 500 });
  }
}

// DELETE /api/photos/[id] - Delete photo from gallery
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    const { id } = await context.params;
    const photoId = parseInt(id, 10);
    if (isNaN(photoId)) {
      return NextResponse.json({ success: false, message: 'ID foto tidak valid' }, { status: 400 });
    }

    const deleteRes = await query(
      `DELETE FROM user_photos 
       WHERE id = $1 AND user_id = $2 
       RETURNING id`,
      [photoId, caller.id]
    );

    if (deleteRes.rowCount === 0) {
      return NextResponse.json({ success: false, message: 'Foto tidak ditemukan atau bukan milik Anda' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Foto berhasil dihapus dari galeri',
    });
  } catch (error: any) {
    console.error('DELETE /api/photos/[id] Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal menghapus foto' }, { status: 500 });
  }
}
