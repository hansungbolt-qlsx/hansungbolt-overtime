import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { CO_STAGES, canDeleteCoDaySlip, canEditCoDay, canUseCoDay, isISODate, parseStage, vnToday } from '@/lib/co-day';
import { LINE_COLS, cleanLine, ensureDraftSlip, lotDaNhap, readCoDeleted, tenNguoiNhap, writeCoDeleted, type LineIn } from '@/lib/co-day-server';

export const runtime = 'nodejs';

// GET /api/co-days?date=YYYY-MM-DD[&stage=84] → { slip, lines, employees } — Sản lượng CO hàng ngày (anh Hữu 05/10/2026)
// stage (06/10/2026): '86' Coating (mặc định) · '84' A/B
export async function GET(req: Request) {
  const session = await getSession();
  if (!canUseCoDay(session)) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const sp = new URL(req.url).searchParams;
  const date = sp.get('date');
  const stage = parseStage(sp.get('stage'));
  if (!isISODate(date)) return NextResponse.json({ error: 'Sai date (YYYY-MM-DD)' }, { status: 400 });

  const [{ data: slip, error: e1 }, { data: emps, error: e2 }] = await Promise.all([
    supabaseAdmin
      .from('co_day_slips')
      .select('id, uid, work_date, stage, status, sent_at, sent_by_name, received_at, last_error')
      .eq('work_date', date)
      .eq('stage', stage)
      .maybeSingle(),
    supabaseAdmin
      .from('employees')
      .select('id, full_name, order_no')
      .eq('department', 'CO')
      .eq('active', true)
      .order('order_no'),
  ]);
  if (e1 || e2) return NextResponse.json({ error: (e1 ?? e2)!.message }, { status: 500 });
  let lines: { created_by_name: string | null }[] = [];
  if (slip) {
    const { data, error } = await supabaseAdmin
      .from('co_day_lines').select(LINE_COLS).eq('slip_id', slip.id).order('seq_no');
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    lines = data ?? [];
  }
  // Coating không còn Gửi phiếu: "Người gửi" trên bản in = những người đã nhập trong ngày
  if (slip && stage === '86') slip.sent_by_name = tenNguoiNhap(lines) ?? slip.sent_by_name;
  return NextResponse.json({ date, stage, slip: slip ?? null, lines, employees: emps ?? [], machines: CO_STAGES[stage].machines });
}

// POST /api/co-days  { date, stage?, line, id?, dong_y? } → thêm 1 dòng
// Coating (29/12/2026): id = khoá điện thoại tự sinh, bấm lại / mạng chập chờn không ghi trùng · LOT đã nhập ở ngày nào rồi → 409 { trung } cho tới khi dong_y
export async function POST(req: Request) {
  const session = await getSession();
  if (!canEditCoDay(session)) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { date?: string; stage?: string; line?: LineIn; id?: string; dong_y?: boolean } | null;
  if (!body || !isISODate(body.date) || !body.line) {
    return NextResponse.json({ error: 'Thiếu date hoặc line' }, { status: 400 });
  }
  const stage = parseStage(body.stage);
  const c = await cleanLine(body.line, stage);
  if (c.error) return NextResponse.json({ error: c.error }, { status: 400 });
  const id = stage === '86' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(body.id)) ? body.id! : undefined;
  if (stage === '86') {
    if (body.date > vnToday()) return NextResponse.json({ error: 'Ngày Coating không được sau hôm nay' }, { status: 400 });
    const lot = String(c.row!.lot_no);
    if (id) {                                      // lần trước đã ghi mà điện thoại mất câu trả lời
      const cu = await supabaseAdmin.from('co_day_lines').select('id, lot_no, weight_kg').eq('id', id).maybeSingle();
      if (cu.error) return NextResponse.json({ error: cu.error.message }, { status: 500 });
      if (cu.data) return cu.data.lot_no === lot && Number(cu.data.weight_kg) === Number(c.row!.weight_kg) ? NextResponse.json({ ok: true, line: cu.data })
        : NextResponse.json({ error: 'LOT này đã lưu trước đó, xem danh sách bên dưới' }, { status: 409 });
    }
    if (!body.dong_y) {
      const t = await lotDaNhap(lot, id);
      if (t.error) return NextResponse.json({ error: t.error }, { status: 500 });
      if (t.trung.length) return NextResponse.json({ error: 'LOT này đã nhập Coating rồi. Tải lại trang nếu không thấy câu hỏi xác nhận', trung: t.trung }, { status: 409 });
    }
  }
  const s = await ensureDraftSlip(body.date, session!.fullName, stage);
  if (s.error) return NextResponse.json({ error: s.error }, { status: 500 });
  const { data: last } = await supabaseAdmin
    .from('co_day_lines').select('seq_no').eq('slip_id', s.id!).order('seq_no', { ascending: false }).limit(1);
  const seq = (last?.[0]?.seq_no ?? 0) + 1;
  const { data, error } = await supabaseAdmin.from('co_day_lines')
    .insert({ ...c.row, ...(id ? { id } : {}), slip_id: s.id, seq_no: seq, created_by_name: session!.fullName })
    .select(LINE_COLS).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, line: data });
}

// DELETE /api/co-days?date=YYYY-MM-DD — xoá CẢ phiếu ngày (anh Hữu 05/10/2026: xoá ở app tăng ca hay app chính đều được).
// Phiếu app chính đang giữ (đã nhận / đang đẩy / sửa sau khi gửi) → ghi hàng chờ xoá, agent báo app chính xoá theo (~1 phút).
// Phiếu chưa từng về app chính, hoặc app chính đã xoá trả về → chỉ xoá ở đây.
// CHỈ tổ trưởng CO + admin (anh Hữu 06/10/2026) — tổ viên chỉ xoá từng dòng.
export async function DELETE(req: Request) {
  const session = await getSession();
  if (!canDeleteCoDaySlip(session)) return NextResponse.json({ error: 'Chỉ tổ trưởng xoá được cả phiếu ngày' }, { status: 403 });
  const sp = new URL(req.url).searchParams;
  const date = sp.get('date');
  const stage = parseStage(sp.get('stage'));
  if (!isISODate(date)) return NextResponse.json({ error: 'Sai date (YYYY-MM-DD)' }, { status: 400 });
  if (stage === '86') return NextResponse.json({ error: 'Coating không còn xoá cả phiếu. LOT chưa lên app chính thì xoá từng dòng; đã lên thì báo quản lý xoá trên app chính' }, { status: 400 });
  const { data: slip } = await supabaseAdmin.from('co_day_slips')
    .select('id, uid, status, main_ref, received_at').eq('work_date', date).eq('stage', stage).maybeSingle();
  if (!slip) return NextResponse.json({ error: 'Ngày này không có phiếu' }, { status: 404 });
  const onMain = slip.status !== 'draft' || !!slip.main_ref || !!slip.received_at;
  if (onMain) {
    const q = (await readCoDeleted()).filter((x) => x.uid !== slip.uid);
    q.push({ uid: slip.uid, work_date: date, by: session!.fullName, at: new Date().toISOString() });
    const e = await writeCoDeleted(q);
    if (e) return NextResponse.json({ error: `Không ghi được hàng chờ xoá: ${e}` }, { status: 500 });
  }
  const { error } = await supabaseAdmin.from('co_day_slips').delete().eq('id', slip.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, main_delete_queued: onMain });
}
