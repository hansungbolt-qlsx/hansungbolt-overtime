// Kiểm kê Line (anh Hữu 30/12/2026) — /api/line-kk/* chỉ gọi các hàm ở đây. Cùng khung với cd-kk-server; khác: mỗi kho 1 ver mở, 2 tài khoản cùng nhập 1 ver.
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { kkGhiChu, kkLichSu } from '@/lib/kk-lich-su-server';
import { ST_KK_BUCKET } from '@/lib/st-kk';
import { KHU, canKiemKeLine, cleanLine, laKho, type Kho, type Khu, type LineIn, type LineKk } from '@/lib/line-kk';

const tep = (kho: Kho) => `line-kk-${kho}.json`;
const KK_COLS = 'id, kho, so_ver, ngay, status, ghi_chu, sent_at, sent_by_name';
const LINE_COLS = 'id, khu, may, item_code, kg, ea, tl_1ea, vi_tri, note, ma_quet, created_by_name, created_at, updated_at';
const DA_DONG = 'Ver kiểm kê này đã đóng ở app chính';
const loi = (error: string | undefined, status: number) => NextResponse.json({ error }, { status });
const camVao = () => loi('Tài khoản này không kiểm kê Line', 403);
const UID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function dangMo(kho: Kho): Promise<{ kk: LineKk | null; error?: string }> {
  const { data, error } = await supabaseAdmin.from('line_kk').select(KK_COLS).eq('kho', kho).eq('status', 'mo').maybeSingle();
  return error ? { kk: null, error: error.message } : { kk: (data as LineKk | null) ?? null };
}

/** Mọi dòng của ver (từng trang 1.000 dòng, giới hạn của Supabase). */
async function dongCua(kkId: number): Promise<{ lines: unknown[]; error?: string }> {
  const out: unknown[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabaseAdmin.from('line_kk_lines').select(LINE_COLS).eq('kk_id', kkId).order('created_at').order('id').range(i, i + 999);
    if (error) return { lines: [], error: error.message };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return { lines: out };
  }
}

/** Sắp đổi dòng: ver phải còn mở; đưa về "chưa gửi" để app chính không chốt số cũ. Trả kho của ver. */
async function moDeSua(kkId: number): Promise<{ kho?: Kho; error?: string }> {
  const { data, error } = await supabaseAdmin.from('line_kk').update({ sent_at: null, sent_by_name: null, updated_at: new Date().toISOString() })
    .eq('id', kkId).eq('status', 'mo').select('kho');
  if (error) return { error: error.message };
  return data?.length ? { kho: data[0].kho as Kho } : { error: DA_DONG };
}

// GET ?kho=nvl|aux — điện thoại: ver đang mở của kho + mọi dòng · GET ?id=N — app chính (admin): ver N + mọi dòng · GET ?kho=…&xem=ds|N — xem lại ver đã đóng (kk-lich-su-server)
export async function lineGet(req: Request) {
  const session = await getSession();
  const q = new URL(req.url).searchParams;
  const id = Number(q.get('id')) || 0, kho = q.get('kho'), xem = q.get('xem');
  if (id ? session?.role !== 'admin' : !canKiemKeLine(session)) return camVao();
  if (xem) return laKho(kho) ? kkLichSu({ kk: 'line_kk', lines: 'line_kk_lines', kkCols: KK_COLS, lineCols: LINE_COLS, loc: ['kho', kho] }, xem) : loi('Thiếu kho', 400);
  let kk: LineKk | null;
  if (id) {
    const { data, error } = await supabaseAdmin.from('line_kk').select(KK_COLS).eq('id', id).maybeSingle();
    if (error) return loi(error.message, 500);
    kk = data as LineKk | null;
  } else {
    if (!laKho(kho)) return loi('Thiếu kho', 400);
    const r = await dangMo(kho);
    if (r.error) return loi(r.error, 500);
    kk = r.kk;
  }
  if (!kk) return NextResponse.json({ kk: null, lines: [] });
  const d = await dongCua(kk.id);
  return d.error ? loi(d.error, 500) : NextResponse.json({ kk, lines: d.lines });
}

// PUT — CHỈ app chính (admin)
//   { viec: 'mo', id, kho, so_ver, ngay, items, may, cuon | lot }   lưu danh mục + máy rồi mới bật
//   { viec: 'ton', id, kho, items, may, cuon | lot, luc }   ver đang mở: thay danh mục bằng tồn ERP mới, không đụng dòng đã nhập hay lần Gửi
//   { viec: 'dong', id, sent_at? }                      có giờ gửi thì chỉ đóng khi đúng lần Gửi đó (không ai vừa sửa)
//   { viec: 'mo_lai', id }                              app chính chốt lỗi → mở lại, giữ nguyên các dòng
//   { viec: 'ghi_chu', id, ghi_chu }                    kkGhiChu
export async function linePut(req: Request) {
  const session = await getSession();
  if (session?.role !== 'admin') return loi('Chỉ app chính được ghi', 403);
  const b = (await req.json().catch(() => null)) as { viec?: string; id?: number; kho?: string; so_ver?: number; ngay?: string; sent_at?: string; items?: unknown[]; may?: unknown[]; cuon?: unknown[]; lot?: unknown[]; luc?: string; ghi_chu?: string } | null;
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id) || id <= 0) return loi('Thiếu id', 400);
  const now = new Date().toISOString();
  if (b.viec === 'mo' || b.viec === 'ton') {
    const ton = b.viec === 'ton';
    if (!laKho(b.kho) || (!ton && (!Number.isInteger(b.so_ver) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.ngay)))) || !Array.isArray(b.items) || !b.items.length || !Array.isArray(b.may)) {
      return loi('Thiếu dữ liệu ver', 400);
    }
    const { kk, error } = await dangMo(b.kho);
    if (error) return loi(error, 500);
    if (ton && kk?.id !== id) return loi(DA_DONG, 409);
    if (kk && kk.id !== id) return loi(`Ver ${kk.so_ver} đang mở`, 409);
    if (!ton) {
      const { data: cu, error: e0 } = await supabaseAdmin.from('line_kk_lines').select('id').eq('kk_id', id).limit(1);
      if (e0) return loi(e0.message, 500);
      if (cu?.length) return loi(`Ver id ${id} đã có dòng nhập`, 409);
    }
    const up = await supabaseAdmin.storage.from(ST_KK_BUCKET).upload(
      tep(b.kho), Buffer.from(JSON.stringify({ kk_id: id, items: b.items, may: b.may, cuon: b.cuon, lot: b.lot, luc: b.luc }), 'utf8'), { contentType: 'application/json', upsert: true, cacheControl: '0' });
    if (up.error) return loi(up.error.message, 500);
    if (ton) return NextResponse.json({ ok: true });
    const { error: e } = await supabaseAdmin.from('line_kk').upsert(
      { id, kho: b.kho, so_ver: b.so_ver, ngay: b.ngay, status: 'mo', sent_at: null, sent_by_name: null, updated_at: now }, { onConflict: 'id' });
    return e ? loi(e.message, 500) : NextResponse.json({ ok: true });
  }
  if (b.viec === 'ghi_chu') return kkGhiChu('line_kk', id, b.ghi_chu);
  if (b.viec === 'dong' || b.viec === 'mo_lai') {
    const theoGui = b.viec === 'dong' && !!b.sent_at;
    let q = supabaseAdmin.from('line_kk').update({ status: b.viec === 'dong' ? 'dong' : 'mo', updated_at: now }).eq('id', id);
    if (theoGui) q = q.eq('status', 'mo').eq('sent_at', b.sent_at!);
    const { data, error } = await q.select('id');
    if (error) return loi(error.message, 500);
    if (!data?.length && theoGui) return loi('Điện thoại vừa sửa hoặc chưa Gửi lại', 409);
    return NextResponse.json({ ok: true, n: data?.length ?? 0 });
  }
  return loi('Sai việc', 400);
}

// POST { kk_id, n } — bấm Gửi. n = số dòng điện thoại đang thấy: khác máy chủ (máy kia vừa nhập thêm) → bắt xem lại.
export async function lineGui(req: Request) {
  const session = await getSession();
  if (!canKiemKeLine(session)) return camVao();
  const b = (await req.json().catch(() => null)) as { kk_id?: number; n?: number } | null;
  const id = Number(b?.kk_id) || 0;
  const { count, error: e0 } = await supabaseAdmin.from('line_kk_lines').select('id', { count: 'exact', head: true }).eq('kk_id', id);
  if (e0) return loi(e0.message, 500);
  if (!count) return loi('Chưa nhập dòng nào', 400);
  if (Number(b?.n) !== count) return loi(`Máy khác vừa nhập thêm hoặc xoá (nay ${count} dòng). Xem lại rồi bấm Gửi`, 409);
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin.from('line_kk').update({ sent_at: now, sent_by_name: session!.fullName, updated_at: now })
    .eq('id', id).eq('status', 'mo').select('id');
  if (error) return loi(error.message, 500);
  return data?.length ? NextResponse.json({ ok: true, n: count }) : loi(DA_DONG, 409);
}

/** Danh mục mã + máy: điện thoại tải 1 lần mỗi ver, gõ là tìm tại chỗ. */
export async function lineDanhMuc(req: Request) {
  if (!canKiemKeLine(await getSession())) return camVao();
  const kho = new URL(req.url).searchParams.get('kho');
  if (!laKho(kho)) return loi('Thiếu kho', 400);
  const { data, error } = await supabaseAdmin.storage.from(ST_KK_BUCKET).download(tep(kho));
  if (error || !data) return loi('Chưa có danh mục mã', 404);
  return new NextResponse(await data.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

/** Nguyên liệu: 1 cuộn chỉ nằm 1 chỗ. Số cuộn này đã có trong ver (kể cả tài khoản kia nhập) → trả câu để điện thoại hỏi lại; có thể 2 cuộn chung số nên không cấm. */
async function trungCuon(kkId: number, id: string, row: { khu: string; ma_quet: string | null }): Promise<NextResponse | null> {
  if (!row.ma_quet || KHU[row.khu as Khu].kho !== 'nvl') return null;
  const { data, error } = await supabaseAdmin.from('line_kk_lines').select('khu, may, kg, created_by_name, created_at').eq('kk_id', kkId).eq('ma_quet', row.ma_quet).neq('id', id).order('created_at').limit(1);
  if (error) return loi(error.message, 500);
  if (!data?.length) return null;
  const d = data[0], luc = new Date(d.created_at).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
  return NextResponse.json({ error: `Cuộn ${row.ma_quet} đã nhập ở ${d.may ?? KHU[d.khu as Khu].ten}, ${Number(d.kg).toLocaleString('en-US')} Kg, lúc ${luc} (${d.created_by_name ?? ''})`, trung: true }, { status: 409 });
}

// POST { id, kk_id, line, trung_ok? } — ghi 1 cuộn / thùng. id do điện thoại sinh: mạng yếu gửi lại cùng id thì vẫn 1 dòng.
export async function lineThem(req: Request) {
  const session = await getSession();
  if (!canKiemKeLine(session)) return camVao();
  const b = (await req.json().catch(() => null)) as { id?: string; kk_id?: number; line?: LineIn; trung_ok?: boolean } | null;
  const kkId = Number(b?.kk_id) || 0;
  if (!UID.test(String(b?.id))) return loi('Thiếu khoá dòng', 400);
  const { data: ver, error: e1 } = await supabaseAdmin.from('line_kk').select('kho').eq('id', kkId).maybeSingle();
  if (e1) return loi(e1.message, 500);
  if (!ver) return loi(DA_DONG, 409);
  const c = cleanLine(b?.line ?? {}, ver.kho as Kho);
  if (!c.row) return loi(c.error, 400);
  const { data: cu, error: e0 } = await supabaseAdmin.from('line_kk_lines').select('kk_id').eq('id', b!.id!).maybeSingle();
  if (e0) return loi(e0.message, 500);
  if (cu && cu.kk_id !== kkId) return loi('Dòng này đã lưu ở ver khác', 409);
  const t = b!.trung_ok ? null : await trungCuon(kkId, b!.id!, c.row);
  if (t) return t;
  const m = await moDeSua(kkId);
  if (!m.kho) return loi(m.error, 409);
  const { data, error } = await supabaseAdmin.from('line_kk_lines')
    .upsert({ id: b!.id, kk_id: kkId, ...c.row, created_by_name: session!.fullName, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select(LINE_COLS).single();
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true, line: data });
}

async function dongCu(id: string) {
  if (!UID.test(id)) return null;
  const { data } = await supabaseAdmin.from('line_kk_lines').select('kk_id, khu, may, ma_quet').eq('id', id).maybeSingle();
  return data as { kk_id: number; khu: string; may: string | null; ma_quet: string | null } | null;
}

// PATCH { line } — sửa mã, số lượng, vị trí, ghi chú. Khu + máy không đổi: để nhầm máy thì xoá rồi nhập lại.
export async function lineSua(id: string, req: Request) {
  if (!canKiemKeLine(await getSession())) return camVao();
  const cu = await dongCu(id);
  if (!cu) return loi('Không tìm thấy dòng', 404);
  const b = (await req.json().catch(() => null)) as { line?: LineIn; trung_ok?: boolean } | null;
  const c = cleanLine({ ...(b?.line ?? {}), khu: cu.khu, may: cu.may }, cu.khu === 'hd_may' || cu.khu === 'nvl_cho' ? 'nvl' : 'aux');
  if (!c.row) return loi(c.error, 400);
  const t = b?.trung_ok || c.row.ma_quet === cu.ma_quet ? null : await trungCuon(cu.kk_id, id, c.row);
  if (t) return t;
  const m = await moDeSua(cu.kk_id);
  if (!m.kho) return loi(m.error, 409);
  const { error } = await supabaseAdmin.from('line_kk_lines').update({ ...c.row, updated_at: new Date().toISOString() }).eq('id', id);
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true });
}

export async function lineXoa(id: string) {
  if (!canKiemKeLine(await getSession())) return camVao();
  const cu = await dongCu(id);
  if (!cu) return loi('Không tìm thấy dòng', 404);
  const m = await moDeSua(cu.kk_id);
  if (!m.kho) return loi(m.error, 409);
  const { error } = await supabaseAdmin.from('line_kk_lines').delete().eq('id', id);
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true });
}
