import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { ST_KK_BUCKET, canKiemKeSt } from '@/lib/st-kk';

export const runtime = 'nodejs';

// Kiểm kê Sorting: LOT còn chờ Coating thì chưa thể chờ lựa sau Coating → điện thoại không nhận (anh Hữu 28/12/2026).
// = hàng chờ Coating app chính gửi, TRỪ LOT tổ Coating đã quét trên app này (kể cả phiếu chưa Gửi: hàng Coating rồi, chỉ là app chính chưa biết).
// Trả { lots: [[lot, đã lựa lần 1]] }. Chỉ đọc; đọc không được → lỗi, điện thoại không chặn gì.
export async function GET() {
  if (!canKiemKeSt(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const f = await supabaseAdmin.storage.from(ST_KK_BUCKET).download('st-nhap-dong.json');
  if (f.error || !f.data) return NextResponse.json({ error: 'Chưa có hàng chờ Coating' }, { status: 404 });
  const co = ((JSON.parse(await f.data.text()) as { d: { co?: unknown[][] | null } }).d.co ?? []).map((r) => [String(r[0]), r[4] === 'Đã lựa xong'] as [string, boolean]);
  if (!co.length) return NextResponse.json({ lots: [] });
  const l = await supabaseAdmin.from('co_day_lines').select('slip_id, lot_no').in('lot_no', co.map((r) => r[0]));
  if (l.error) return NextResponse.json({ error: l.error.message }, { status: 500 });
  const daQuet = new Set<string>();
  if (l.data.length) {
    const s = await supabaseAdmin.from('co_day_slips').select('id').eq('stage', '86').in('id', [...new Set(l.data.map((r) => r.slip_id))]);
    if (s.error) return NextResponse.json({ error: s.error.message }, { status: 500 });
    const phieu = new Set(s.data.map((r) => r.id));
    for (const r of l.data) if (phieu.has(r.slip_id)) daQuet.add(r.lot_no);
  }
  return NextResponse.json({ lots: co.filter((r) => !daQuet.has(r[0])) }, { headers: { 'cache-control': 'no-store' } });
}
