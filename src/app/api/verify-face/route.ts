import { NextResponse } from 'next/server';
import { darwinboxClient } from '@/lib/darwinbox/client';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { token, image } = body;

    if (!token || !image) {
      return NextResponse.json({ status: 0, error: 'Token and image are required' }, { status: 400 });
    }

    const data = await darwinboxClient.verifyFace(token, image);
    return NextResponse.json(data);
  } catch (error: any) {
    console.error('API Face Verification Proxy Error:', error.message);
    const status = error.statusCode || error.response?.status || 500;
    const errorData = error.response?.data || { error: error.message || 'Terjadi kesalahan pada server proxy' };
    return NextResponse.json(errorData, { status });
  }
}
