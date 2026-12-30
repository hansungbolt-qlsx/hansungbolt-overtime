// XEM LẠI VER KIỂM KÊ CŨ trên điện thoại (anh Hữu 30/12/2026) — dùng chung cho Sorting, Packing, Coating, HD-RL, Line. CHỈ ĐỌC, chỉ trả ver app chính đã đóng / chốt.
// Ghi vào ver đã đóng bị chặn sẵn ở moDeSua của từng bên. Quyền do nơi gọi kiểm trước.
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

/** loc = lọc ver (Line: kho) · hoac = điều kiện HOẶC của ver (HD-RL: ver của mình + ver ghép cũ) · locDong = lọc dòng (HD-RL: bộ phận nào xem phần đó). */
type Bo = { kk: string; lines: string; kkCols: string; lineCols: string; loc?: [string, string]; hoac?: string; locDong?: [string, string] };
const loi = (error: string, status: number) => NextResponse.json({ error }, { status });

/** PUT { viec: 'ghi_chu', id, ghi_chu } — app chính ghi chú ver (chính thức / test), ver đã đóng cũng ghi được. KHÔNG đổi updated_at: màn xem lại lấy đó làm giờ đóng ver. */
export async function kkGhiChu(bang: string, id: number, v: unknown) {
  const { data, error } = await supabaseAdmin.from(bang).update({ ghi_chu: String(v ?? '').trim().slice(0, 200) || null }).eq('id', id).select('id');
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true, n: data?.length ?? 0 });
}

// GET ?xem=ds → mọi ver đã đóng, mới nhất trước, kèm số dòng · GET ?xem=N → ver N + các dòng
export async function kkLichSu(b: Bo, xem: string) {
  if (xem === 'ds') {
    let q = supabaseAdmin.from(b.kk).select(`${b.kkCols}, updated_at`).eq('status', 'dong');
    if (b.loc) q = q.eq(...b.loc);
    if (b.hoac) q = q.or(b.hoac);
    const { data, error } = await q.order('so_ver', { ascending: false });
    if (error) return loi(error.message, 500);
    const vers = (data ?? []) as unknown as { id: number }[];
    const dem = await Promise.all(vers.map((v) => {
      const d = supabaseAdmin.from(b.lines).select('id', { count: 'exact', head: true }).eq('kk_id', v.id);
      return b.locDong ? d.eq(...b.locDong) : d;
    }));
    const hong = dem.find((d) => d.error);
    if (hong?.error) return loi(hong.error.message || 'Không đếm được số dòng', 500);
    return NextResponse.json({ vers: vers.map((v, i) => ({ ...v, n: dem[i].count ?? 0 })) }, { headers: { 'cache-control': 'no-store' } });
  }
  const id = Number(xem);
  if (!Number.isInteger(id) || id <= 0) return loi('Sai ver', 400);
  let q = supabaseAdmin.from(b.kk).select(`${b.kkCols}, updated_at`).eq('id', id).eq('status', 'dong');
  if (b.loc) q = q.eq(...b.loc);
  if (b.hoac) q = q.or(b.hoac);
  const { data: kk, error } = await q.maybeSingle();
  if (error) return loi(error.message, 500);
  if (!kk) return loi('Không có ver này, hoặc ver chưa đóng', 404);
  const lines: unknown[] = [];
  for (let i = 0; ; i += 1000) {                    // Supabase trả tối đa 1.000 dòng mỗi lần
    let d = supabaseAdmin.from(b.lines).select(b.lineCols).eq('kk_id', id);
    if (b.locDong) d = d.eq(...b.locDong);
    const r = await d.order('created_at').order('id').range(i, i + 999);
    if (r.error) return loi(r.error.message, 500);
    lines.push(...(r.data ?? []));
    if (!r.data || r.data.length < 1000) break;
  }
  return NextResponse.json({ kk, lines }, { headers: { 'cache-control': 'no-store' } });
}
