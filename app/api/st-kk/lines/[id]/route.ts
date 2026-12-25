import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { canKiemKeSt, cleanStLine, type StLineIn } from '@/lib/st-kk';
import { moDeSua } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

async function dong(id: string) {
  const { data } = await supabaseAdmin.from('st_kk_lines').select('kk_id, lot_no, item_code').eq('id', id).maybeSingle();
  return data as { kk_id: number; lot_no: string | null; item_code: string | null } | null;
}

// PATCH { line } — sửa kg / khu vực / ghi chú (mã hàng chỉ với thùng mất tem). Số LOT không đổi: quét nhầm thì xoá rồi quét lại.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!canKiemKeSt(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const { id } = await params;
  const cu = await dong(id);
  if (!cu) return NextResponse.json({ error: 'Không tìm thấy dòng' }, { status: 404 });
  const b = (await req.json().catch(() => null)) as { line?: StLineIn } | null;
  const c = cleanStLine({ ...(b?.line ?? {}), lot_no: cu.lot_no, item_code: b?.line?.item_code || cu.item_code });
  if (!c.row) return NextResponse.json({ error: c.error }, { status: 400 });
  const loi = await moDeSua(cu.kk_id);
  if (loi) return NextResponse.json({ error: loi }, { status: 409 });
  const { error } = await supabaseAdmin.from('st_kk_lines').update({ ...c.row, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!canKiemKeSt(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const { id } = await params;
  const cu = await dong(id);
  if (!cu) return NextResponse.json({ error: 'Không tìm thấy dòng' }, { status: 404 });
  const loi = await moDeSua(cu.kk_id);
  if (loi) return NextResponse.json({ error: loi }, { status: 409 });
  const { error } = await supabaseAdmin.from('st_kk_lines').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
