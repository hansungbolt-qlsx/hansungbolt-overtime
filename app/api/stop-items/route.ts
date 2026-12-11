import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { addDaysISO, isoVN, itemHopLe, normItem } from '@/lib/stop-carry-shared';

export const runtime = 'nodejs';

// MÃ HÀNG TỰ ĐỘNG máy RL/SM/CT (anh Hữu chốt 11/12/2026) — app chính tính (mã hoàn thành gần nhất
// ERP, luật "máy RL ngoài nhóm đăng ký") rồi PUT lên đây; tổ trưởng RL thấy sẵn ở màn Máy dừng
// và sửa tay được (machine_stop_reasons.item_code). Chỉ admin (app chính) ghi.
// body: { date, items: [{ machine_code, item_code, src_date? }] } — THAY TOÀN BỘ ngày đó.
// Bảng chỉ giữ GIU_NGAY ngày gần nhất (tự xoá ngày cũ) — dữ liệu chính nằm ở app chính.
const GIU_NGAY = 10;
const MAY_HOP_LE = /^(RL|SM|CT)-[A-Z0-9]{1,6}$/;

export async function PUT(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Chỉ hệ thống (admin) được ghi' }, { status: 403 });
  }
  let body: {
    date?: string;
    items?: Array<{ machine_code?: string; item_code?: string; src_date?: string | null }>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body không hợp lệ' }, { status: 400 });
  }
  const date = String(body.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: 'Thiếu ngày' }, { status: 400 });
  }
  if (!Array.isArray(body.items)) {
    return NextResponse.json({ error: 'items phải là danh sách' }, { status: 400 });
  }
  const rows = [];
  const now = new Date().toISOString();
  // rà soát 11/12/2026: chỉ nhận máy RL/SM/CT + mã đúng dạng (cùng luật ô Mã hàng của tổ trưởng)
  for (const it of body.items) {
    const machine = String(it?.machine_code || '').trim().toUpperCase();
    const item = normItem(String(it?.item_code || ''));
    if (!MAY_HOP_LE.test(machine) || !itemHopLe(item)) continue;
    const src = String(it.src_date || '').slice(0, 10);
    rows.push({
      item_date: date,
      machine_code: machine,
      item_code: item,
      src_date: /^\d{4}-\d{2}-\d{2}$/.test(src) ? src : null,
      updated_at: now,
    });
  }
  // Danh sách rỗng → không đụng (tránh xoá sạch mã của ngày vì 1 lượt tính lỗi)
  if (rows.length) {
    // Ghi trước (upsert theo khoá ngày+máy) rồi mới xoá máy không còn trong danh sách → lỗi giữa chừng
    // không làm mất mã cả ngày (trước: xoá hết rồi chèn).
    const { error } = await supabaseAdmin
      .from('machine_auto_items')
      .upsert(rows, { onConflict: 'item_date,machine_code' });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const giu = new Set(rows.map((r) => r.machine_code));
    const { data: cu, error: sErr } = await supabaseAdmin
      .from('machine_auto_items')
      .select('machine_code')
      .eq('item_date', date);
    if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
    const bo = (cu ?? []).map((r: { machine_code: string }) => r.machine_code).filter((m) => !giu.has(m));
    if (bo.length) {
      const { error: dErr } = await supabaseAdmin
        .from('machine_auto_items')
        .delete()
        .eq('item_date', date)
        .in('machine_code', bo);
      if (dErr) return NextResponse.json({ error: dErr.message }, { status: 500 });
    }
  }
  // dọn ngày cũ — lỗi không chặn
  await supabaseAdmin.from('machine_auto_items').delete().lt('item_date', addDaysISO(isoVN(), -GIU_NGAY));
  return NextResponse.json({ ok: true, date, n: rows.length });
}
