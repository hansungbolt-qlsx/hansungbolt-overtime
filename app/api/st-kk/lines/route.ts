import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { canKiemKeSt, cleanStLine, type StLineIn } from '@/lib/st-kk';
import { LINE_COLS, moDeSua } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

// POST { kk_id, line, them_thung? } — ghi 1 thùng. LOT đã quét mà không có them_thung → 409 kèm các thùng cũ để hỏi lại.
export async function POST(req: Request) {
  const session = await getSession();
  if (!canKiemKeSt(session)) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { kk_id?: number; line?: StLineIn; them_thung?: boolean } | null;
  const kkId = Number(b?.kk_id) || 0;
  const c = cleanStLine(b?.line ?? {});
  if (!c.row) return NextResponse.json({ error: c.error }, { status: 400 });
  let thung = 1;
  if (c.row.lot_no) {
    const { data: cu, error } = await supabaseAdmin.from('st_kk_lines').select(LINE_COLS)
      .eq('kk_id', kkId).eq('lot_no', c.row.lot_no).order('thung');
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (cu?.length) {
      if (!b?.them_thung) return NextResponse.json({ error: 'LOT này đã quét rồi', trung: cu }, { status: 409 });
      thung = Math.max(...cu.map((x) => x.thung)) + 1;
    }
  }
  const loi = await moDeSua(kkId);
  if (loi) return NextResponse.json({ error: loi }, { status: 409 });
  const { data, error } = await supabaseAdmin.from('st_kk_lines')
    .insert({ ...c.row, kk_id: kkId, thung, created_by_name: session!.fullName }).select(LINE_COLS).single();
  if (error) {
    const trung = error.code === '23505';
    return NextResponse.json({ error: trung ? 'LOT này vừa được lưu, quét lại để kiểm tra' : error.message }, { status: trung ? 409 : 500 });
  }
  return NextResponse.json({ ok: true, line: data });
}
