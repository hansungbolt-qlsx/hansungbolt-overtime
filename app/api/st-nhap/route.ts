import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { ST_KK_BUCKET, canKiemKeSt } from '@/lib/st-kk';
import { coChuaLen } from '@/lib/co-day-server';
import { kiemCong, kiemNhap, thieuGio, type CongData, type NhapData } from '@/lib/st-nhap';

export const runtime = 'nodejs';

// NHẬP SẢN LƯỢNG SORTING (anh Hữu 25/12/2026) — hộp thư giữa điện thoại và app chính, xem docs/sql/34.
const COLS = 'id, viec, entry_id, base_ver, data, status, loi, entry_no, created_by_name, created_at';
const loi500 = (m: string) => NextResponse.json({ error: m }, { status: 500 });
type Data = NhapData | CongData;
const kiem = (d?: Data) => (d?.kieu === 'cong' ? kiemCong(d) : kiemNhap(d as NhapData | undefined));
const kieu = (d: Data) => JSON.stringify(Object.entries(d).filter(([k, v]) => v !== undefined && k !== 'con_kg').sort(([a], [b]) => (a < b ? -1 : 1)));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET — điện thoại: bản của 2 tệp, nhịp app chính, lệnh còn chờ / bị từ chối (+ ?xem=id,id: kết quả các lệnh vừa gửi)
export async function GET(req: Request) {
  const session = await getSession();
  if (!canKiemKeSt(session)) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const xem = (new URL(req.url).searchParams.get('xem') ?? '').split(',').filter((x) => UUID.test(x)).slice(0, 50);
  const [t, o, x, n] = await Promise.all([
    supabaseAdmin.from('st_nhap_tep').select('ten, ver, updated_at'),
    supabaseAdmin.from('st_nhap_ops').select(COLS).in('status', ['cho', 'dang', 'loi']).order('created_at').limit(500),
    xem.length ? supabaseAdmin.from('st_nhap_ops').select(COLS).in('id', xem).eq('status', 'xong') : Promise.resolve({ data: [], error: null }),
    supabaseAdmin.from('employees').select('*').eq('department', session!.department!).order('order_no', { ascending: true }),
  ]);
  const e = t.error ?? o.error ?? x.error ?? n.error;
  if (e) return loi500(e.message);
  const ver = Object.fromEntries((t.data ?? []).map((r) => [r.ten, r.ver]));
  return NextResponse.json({ ver: { lot: ver.lot ?? null, dong: ver.dong ?? null }, nhip: (t.data ?? []).find((r) => r.ten === 'nhip')?.updated_at ?? null, ops: o.data, xong: x.data,
    toi: session!.fullName, nguoi: (n.data ?? []).filter((p) => p.active !== false).map((p) => p.full_name) });
}

// POST { id, viec, entry_id?, base_ver?, data, thay? } — điện thoại lưu 1 lệnh. thay = lệnh bị từ chối mà lệnh này sửa lại.
export async function POST(req: Request) {
  const session = await getSession();
  if (!canKiemKeSt(session)) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as { id?: string; viec?: string; entry_id?: number; base_ver?: number; data?: Data; thay?: string } | null;
  if (!b || !UUID.test(String(b.id)) || !['them', 'sua', 'xoa'].includes(String(b.viec))) return NextResponse.json({ error: 'Thiếu dữ liệu' }, { status: 400 });
  const c = kiem(b.data);
  if (!c.data) return NextResponse.json({ error: c.loi }, { status: 400 });
  const thieu = b.viec === 'them' ? thieuGio(c.data.start_time, c.data.end_time) : '';      // máy còn mở bản cũ cũng bị chặn
  if (thieu) return NextResponse.json({ error: thieu }, { status: 400 });
  if (b.viec !== 'them') {
    if (!Number.isInteger(b.entry_id) || !Number.isInteger(b.base_ver) || !c.data.entry_no) return NextResponse.json({ error: 'Thiếu số phiếu' }, { status: 400 });
    const { data: cu, error } = await supabaseAdmin.from('st_nhap_ops').select('id, data').eq('entry_id', b.entry_id!).in('status', ['cho', 'dang']).neq('id', b.id!);
    if (error) return loi500(error.message);
    if (cu?.some((r) => (r.data as Data).kieu === c.data!.kieu)) return NextResponse.json({ error: 'Phiếu này đang chờ app chính xử lý lần sửa trước' }, { status: 409 });
  }
  const { error } = await supabaseAdmin.from('st_nhap_ops').insert({
    id: b.id, viec: b.viec, entry_id: b.viec === 'them' ? null : b.entry_id, base_ver: b.viec === 'them' ? null : b.base_ver, data: c.data, created_by_name: session!.fullName });
  if (error && error.code !== '23505') return loi500(error.message);
  if (error) {                                     // lệnh đã có (mạng chập chờn, bấm lại): chưa ai nhận thì ghi số mới nhất, đã nhận thì phải đúng số cũ
    const u = await supabaseAdmin.from('st_nhap_ops').update({ data: c.data }).eq('id', b.id!).eq('status', 'cho').select('id');
    if (u.error) return loi500(u.error.message);
    if (!u.data?.length) {
      const { data: cu } = await supabaseAdmin.from('st_nhap_ops').select('data').eq('id', b.id!).maybeSingle();
      const cung = !!cu && kieu(cu.data as Data) === kieu(c.data);
      if (!cung) return NextResponse.json({ error: 'Phiếu này đã gửi app chính trước đó, xem danh sách phiếu bên dưới' }, { status: 409 });
    }
  }
  if (b.thay && UUID.test(b.thay)) await supabaseAdmin.from('st_nhap_ops').update({ status: 'bo' }).eq('id', b.thay).eq('status', 'loi');
  return NextResponse.json({ ok: true });
}

// DELETE ?id= — huỷ lệnh app chính CHƯA lấy, hoặc bỏ lệnh bị từ chối
export async function DELETE(req: Request) {
  if (!canKiemKeSt(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!UUID.test(id)) return NextResponse.json({ error: 'Thiếu id' }, { status: 400 });
  const { data, error } = await supabaseAdmin.from('st_nhap_ops').update({ status: 'bo' }).eq('id', id).in('status', ['cho', 'loi']).select('id');
  if (error) return loi500(error.message);
  if (!data?.length) return NextResponse.json({ error: 'App chính đã nhận lệnh này, chờ kết quả rồi sửa hoặc xoá phiếu' }, { status: 409 });
  return NextResponse.json({ ok: true });
}

// PUT — CHỈ app chính (admin), mỗi phút:
//   { viec: 'lay' }                        nhận mọi lệnh đang chờ (đổi sang 'dang' để điện thoại không huỷ được nữa)
//   { viec: 'tep', ten, ver, noi_dung }    đẩy tệp danh sách
//   { viec: 'tra', kq: [{ id, status, loi, entry_no }] }
export async function PUT(req: Request) {
  const session = await getSession();
  if (session?.role !== 'admin') return NextResponse.json({ error: 'Chỉ app chính được ghi' }, { status: 403 });
  const b = (await req.json().catch(() => null)) as {
    viec?: string; ten?: string; ver?: string; noi_dung?: unknown; kq?: { id: string; status: string; loi: string | null; entry_no: string | null }[];
  } | null;
  const now = new Date().toISOString();
  if (b?.viec === 'lay') {
    const n = await supabaseAdmin.from('st_nhap_tep').upsert({ ten: 'nhip', ver: '1', updated_at: now }, { onConflict: 'ten' });
    if (n.error) return loi500(n.error.message);
    const u = await supabaseAdmin.from('st_nhap_ops').update({ status: 'dang' }).eq('status', 'cho');
    if (u.error) return loi500(u.error.message);
    const [o, t] = await Promise.all([
      supabaseAdmin.from('st_nhap_ops').select(COLS).eq('status', 'dang').order('created_at').order('id').limit(200),
      supabaseAdmin.from('st_nhap_tep').select('ten, ver').in('ten', ['lot', 'dong', 'co_cu']),
    ]);
    if (o.error || t.error) return loi500((o.error ?? t.error)!.message);
    // LOT Coating chưa lên app chính (29/12/2026) đi chung nhịp này, khỏi thêm 1 lượt gọi mỗi phút. Đọc lỗi (vd chưa chạy SQL 38) → bỏ khoá co, phiếu Sorting vẫn chạy
    const co = await coChuaLen();
    return NextResponse.json({ ops: o.data, ...(co ? { co } : {}), ver: { co_cu: null, ...Object.fromEntries((t.data ?? []).map((r) => [r.ten, r.ver])) } });   // có khoá co_cu = bản này nhận được tệp LOT đã Coating
  }
  if (b?.viec === 'tep') {
    if (!['lot', 'dong', 'co_cu'].includes(String(b.ten)) || !b.ver || !b.noi_dung) return NextResponse.json({ error: 'Thiếu tệp' }, { status: 400 });
    const up = await supabaseAdmin.storage.from(ST_KK_BUCKET).upload(`st-nhap-${b.ten}.json`, Buffer.from(JSON.stringify({ ver: b.ver, d: b.noi_dung }), 'utf8'),
      { contentType: 'application/json', upsert: true, cacheControl: '0' });
    if (up.error) return loi500(up.error.message);
    const { error } = await supabaseAdmin.from('st_nhap_tep').upsert({ ten: b.ten, ver: b.ver, updated_at: now }, { onConflict: 'ten' });
    return error ? loi500(error.message) : NextResponse.json({ ok: true });
  }
  if (b?.viec === 'tra') {
    for (const k of Array.isArray(b.kq) ? b.kq : []) {
      if (!UUID.test(k.id) || !['xong', 'loi'].includes(k.status)) continue;
      const { error } = await supabaseAdmin.from('st_nhap_ops').update({ status: k.status, loi: k.loi, entry_no: k.entry_no, done_at: now }).eq('id', k.id).eq('status', 'dang');
      if (error) return loi500(error.message);
    }
    await supabaseAdmin.from('st_nhap_ops').delete().in('status', ['xong', 'bo']).lt('created_at', new Date(Date.now() - 14 * 86400_000).toISOString());
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Sai việc' }, { status: 400 });
}
