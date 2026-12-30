// Kiểm kê hàng chờ Sorting + Packing (25/12/2026) + Coating (28/12/2026): cùng 1 cách làm, mỗi bên 2 bảng + 1 tệp riêng.
// /api/st-kk/*, /api/pk-kk/*, /api/co-kk/* chỉ gọi các hàm ở đây với KK_SORTING / KK_PACKING / KK_COATING.
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { kkGhiChu, kkLichSu } from '@/lib/kk-lich-su-server';
import { ST_KK_BUCKET, canKiemKeCo, canKiemKeSt, cleanStLine, type StKk, type StLineIn } from '@/lib/st-kk';

/** vao = ai được quét. Bấm Gửi: người được quét mà là tổ trưởng. */
export type BoKk = { kk: 'st_kk' | 'pk_kk' | 'co_kk'; lines: 'st_kk_lines' | 'pk_kk_lines' | 'co_kk_lines'; tep: string; vao: typeof canKiemKeSt };
export const KK_SORTING: BoKk = { kk: 'st_kk', lines: 'st_kk_lines', tep: 'st-kk.json', vao: canKiemKeSt };
export const KK_PACKING: BoKk = { kk: 'pk_kk', lines: 'pk_kk_lines', tep: 'pk-kk.json', vao: canKiemKeSt };
export const KK_COATING: BoKk = { kk: 'co_kk', lines: 'co_kk_lines', tep: 'co-kk.json', vao: canKiemKeCo };

const KK_COLS = 'id, so_ver, ngay, status, ghi_chu, sent_at, sent_by_name';
const LINE_COLS = 'id, lot_no, item_code, kg, thung, khu_vuc, note, created_by_name, created_at, updated_at';
const DA_DONG = 'Version kiểm kê này đã đóng ở app chính';
const loi = (error: string | undefined, status: number) => NextResponse.json({ error }, { status });
const camVao = () => loi('Không có quyền', 403);

async function kkDangMo(b: BoKk): Promise<{ kk: StKk | null; error?: string }> {
  const { data, error } = await supabaseAdmin.from(b.kk).select(KK_COLS).eq('status', 'mo').maybeSingle();
  return error ? { kk: null, error: error.message } : { kk: (data as StKk | null) ?? null };
}

/** Mọi dòng của 1 version (đọc từng trang 1.000 dòng — giới hạn của Supabase). */
async function dongCua(b: BoKk, kkId: number): Promise<{ lines: unknown[]; error?: string }> {
  const out: unknown[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabaseAdmin.from(b.lines).select(LINE_COLS).eq('kk_id', kkId)
      .order('created_at').order('id').range(i, i + 999);
    if (error) return { lines: [], error: error.message };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return { lines: out };
  }
}

/** Sắp thay đổi dòng: version phải còn mở; đã Gửi thì về "chưa gửi" để app chính không chốt số cũ. */
async function moDeSua(b: BoKk, kkId: number): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from(b.kk)
    .update({ sent_at: null, sent_by_name: null, updated_at: new Date().toISOString() })
    .eq('id', kkId).eq('status', 'mo').select('id');
  if (error) return error.message;
  return data && data.length ? null : DA_DONG;
}

// GET            — điện thoại: version đang mở + các dòng đã quét
// GET ?id=N      — app chính (admin): version N + các dòng
// GET ?xem=ds|N  — xem lại version đã đóng (kk-lich-su-server)
export async function kkGet(b: BoKk, req: Request) {
  const session = await getSession();
  const q = new URL(req.url).searchParams;
  const id = Number(q.get('id')) || 0, xem = q.get('xem');
  const admin = session?.role === 'admin';
  if (!(admin || (!id && b.vao(session)))) return camVao();
  if (xem) return kkLichSu({ kk: b.kk, lines: b.lines, kkCols: KK_COLS, lineCols: LINE_COLS }, xem);
  let kk;
  if (id) {
    const { data, error } = await supabaseAdmin.from(b.kk).select(KK_COLS).eq('id', id).maybeSingle();
    if (error) return loi(error.message, 500);
    kk = data;
  } else {
    const r = await kkDangMo(b);
    if (r.error) return loi(r.error, 500);
    kk = r.kk;
  }
  if (!kk) return NextResponse.json({ kk: null, lines: [] });
  const d = await dongCua(b, kk.id);
  if (d.error) return loi(d.error, 500);
  return NextResponse.json({ kk, lines: d.lines });
}

// PUT — CHỈ app chính (admin)
//   { viec: 'mo', id, so_ver, ngay, items, lots }  mở version: lưu danh sách LOT rồi mới bật
//   { viec: 'dong', id, sent_at? }                 đóng; có sent_at thì chỉ đóng khi đúng lần Gửi đó (không ai vừa sửa)
//   { viec: 'mo_lai', id }                         app chính chốt lỗi → mở lại, giữ nguyên các dòng
//   { viec: 'ghi_chu', id, ghi_chu }               kkGhiChu
export async function kkPut(bo: BoKk, req: Request) {
  const session = await getSession();
  if (session?.role !== 'admin') return loi('Chỉ app chính được ghi', 403);
  const b = (await req.json().catch(() => null)) as {
    viec?: string; id?: number; so_ver?: number; ngay?: string; sent_at?: string; items?: unknown[]; lots?: unknown[]; ghi_chu?: string;
  } | null;
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id) || id <= 0) return loi('Thiếu id', 400);
  const now = new Date().toISOString();
  if (b.viec === 'mo') {
    if (!Number.isInteger(b.so_ver) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.ngay)) || !Array.isArray(b.items) || !Array.isArray(b.lots)) {
      return loi('Thiếu dữ liệu version', 400);
    }
    const { kk, error } = await kkDangMo(bo);
    if (error) return loi(error, 500);
    if (kk && kk.id !== id) return loi(`Ver ${kk.so_ver} đang mở`, 409);
    const { data: cu } = await supabaseAdmin.from(bo.lines).select('id').eq('kk_id', id).limit(1);
    if (cu?.length) return loi(`Version id ${id} đã có dòng quét`, 409);
    const up = await supabaseAdmin.storage.from(ST_KK_BUCKET).upload(
      bo.tep, Buffer.from(JSON.stringify({ kk_id: id, items: b.items, lots: b.lots }), 'utf8'), { contentType: 'application/json', upsert: true, cacheControl: '0' });
    if (up.error) return loi(up.error.message, 500);
    const { error: e } = await supabaseAdmin.from(bo.kk)
      .upsert({ id, so_ver: b.so_ver, ngay: b.ngay, status: 'mo', sent_at: null, sent_by_name: null, updated_at: now }, { onConflict: 'id' });
    if (e) return loi(e.message, 500);
    return NextResponse.json({ ok: true });
  }
  if (b.viec === 'ghi_chu') return kkGhiChu(bo.kk, id, b.ghi_chu);
  if (b.viec === 'dong' || b.viec === 'mo_lai') {
    let q = supabaseAdmin.from(bo.kk).update({ status: b.viec === 'dong' ? 'dong' : 'mo', updated_at: now }).eq('id', id);
    if (b.viec === 'dong' && b.sent_at) q = q.eq('status', 'mo').eq('sent_at', b.sent_at);
    const { data, error } = await q.select('id');
    if (error) return loi(error.message, 500);
    if (!data?.length && b.sent_at) return loi('Điện thoại vừa sửa hoặc chưa Gửi lại', 409);
    return NextResponse.json({ ok: true, n: data?.length ?? 0 });
  }
  return loi('Sai việc', 400);
}

// POST { kk_id } — bấm Gửi: báo app chính là đã quét xong
export async function kkGui(bo: BoKk, req: Request) {
  const session = await getSession();
  if (!bo.vao(session) || session!.role !== 'leader') return loi('Chỉ tổ trưởng được gửi kiểm kê', 403);
  const b = (await req.json().catch(() => null)) as { kk_id?: number } | null;
  const id = Number(b?.kk_id) || 0;
  const { count } = await supabaseAdmin.from(bo.lines).select('id', { count: 'exact', head: true }).eq('kk_id', id);
  if (!count) return loi('Chưa quét thùng nào', 400);
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin.from(bo.kk)
    .update({ sent_at: now, sent_by_name: session!.fullName, updated_at: now }).eq('id', id).eq('status', 'mo').select('id');
  if (error) return loi(error.message, 500);
  if (!data?.length) return loi(DA_DONG, 409);
  return NextResponse.json({ ok: true, n: count });
}

/** Mã Không cần lựa lấy từ tệp LOT màn Nhập sản lượng (app chính gửi liên tục, ô thứ 8 của mỗi mã) → version đang mở cũng chặn được. Chỉ đọc; không đọc được thì giữ danh sách cũ. */
async function themKhongLua(ds: string): Promise<string> {
  try {
    const { data } = await supabaseAdmin.storage.from(ST_KK_BUCKET).download('st-nhap-lot.json');
    if (!data) return ds;
    const khong = new Set((JSON.parse(await data.text()).d.items as unknown[][]).filter((x) => x[7]).map((x) => x[0]));
    const j = JSON.parse(ds) as { items: unknown[][] };
    j.items = j.items.map((x) => (khong.has(x[0]) ? [x[0], x[1], 1] : x));
    return JSON.stringify(j);
  } catch { return ds; }
}

// Danh sách LOT của version đang mở — điện thoại tải 1 lần mỗi version rồi tra tại chỗ khi quét.
export async function kkDanhSach(bo: BoKk) {
  if (!bo.vao(await getSession())) return camVao();
  const { data, error } = await supabaseAdmin.storage.from(ST_KK_BUCKET).download(bo.tep);
  if (error || !data) return loi('Chưa có danh sách LOT', 404);
  let ds = await data.text();
  if (bo.kk === 'st_kk') ds = await themKhongLua(ds);
  return new NextResponse(ds, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

async function docTep<T>(ten: string): Promise<T | null> {
  const f = await supabaseAdmin.storage.from(ST_KK_BUCKET).download(ten);
  return f.error || !f.data ? null : ((JSON.parse(await f.data.text()) as { d: T }).d);
}

// LOT đang ở công đoạn KHÁC, điện thoại không nhận khi kiểm kê (anh Hữu 28/12/2026). Theo hàng chờ app chính gửi mỗi khi đổi, chỉ đọc.
// Sorting: còn chờ Coating (co1 = đã lựa lần 1, co0) · đã lựa xong, chờ Packing (pk). LOT tổ Coating đã quét trên app này (kể cả phiếu chưa Gửi) = Coating rồi → bỏ khỏi co.
// Coating: đã Coating, đang chờ lựa (st) · chờ Packing (pk).
// Packing (anh Hữu 29/12/2026): còn chờ Coating (co1 / co0), tổ Coating chưa quét. LOT Coating một phần đã sang chờ Packing / chờ lựa thì vẫn nhận.
// LOT nằm ở 2 nơi (lựa / Coating một phần) có cờ chờ trong danh sách version → điện thoại vẫn nhận. Đọc không được → lỗi, điện thoại không chặn.
export async function kkSaiCho(bo: BoKk) {
  if (!bo.vao(await getSession())) return camVao();
  const d = await docTep<{ co?: unknown[][] | null; pk?: unknown[][] | null; tt?: number[][] }>('st-nhap-dong.json');
  if (!d) return loi('Chưa có hàng chờ', 404);
  const out = new Map<string, string>();
  if (bo.kk !== 'pk_kk') for (const r of d.pk ?? []) if (r[4] !== 'Lựa một phần') out.set(String(r[0]), 'pk');
  if (bo.kk !== 'co_kk') {
    const co = (d.co ?? []).map((r) => [String(r[0]), r[4] === 'Đã lựa xong' ? 'co1' : 'co0'] as const);
    const daQuet = new Set<string>();
    if (co.length) {
      const l = await supabaseAdmin.from('co_day_lines').select('slip_id, lot_no').in('lot_no', co.map((r) => r[0]));
      if (l.error) return loi(l.error.message, 500);
      if (l.data.length) {
        const s = await supabaseAdmin.from('co_day_slips').select('id').eq('stage', '86').in('id', [...new Set(l.data.map((r) => r.slip_id))]);
        if (s.error) return loi(s.error.message, 500);
        const phieu = new Set(s.data.map((r) => r.id));
        for (const r of l.data) if (phieu.has(r.slip_id)) daQuet.add(r.lot_no);
      }
    }
    for (const [lot, vi] of co) if (!daQuet.has(lot)) out.set(lot, vi);
  }
  if (bo.kk !== 'st_kk') {
    const t = await docTep<{ lots: unknown[][] }>('st-nhap-lot.json');
    if (!t) return loi('Chưa có danh sách LOT', 404);
    const cho = new Set((d.tt ?? []).filter((r) => r[8]).map((r) => r[0]));
    if (bo.kk === 'pk_kk') {
      for (const r of d.pk ?? []) out.delete(String(r[0]));
      for (const r of t.lots) if (r[4] === 'CO' && cho.has(r[0] as number)) out.delete(String(r[1]));
    } else for (const r of t.lots) if (r[4] === 'CO' && cho.has(r[0] as number)) out.set(String(r[1]), 'st');
  }
  return NextResponse.json({ lots: [...out] }, { headers: { 'cache-control': 'no-store' } });
}

// POST { id?, kk_id, line } — ghi 1 thùng. id = khoá điện thoại tự sinh: gửi lại cùng id thì cập nhật đúng dòng đó, không thêm thùng. LOT đã quét mà không có them_thung → 409 kèm các thùng cũ để hỏi lại.
export async function dongThem(bo: BoKk, req: Request) {
  const session = await getSession();
  if (!bo.vao(session)) return camVao();
  const b = (await req.json().catch(() => null)) as { id?: string; kk_id?: number; line?: StLineIn } | null;
  const kkId = Number(b?.kk_id) || 0;
  const c = cleanStLine(b?.line ?? {});
  if (!c.row) return loi(c.error, 400);
  const uid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(b?.id)) ? b!.id : undefined;
  if (uid) {                                       // lần trước đã ghi mà điện thoại mất câu trả lời
    const { data: cu, error } = await supabaseAdmin.from(bo.lines).select('kk_id, lot_no, item_code').eq('id', uid).maybeSingle();
    if (error) return loi(error.message, 500);
    if (cu) {
      if (cu.kk_id !== kkId || cu.lot_no !== c.row.lot_no) return loi('Thùng này đã lưu trước đó, xem danh sách bên dưới', 409);
      const dong = await moDeSua(bo, kkId);
      if (dong) return loi(dong, 409);
      const u = await supabaseAdmin.from(bo.lines).update(c.row).eq('id', uid).select(LINE_COLS).single();
      return u.error ? loi(u.error.message, 500) : NextResponse.json({ ok: true, line: u.data });
    }
  }
  if (c.row.lot_no) {
    const { data: cu, error } = await supabaseAdmin.from(bo.lines).select(LINE_COLS)
      .eq('kk_id', kkId).eq('lot_no', c.row.lot_no).order('thung');
    if (error) return loi(error.message, 500);
    if (cu?.length) {
      return NextResponse.json({ error: `LOT này đã quét rồi (${cu.map((x) => `${Number(x.kg)} Kg · ${x.created_by_name ?? ''}`).join(', ')}), không lưu thêm`, trung: cu }, { status: 409 });
    }
  }
  const dong = await moDeSua(bo, kkId);
  if (dong) return loi(dong, 409);
  const { data, error } = await supabaseAdmin.from(bo.lines)
    .insert({ ...(uid ? { id: uid } : {}), ...c.row, kk_id: kkId, thung: 1, created_by_name: session!.fullName }).select(LINE_COLS).single();
  if (error) {
    const trung = error.code === '23505';
    return loi(trung ? 'LOT này vừa được lưu, quét lại để kiểm tra' : error.message, trung ? 409 : 500);
  }
  return NextResponse.json({ ok: true, line: data });
}

async function dongTheoId(bo: BoKk, id: string) {
  const { data } = await supabaseAdmin.from(bo.lines).select('kk_id, lot_no, item_code').eq('id', id).maybeSingle();
  return data as { kk_id: number; lot_no: string | null; item_code: string | null } | null;
}

// PATCH { line } — sửa kg / khu vực / ghi chú (mã hàng chỉ với thùng mất tem). Số LOT không đổi: quét nhầm thì xoá rồi quét lại.
export async function dongSua(bo: BoKk, id: string, req: Request) {
  if (!bo.vao(await getSession())) return camVao();
  const cu = await dongTheoId(bo, id);
  if (!cu) return loi('Không tìm thấy dòng', 404);
  const b = (await req.json().catch(() => null)) as { line?: StLineIn } | null;
  const c = cleanStLine({ ...(b?.line ?? {}), lot_no: cu.lot_no, item_code: b?.line?.item_code || cu.item_code });
  if (!c.row) return loi(c.error, 400);
  const dong = await moDeSua(bo, cu.kk_id);
  if (dong) return loi(dong, 409);
  const { error } = await supabaseAdmin.from(bo.lines).update({ ...c.row, updated_at: new Date().toISOString() }).eq('id', id);
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true });
}

export async function dongXoa(bo: BoKk, id: string) {
  if (!bo.vao(await getSession())) return camVao();
  const cu = await dongTheoId(bo, id);
  if (!cu) return loi('Không tìm thấy dòng', 404);
  const dong = await moDeSua(bo, cu.kk_id);
  if (dong) return loi(dong, 409);
  const { error } = await supabaseAdmin.from(bo.lines).delete().eq('id', id);
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true });
}
