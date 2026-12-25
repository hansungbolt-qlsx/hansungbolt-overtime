import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { ST_KK_BUCKET, ST_KK_PATH, canKiemKeSt } from '@/lib/st-kk';
import { DA_DONG, KK_COLS, dongCua, kkDangMo } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

// KIỂM KÊ HÀNG CHỜ SORTING (anh Hữu 25/12/2026)
// GET            — điện thoại: version đang mở + các dòng đã quét
// GET ?id=N      — app chính (admin): version N + các dòng
export async function GET(req: Request) {
  const session = await getSession();
  const id = Number(new URL(req.url).searchParams.get('id')) || 0;
  const admin = session?.role === 'admin';
  if (!(admin || (!id && canKiemKeSt(session)))) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  let kk;
  if (id) {
    const { data, error } = await supabaseAdmin.from('st_kk').select(KK_COLS).eq('id', id).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    kk = data;
  } else {
    const r = await kkDangMo();
    if (r.error) return NextResponse.json({ error: r.error }, { status: 500 });
    kk = r.kk;
  }
  if (!kk) return NextResponse.json({ kk: null, lines: [] });
  const d = await dongCua(kk.id);
  if (d.error) return NextResponse.json({ error: d.error }, { status: 500 });
  return NextResponse.json({ kk, lines: d.lines });
}

// PUT — CHỈ app chính (admin)
//   { viec: 'mo', id, so_ver, ngay, items, lots }  mở version: lưu danh sách LOT rồi mới bật
//   { viec: 'dong', id, sent_at? }                 đóng; có sent_at thì chỉ đóng khi đúng lần Gửi đó (không ai vừa sửa)
//   { viec: 'mo_lai', id }                         app chính chốt lỗi → mở lại, giữ nguyên các dòng
export async function PUT(req: Request) {
  const session = await getSession();
  if (session?.role !== 'admin') return NextResponse.json({ error: 'Chỉ app chính được ghi' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as {
    viec?: string; id?: number; so_ver?: number; ngay?: string; sent_at?: string; items?: unknown[]; lots?: unknown[];
  } | null;
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'Thiếu id' }, { status: 400 });
  const now = new Date().toISOString();
  if (b.viec === 'mo') {
    if (!Number.isInteger(b.so_ver) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.ngay)) || !Array.isArray(b.items) || !Array.isArray(b.lots)) {
      return NextResponse.json({ error: 'Thiếu dữ liệu version' }, { status: 400 });
    }
    const { kk, error } = await kkDangMo();
    if (error) return NextResponse.json({ error }, { status: 500 });
    if (kk && kk.id !== id) return NextResponse.json({ error: `Ver ${kk.so_ver} đang mở` }, { status: 409 });
    const { data: cu } = await supabaseAdmin.from('st_kk_lines').select('id').eq('kk_id', id).limit(1);
    if (cu?.length) return NextResponse.json({ error: `Version id ${id} đã có dòng quét` }, { status: 409 });
    const up = await supabaseAdmin.storage.from(ST_KK_BUCKET).upload(
      ST_KK_PATH, Buffer.from(JSON.stringify({ kk_id: id, items: b.items, lots: b.lots }), 'utf8'), { contentType: 'application/json', upsert: true, cacheControl: '0' });
    if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 });
    const { error: e } = await supabaseAdmin.from('st_kk')
      .upsert({ id, so_ver: b.so_ver, ngay: b.ngay, status: 'mo', sent_at: null, sent_by_name: null, updated_at: now }, { onConflict: 'id' });
    if (e) return NextResponse.json({ error: e.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  if (b.viec === 'dong' || b.viec === 'mo_lai') {
    let q = supabaseAdmin.from('st_kk').update({ status: b.viec === 'dong' ? 'dong' : 'mo', updated_at: now }).eq('id', id);
    if (b.viec === 'dong' && b.sent_at) q = q.eq('status', 'mo').eq('sent_at', b.sent_at);
    const { data, error } = await q.select('id');
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data?.length && b.sent_at) return NextResponse.json({ error: 'Điện thoại vừa sửa hoặc chưa Gửi lại' }, { status: 409 });
    return NextResponse.json({ ok: true, n: data?.length ?? 0 });
  }
  return NextResponse.json({ error: 'Sai việc' }, { status: 400 });
}

// POST { kk_id } — bấm Gửi: báo app chính là đã quét xong
export async function POST(req: Request) {
  const session = await getSession();
  if (!canKiemKeSt(session)) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { kk_id?: number } | null;
  const id = Number(b?.kk_id) || 0;
  const { count } = await supabaseAdmin.from('st_kk_lines').select('id', { count: 'exact', head: true }).eq('kk_id', id);
  if (!count) return NextResponse.json({ error: 'Chưa quét thùng nào' }, { status: 400 });
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin.from('st_kk')
    .update({ sent_at: now, sent_by_name: session!.fullName, updated_at: now }).eq('id', id).eq('status', 'mo').select('id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: DA_DONG }, { status: 409 });
  return NextResponse.json({ ok: true, n: count });
}
