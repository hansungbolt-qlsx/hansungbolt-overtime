import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { addDaysISO, isoVN } from '@/lib/stop-carry-shared';

export const runtime = 'nodejs';

// MÃ HÀNG TỰ ĐỘNG máy RL/SM/CT (anh Hữu chốt 11/12/2026) — app chính tính (mã hoàn thành gần nhất
// ERP, luật "máy RL ngoài nhóm đăng ký") rồi PUT lên đây; tổ trưởng RL thấy sẵn ở màn Máy dừng
// và sửa tay được (machine_stop_reasons.item_code). Chỉ admin (app chính) ghi.
// body: { date, items: [{ machine_code, item_code, src_date? }] } — THAY TOÀN BỘ ngày đó.
// Bảng chỉ giữ GIU_NGAY ngày gần nhất (tự xoá ngày cũ) — dữ liệu chính nằm ở app chính.
const GIU_NGAY = 10;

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
  const rows = [];
  const now = new Date().toISOString();
  for (const it of body.items ?? []) {
    const machine = String(it.machine_code || '').trim().toUpperCase();
    const item = String(it.item_code || '').trim().toUpperCase().slice(0, 40);
    if (!machine || !item) continue;
    const src = String(it.src_date || '').slice(0, 10);
    rows.push({
      item_date: date,
      machine_code: machine,
      item_code: item,
      src_date: /^\d{4}-\d{2}-\d{2}$/.test(src) ? src : null,
      updated_at: now,
    });
  }
  const { error: dErr } = await supabaseAdmin.from('machine_auto_items').delete().eq('item_date', date);
  if (dErr) return NextResponse.json({ error: dErr.message }, { status: 500 });
  if (rows.length) {
    const { error } = await supabaseAdmin.from('machine_auto_items').insert(rows);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  // dọn ngày cũ — lỗi không chặn
  await supabaseAdmin.from('machine_auto_items').delete().lt('item_date', addDaysISO(isoVN(), -GIU_NGAY));
  return NextResponse.json({ ok: true, date, n: rows.length });
}
