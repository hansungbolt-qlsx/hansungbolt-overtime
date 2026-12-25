import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { ST_KK_BUCKET, ST_KK_PATH, canKiemKeSt } from '@/lib/st-kk';

export const runtime = 'nodejs';

// Danh sách LOT của version đang mở — điện thoại tải 1 lần mỗi version rồi tra tại chỗ khi quét.
export async function GET() {
  if (!canKiemKeSt(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const { data, error } = await supabaseAdmin.storage.from(ST_KK_BUCKET).download(ST_KK_PATH);
  if (error || !data) return NextResponse.json({ error: 'Chưa có danh sách LOT' }, { status: 404 });
  return new NextResponse(await data.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
