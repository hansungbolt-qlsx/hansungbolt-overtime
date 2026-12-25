import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { ST_KK_BUCKET, canKiemKeSt } from '@/lib/st-kk';

export const runtime = 'nodejs';

// Tệp danh sách LOT / phiếu của màn nhập sản lượng Sorting. Điện thoại chỉ tải khi bản đổi.
export async function GET(req: Request) {
  if (!canKiemKeSt(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const ten = new URL(req.url).searchParams.get('ten');
  if (ten !== 'lot' && ten !== 'dong') return NextResponse.json({ error: 'Sai tệp' }, { status: 400 });
  const { data, error } = await supabaseAdmin.storage.from(ST_KK_BUCKET).download(`st-nhap-${ten}.json`);
  if (error || !data) return NextResponse.json({ error: 'App chính chưa gửi danh sách LOT' }, { status: 404 });
  return new NextResponse(await data.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
