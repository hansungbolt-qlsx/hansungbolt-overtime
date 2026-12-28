import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { ST_KK_BUCKET, canKiemKeCo } from '@/lib/st-kk';

export const runtime = 'nodejs';

// HÀNG CHỜ COATING (anh Hữu 28/12/2026) — chỉ xem. App chính tính sẵn, gửi chung trong tệp 'dong' của Sorting; ở đây chỉ trả phần Coating.
// GET ?ver=  — ver trùng bản đang có thì không trả danh sách.   co: null = app chính chưa gửi / chưa đọc được phiếu xi mạ ERP
export async function GET(req: Request) {
  if (!canKiemKeCo(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const { data: t, error } = await supabaseAdmin.from('st_nhap_tep').select('ten, ver, updated_at').in('ten', ['dong', 'nhip']);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const nhip = t?.find((r) => r.ten === 'nhip')?.updated_at ?? null, ver = t?.find((r) => r.ten === 'dong')?.ver ?? null;
  if (!ver || ver === new URL(req.url).searchParams.get('ver')) return NextResponse.json({ nhip, ver });
  const f = await supabaseAdmin.storage.from(ST_KK_BUCKET).download('st-nhap-dong.json');
  if (f.error || !f.data) return NextResponse.json({ error: 'Chưa tải được danh sách LOT, thử lại' }, { status: 500 });
  const j = JSON.parse(await f.data.text()) as { ver: string; d: { co?: unknown[] | null } };
  return NextResponse.json({ nhip, ver: j.ver, co: j.d.co ?? null }, { headers: { 'cache-control': 'no-store' } });
}
