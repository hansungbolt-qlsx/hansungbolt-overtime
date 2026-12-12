import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { CARRY_DEPTS, carryForward, followSource, isoVN } from '@/lib/stop-carry';
import { itemHopLe, normItem } from '@/lib/stop-carry-shared';

export const runtime = 'nodejs';

// 9 mã dừng máy (anh Hữu chốt 09/12/2026, dùng chung HD + RL) — ETC bắt buộc ghi lý do cụ thể.
// Phải khớp ràng buộc Supabase docs/sql/31-stop-reasons-9-ma.sql
const REASONS = ['NP', 'MT', 'WD', 'NW', 'NM', 'NR', 'ST', 'BD', 'ETC'] as const;

function todayVN(): string {
  // Server Vercel = UTC → quy giờ VN (+7) rồi lấy YYYY-MM-DD
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function yesterdayVN(): string {
  const d = new Date(Date.now() + 7 * 3600 * 1000 - 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

// GET /api/stop-reasons?date=YYYY-MM-DD
// - Tổ trưởng/admin (session): xem bản ghi ngày đó + danh sách máy bộ phận mình.
// - App chính (poller, đăng nhập admin qua cookie như upload-plan): đọc để điền TV.
// Chỉ trả bản ghi CHƯA bị bỏ (dismissed=false); máy ảo 'Công việc khác'
// (machine_type=OTHER, vd CVK-HD) không phải máy thật → loại khỏi danh sách.
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }
  // qlsx (user 24/7): XEM được máy dừng mọi bộ phận — ghi/sửa vẫn chỉ tổ trưởng (POST)
  if (session.role !== 'admin' && session.role !== 'leader' && session.role !== 'qlsx') {
    return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  }
  const url = new URL(req.url);
  const date = (url.searchParams.get('date') || todayVN()).slice(0, 10);
  // all=1 (poller app chinh): tra ca ban ghi da bo (dismissed) de go nhan TV
  const includeAll = url.searchParams.get('all') === '1';

  // RL (anh Hữu 06/11/2026): xem danh sách HÔM NAY → tự chép máy dừng ngày trước sang
  // (chỉ máy chưa có dòng hôm nay). Lỗi chép không được chặn việc xem.
  if (date === todayVN()) {
    try {
      await carryForward(date);
    } catch (e) {
      console.error('stop-reasons: tự chép danh sách RL lỗi', e);
    }
  }

  let q = supabaseAdmin
    .from('machine_stop_reasons')
    .select('stop_date, machine_code, department, reason_code, reason_text, item_code, created_by_name, updated_at, dismissed')
    .eq('stop_date', date)
    .order('machine_code');
  if (!includeAll) q = q.eq('dismissed', false);
  const { data: reasons, error } = await q;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Danh sách máy cho UI — leader chỉ thấy bộ phận mình, admin thấy hết
  let eq = supabaseAdmin
    .from('equipments')
    .select('code, department')
    .neq('machine_type', 'OTHER')
    .order('code');
  if (session.role === 'leader' && session.department) {
    eq = eq.eq('department', session.department);
  }
  const { data: machines, error: eqErr } = await eq;
  if (eqErr) {
    return NextResponse.json({ error: eqErr.message }, { status: 500 });
  }
  // Mã hàng TỰ ĐỘNG máy RL/SM/CT (anh Hữu 11/12/2026) — chỉ màn Máy dừng của RL (+ admin/qlsx xem);
  // poller app chính (all=1) không cần → không đọc, đỡ lưu lượng. Lỗi → để trống, không chặn việc xem.
  let auto_items: Array<{ machine_code: string; item_code: string; src_date: string | null }> = [];
  const xemRL = session.role !== 'leader' || CARRY_DEPTS.includes(session.department as (typeof CARRY_DEPTS)[number]);
  if (!includeAll && xemRL) {
    const { data: ai, error: aiErr } = await supabaseAdmin
      .from('machine_auto_items')
      .select('machine_code, item_code, src_date')
      .eq('item_date', date);
    if (aiErr) console.error('stop-reasons: đọc mã tự động lỗi', aiErr.message);
    else auto_items = ai ?? [];
  }
  return NextResponse.json({ date, reasons: reasons ?? [], machines: machines ?? [], auto_items });
}

// POST /api/stop-reasons — tổ trưởng ghi/sửa/bỏ 1 máy
// body: { date, machine_code, reason_code | null, reason_text? }
// reason_code = null → BỎ đánh dấu (soft: dismissed=true — để prefill KHSX không
// tái sinh lại máy tổ trưởng đã xác nhận là có chạy).
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }
  if (session.role !== 'admin' && session.role !== 'leader') {
    return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  }
  let body: {
    date?: string;
    machine_code?: string;
    reason_code?: string | null;
    reason_text?: string;
    item_code?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body không hợp lệ' }, { status: 400 });
  }
  const date = (body.date || todayVN()).slice(0, 10);
  const machine = (body.machine_code || '').trim();
  if (!machine) {
    return NextResponse.json({ error: 'Thiếu machine_code' }, { status: 400 });
  }

  // Tổ trưởng CHỈ ghi/sửa hôm nay + hôm qua (user chốt 20/7) — ngày cũ là lịch
  // sử chỉ xem (bên TV thường đã chốt, bản người tổng hợp là chuẩn cao hơn).
  // Admin không bị chặn (van ngoại lệ).
  if (session.role === 'leader') {
    if (date !== todayVN() && date !== yesterdayVN()) {
      return NextResponse.json(
        { error: 'Chỉ được ghi/sửa máy dừng của HÔM NAY hoặc HÔM QUA' },
        { status: 403 },
      );
    }
  }

  // Bỏ đánh dấu (soft delete)
  if (body.reason_code === null || body.reason_code === '') {
    const { error } = await supabaseAdmin
      .from('machine_stop_reasons')
      .update({ dismissed: true, updated_at: new Date().toISOString() })
      .eq('stop_date', date)
      .eq('machine_code', machine);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await followToday(date, machine, null);
    return NextResponse.json({ ok: true, deleted: true });
  }

  const code = String(body.reason_code || '').toUpperCase();
  if (!REASONS.includes(code as (typeof REASONS)[number])) {
    return NextResponse.json({ error: `Lý do không hợp lệ: ${code}` }, { status: 400 });
  }
  // Ghi chú thêm cho MỌI mã (anh Hữu 10/12/2026) — tối đa 120 ký tự (app chính ghép thêm "— Tổ trưởng … giờ")
  const text = (body.reason_text || '').trim().slice(0, 120);
  if (code === 'ETC' && !text) {
    return NextResponse.json(
      { error: 'Lý do Khác (Etc) phải ghi rõ nội dung cụ thể' },
      { status: 400 },
    );
  }

  // Máy phải tồn tại (chặn gõ bừa); leader chỉ ghi máy bộ phận mình
  const { data: eq } = await supabaseAdmin
    .from('equipments')
    .select('code, department, machine_type')
    .eq('code', machine)
    .maybeSingle();
  if (!eq || eq.machine_type === 'OTHER') {
    return NextResponse.json({ error: `Không có máy ${machine}` }, { status: 400 });
  }
  if (session.role === 'leader' && session.department && eq.department !== session.department) {
    return NextResponse.json({ error: 'Máy không thuộc bộ phận của bạn' }, { status: 403 });
  }
  // Mã hàng tổ trưởng sửa tay (anh Hữu 11/12/2026) — CHỈ máy bộ phận RL (RL/SM/CT); chỉ ghi khi body CÓ
  // trường item_code (trống/null = theo mã tự động). Không gửi trường = giữ nguyên mã đã lưu.
  const coItem = 'item_code' in body && CARRY_DEPTS.includes(eq.department as (typeof CARRY_DEPTS)[number]);
  const item = coItem ? normItem(body.item_code) : '';
  if (item && !itemHopLe(item)) {
    return NextResponse.json({ error: `Mã hàng không đúng dạng: ${item}` }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from('machine_stop_reasons').upsert(
    {
      stop_date: date,
      machine_code: machine,
      department: eq.department,
      reason_code: code,
      reason_text: code === 'ETC' ? text : text || null,
      ...(coItem ? { item_code: item || null } : {}),
      created_by: session.userId,
      created_by_name: session.fullName,
      dismissed: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'stop_date,machine_code' },
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await followToday(date, machine, {
    code, text: code === 'ETC' ? text : text || null, ...(coItem ? { item: item || null } : {}),
  });
  return NextResponse.json({ ok: true });
}

// Sửa/bỏ máy ở ngày trước (ngày nguồn) → dòng tự chép hôm nay của máy đó đi theo
// (anh Hữu 06/11/2026). Lỗi chỉ ghi log — việc lưu chính đã xong.
async function followToday(
  date: string,
  machine: string,
  reason: { code: string; text: string | null; item?: string | null } | null,
) {
  const today = isoVN();
  if (date >= today) return;
  try {
    await followSource(date, machine, today, reason);
  } catch (e) {
    console.error('stop-reasons: cập nhật dòng tự chép hôm nay lỗi', e);
  }
}

// PUT /api/stop-reasons — PREFILL từ KHSX app chính (user 20/7, chỉ admin/poller):
// máy ngưng có nguyên nhân rõ trên KHSX (Hết NVL/Hết kế hoạch/Hư máy...) được điền
// sẵn để tổ trưởng không phải chọn lại. CHỈ chèn máy CHƯA có bản ghi ngày đó
// (kể cả bản ghi đã dismissed — tổ trưởng bỏ rồi thì không tái sinh);
// KHÔNG BAO GIỜ đè bản tổ trưởng ghi tay.
// body: { date, items: [{ machine_code, reason_code, reason_text? }], sync?, scope? }
//
// sync=true (anh Hữu 12/12/2026 — đổi mã máy trên KHSX phải sang NGAY, đúng trạng thái hiện tại):
// chỉ áp cho HÔM NAY trở đi và chỉ đụng dòng DO KHSX TỰ ĐIỀN (created_by null + tên KHSX_AUTO
// chưa bỏ, hoặc KHSX_AUTO_OFF) của máy thuộc `scope` (máy KHSX đang quản):
//   · máy có trong items mà dòng tự điền khác mã/ghi chú (hoặc đã tự gỡ) → cập nhật lại;
//   · máy trong scope KHÔNG còn trong items (KHSX về 'Máy chạy') → gỡ: dismissed + tên KHSX_AUTO_OFF.
// Dòng tổ trưởng ghi/sửa (created_by có) hoặc tổ trưởng đã BỎ (dismissed, tên vẫn KHSX_AUTO) → KHÔNG đụng.
// Không gửi sync (app chính cũ) → y như trước: chỉ chèn máy chưa có dòng.
const KHSX_AUTO = 'KHSX tự động';
const KHSX_AUTO_OFF = 'KHSX tự động (máy chạy lại)';
export async function PUT(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Chỉ hệ thống (admin) được prefill' }, { status: 403 });
  }
  let body: {
    date?: string;
    items?: Array<{ machine_code?: string; reason_code?: string; reason_text?: string }>;
    sync?: boolean;
    scope?: string[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body không hợp lệ' }, { status: 400 });
  }
  const date = (body.date || todayVN()).slice(0, 10);
  const items = body.items ?? [];
  const scope = new Set(
    (Array.isArray(body.scope) ? body.scope : []).map((m) => String(m || '').trim()).filter(Boolean),
  );
  // ngày cũ = lịch sử → chỉ chèn như trước; scope rỗng = không biết KHSX quản máy nào → chỉ chèn
  const sync = body.sync === true && date >= todayVN() && scope.size > 0;

  const { data: existing, error: exErr } = await supabaseAdmin
    .from('machine_stop_reasons')
    .select('machine_code, reason_code, reason_text, created_by, created_by_name, dismissed')
    .eq('stop_date', date);
  if (exErr) return NextResponse.json({ error: exErr.message }, { status: 500 });
  const taken = new Set((existing ?? []).map((r) => r.machine_code));
  // dòng KHSX tự điền mà tổ trưởng chưa chạm → hệ thống còn được sửa/gỡ
  const tuDien = new Map(
    (existing ?? [])
      .filter((r) => !r.created_by && (
        (r.created_by_name === KHSX_AUTO && !r.dismissed) || r.created_by_name === KHSX_AUTO_OFF))
      .map((r) => [r.machine_code as string, r]),
  );

  const { data: eqs } = await supabaseAdmin
    .from('equipments')
    .select('code, department')
    .neq('machine_type', 'OTHER');
  const eqMap = new Map((eqs ?? []).map((e) => [e.code, e.department]));

  const rows = [];
  const sua: Array<{ machine: string; code: string; text: string | null; ten: string; bo: boolean }> = [];
  const trongItems = new Set<string>();
  for (const it of items) {
    const machine = (it.machine_code || '').trim();
    const code = String(it.reason_code || '').toUpperCase();
    if (!machine || !eqMap.has(machine)) continue;
    if (!REASONS.includes(code as (typeof REASONS)[number])) continue;
    const text = (it.reason_text || '').trim();
    if (code === 'ETC' && !text) continue;
    trongItems.add(machine);
    if (taken.has(machine)) {
      const cu = sync && scope.has(machine) ? tuDien.get(machine) : undefined;
      if (cu && (cu.dismissed || cu.reason_code !== code || (cu.reason_text || '') !== text)) {
        sua.push({ machine, code, text: text || null, ten: cu.created_by_name as string, bo: !!cu.dismissed });
      }
      continue;
    }
    taken.add(machine);
    rows.push({
      stop_date: date,
      machine_code: machine,
      department: eqMap.get(machine),
      reason_code: code,
      reason_text: text || null,
      created_by: null,
      created_by_name: KHSX_AUTO,
      dismissed: false,
    });
  }
  if (rows.length) {
    const { error } = await supabaseAdmin.from('machine_stop_reasons').insert(rows);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  // Lệnh ghi kèm ĐÚNG trạng thái lúc đọc (created_by null + tên + dismissed): tổ trưởng vừa sửa/bỏ
  // giữa lúc đọc và lúc ghi → lệnh không khớp dòng nào → không đè
  const now = new Date().toISOString();
  for (const s of sua) {
    const { error } = await supabaseAdmin
      .from('machine_stop_reasons')
      .update({ reason_code: s.code, reason_text: s.text, created_by_name: KHSX_AUTO, dismissed: false, updated_at: now })
      .eq('stop_date', date)
      .eq('machine_code', s.machine)
      .is('created_by', null)
      .eq('created_by_name', s.ten)
      .eq('dismissed', s.bo);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  let go = 0;
  if (sync) {
    for (const [machine, cu] of tuDien) {
      if (cu.dismissed || !scope.has(machine) || trongItems.has(machine)) continue;
      const { error } = await supabaseAdmin
        .from('machine_stop_reasons')
        .update({ dismissed: true, created_by_name: KHSX_AUTO_OFF, updated_at: now })
        .eq('stop_date', date)
        .eq('machine_code', machine)
        .is('created_by', null)
        .eq('created_by_name', KHSX_AUTO)
        .eq('dismissed', false);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      go++;
    }
  }
  return NextResponse.json({
    ok: true, inserted: rows.length, updated: sua.length, dismissed: go,
    skipped: items.length - rows.length - sua.length,
  });
}
