// Kiểm kê HD và Kiểm kê RL (anh Hữu 29/12, tách thành 2 version độc lập 30/12/2026) — /api/cd-kk/* chỉ gọi các hàm ở đây. Cùng khung với st-kk-server, khác: mỗi bộ phận 1 version mở, chỉ thị trùng vẫn lưu.
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { kkGhiChu, kkLichSu } from '@/lib/kk-lich-su-server';
import { ST_KK_BUCKET } from '@/lib/st-kk';
import { boPhanKiemKe, cleanCdLine, type BoPhan, type CdKk, type CdLineIn } from '@/lib/cd-kk';

const tep = (bp: BoPhan) => `cd-kk-${bp.toLowerCase()}.json`;
/** Riêng 1 tệp nhỏ: KHSX đổi giữa chừng thì thay tệp này, điện thoại khỏi tải lại cả danh sách chỉ thị. */
const TEP_KHSX = 'cd-kk-khsx.json';
const laBoPhan = (v: unknown): v is BoPhan => v === 'HD' || v === 'RL';
const KK_COLS = 'id, bo_phan, so_ver, ngay, status, ghi_chu, gui_hd_at, gui_hd_by, gui_rl_at, gui_rl_by';
const LINE_COLS = 'id, bo_phan, khu, may, saeji, item_code, kg, vi_tri, note, created_by_name, created_at, updated_at';
const DA_DONG = 'Version kiểm kê này đã đóng ở app chính';
const loi = (error: string | undefined, status: number) => NextResponse.json({ error }, { status });
const camVao = () => loi('Chỉ tổ trưởng HD, RL được kiểm kê', 403);
const cot = (bp: BoPhan) => (bp === 'HD' ? { at: 'gui_hd_at', by: 'gui_hd_by' } : { at: 'gui_rl_at', by: 'gui_rl_by' });

async function dangMo(bp: BoPhan): Promise<{ kk: CdKk | null; error?: string }> {
  const { data, error } = await supabaseAdmin.from('cd_kk').select(KK_COLS).eq('bo_phan', bp).eq('status', 'mo').maybeSingle();
  return error ? { kk: null, error: error.message } : { kk: (data as CdKk | null) ?? null };
}

/** Mọi dòng của version (từng trang 1.000 dòng, giới hạn của Supabase). bp = chỉ phần của bộ phận đó. */
async function dongCua(kkId: number, bp: BoPhan | null): Promise<{ lines: unknown[]; error?: string }> {
  const out: unknown[] = [];
  for (let i = 0; ; i += 1000) {
    let q = supabaseAdmin.from('cd_kk_lines').select(LINE_COLS).eq('kk_id', kkId);
    if (bp) q = q.eq('bo_phan', bp);
    const { data, error } = await q.order('created_at').order('id').range(i, i + 999);
    if (error) return { lines: [], error: error.message };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return { lines: out };
  }
}

const luuTep = (ten: string, o: unknown) => supabaseAdmin.storage.from(ST_KK_BUCKET)
  .upload(ten, Buffer.from(JSON.stringify(o), 'utf8'), { contentType: 'application/json', upsert: true, cacheControl: '0' });

/** Sắp đổi dòng: version của bộ phận phải còn mở; đưa về "chưa gửi" để app chính không chốt số cũ. */
async function moDeSua(kkId: number, bp: BoPhan): Promise<string | null> {
  const c = cot(bp);
  const { data, error } = await supabaseAdmin.from('cd_kk').update({ [c.at]: null, [c.by]: null, updated_at: new Date().toISOString() })
    .eq('id', kkId).eq('bo_phan', bp).eq('status', 'mo').select('id');
  if (error) return error.message;
  return data && data.length ? null : DA_DONG;
}

// GET — tổ trưởng: version đang mở + các thùng của bộ phận mình · GET ?id=N — app chính (admin): version N + mọi dòng
// GET ?xem=ds|N — xem lại version đã đóng, chỉ phần của bộ phận mình (kk-lich-su-server)
export async function cdGet(req: Request) {
  const session = await getSession();
  const q = new URL(req.url).searchParams;
  const id = Number(q.get('id')) || 0, xem = q.get('xem');
  const admin = session?.role === 'admin';
  const bp = boPhanKiemKe(session);
  if (!(id ? admin : bp || (admin && xem))) return camVao();
  if (xem) return kkLichSu({ kk: 'cd_kk', lines: 'cd_kk_lines', kkCols: KK_COLS, lineCols: LINE_COLS, hoac: bp ? `bo_phan.is.null,bo_phan.eq.${bp}` : undefined, locDong: bp ? ['bo_phan', bp] : undefined }, xem);
  let kk: CdKk | null;
  if (id) {
    const { data, error } = await supabaseAdmin.from('cd_kk').select(KK_COLS).eq('id', id).maybeSingle();
    if (error) return loi(error.message, 500);
    kk = data as CdKk | null;
  } else {
    const r = await dangMo(bp!);
    if (r.error) return loi(r.error, 500);
    kk = r.kk;
  }
  if (!kk) return NextResponse.json({ kk: null, lines: [] });
  const d = await dongCua(kk.id, admin ? null : bp);
  return d.error ? loi(d.error, 500) : NextResponse.json({ kk, lines: d.lines });
}

// PUT — CHỈ app chính (admin)
//   { viec: 'mo', id, bo_phan, so_ver, ngay, items, lots, may }   lưu danh sách chỉ thị + máy rồi mới bật
//   { viec: 'dong', id, gui_at? }                        có giờ gửi thì chỉ đóng khi đúng lần Gửi đó (không ai vừa sửa)
//   { viec: 'mo_lai', id }                               app chính chốt lỗi → mở lại, giữ nguyên các dòng
//   { viec: 'ghi_chu', id, ghi_chu }                     kkGhiChu
//   { viec: 'khsx', id, khsx }                           KHSX trên app chính vừa đổi trong lúc kiểm kê HD đang mở
export async function cdPut(req: Request) {
  const session = await getSession();
  if (session?.role !== 'admin') return loi('Chỉ app chính được ghi', 403);
  const b = (await req.json().catch(() => null)) as {
    viec?: string; id?: number; bo_phan?: string; so_ver?: number; ngay?: string; gui_at?: string; items?: unknown[]; lots?: unknown[]; may?: unknown; ghi_chu?: string; khsx?: unknown;
  } | null;
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id) || id <= 0) return loi('Thiếu id', 400);
  const now = new Date().toISOString();
  if (b.viec === 'mo') {
    if (!laBoPhan(b.bo_phan) || !Number.isInteger(b.so_ver) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.ngay)) || !Array.isArray(b.items) || !Array.isArray(b.lots) || !b.may) {
      return loi('Thiếu dữ liệu version', 400);
    }
    const { kk, error } = await dangMo(b.bo_phan);
    if (error) return loi(error, 500);
    if (kk && kk.id !== id) return loi(`Ver ${kk.so_ver} đang mở`, 409);
    const { data: cu, error: e0 } = await supabaseAdmin.from('cd_kk_lines').select('id').eq('kk_id', id).limit(1);
    if (e0) return loi(e0.message, 500);
    if (cu?.length) return loi(`Version id ${id} đã có dòng quét`, 409);
    const up = await luuTep(tep(b.bo_phan), { kk_id: id, items: b.items, lots: b.lots, may: b.may });
    if (up.error) return loi(up.error.message, 500);
    if (b.bo_phan === 'HD') await luuTep(TEP_KHSX, { kk_id: id, khsx: b.khsx ?? null });      // lỗi thì tệp cũ mang id ver khác, điện thoại không dùng
    const { error: e } = await supabaseAdmin.from('cd_kk').upsert(
      { id, bo_phan: b.bo_phan, so_ver: b.so_ver, ngay: b.ngay, status: 'mo', gui_hd_at: null, gui_hd_by: null, gui_rl_at: null, gui_rl_by: null, updated_at: now }, { onConflict: 'id' });
    return e ? loi(e.message, 500) : NextResponse.json({ ok: true });
  }
  if (b.viec === 'khsx') {
    const { data, error } = await supabaseAdmin.from('cd_kk').select('id').eq('id', id).eq('bo_phan', 'HD').eq('status', 'mo');
    if (error) return loi(error.message, 500);
    if (!data?.length) return NextResponse.json({ ok: true, n: 0 });
    const up = await luuTep(TEP_KHSX, { kk_id: id, khsx: b.khsx ?? null });
    return up.error ? loi(up.error.message, 500) : NextResponse.json({ ok: true, n: 1 });
  }
  if (b.viec === 'ghi_chu') return kkGhiChu('cd_kk', id, b.ghi_chu);
  if (b.viec === 'dong' || b.viec === 'mo_lai') {
    const theoGui = b.viec === 'dong' && !!b.gui_at;
    const { data: ver, error: e1 } = await supabaseAdmin.from('cd_kk').select('bo_phan').eq('id', id).maybeSingle();
    if (e1) return loi(e1.message, 500);
    if (theoGui && !laBoPhan(ver?.bo_phan)) return loi('Không có version này', 409);
    let q = supabaseAdmin.from('cd_kk').update({ status: b.viec === 'dong' ? 'dong' : 'mo', updated_at: now }).eq('id', id);
    if (theoGui) q = q.eq('status', 'mo').eq(cot(ver!.bo_phan as BoPhan).at, b.gui_at!);
    const { data, error } = await q.select('id');
    if (error) return loi(error.message, 500);
    if (!data?.length && theoGui) return loi('Điện thoại vừa sửa hoặc chưa Gửi lại', 409);
    return NextResponse.json({ ok: true, n: data?.length ?? 0 });
  }
  return loi('Sai việc', 400);
}

// POST { kk_id, n } — bấm Gửi phần của bộ phận mình. n = số thùng điện thoại đang thấy: khác máy chủ (máy khác vừa quét thêm) → bắt xem lại.
export async function cdGui(req: Request) {
  const session = await getSession();
  const bp = boPhanKiemKe(session);
  if (!bp) return camVao();
  const b = (await req.json().catch(() => null)) as { kk_id?: number; n?: number } | null;
  const id = Number(b?.kk_id) || 0;
  const { count, error: e0 } = await supabaseAdmin.from('cd_kk_lines').select('id', { count: 'exact', head: true }).eq('kk_id', id).eq('bo_phan', bp);
  if (e0) return loi(e0.message, 500);
  if (!count) return loi('Chưa quét thùng nào', 400);
  if (Number(b?.n) !== count) return loi(`Máy khác vừa quét thêm hoặc xoá (nay ${count} thùng). Xem lại rồi bấm Gửi`, 409);
  const now = new Date().toISOString();
  const c = cot(bp);
  const { data, error } = await supabaseAdmin.from('cd_kk').update({ [c.at]: now, [c.by]: session!.fullName, updated_at: now })
    .eq('id', id).eq('bo_phan', bp).eq('status', 'mo').select('id');
  if (error) return loi(error.message, 500);
  return data?.length ? NextResponse.json({ ok: true, n: count }) : loi(DA_DONG, 409);
}

/** Danh sách chỉ thị + máy: điện thoại tải 1 lần mỗi version, quét là tra tại chỗ. ?khsx=1: mã hàng KHSX xếp cho từng máy HD. */
export async function cdDanhSach(req: Request) {
  const bp = boPhanKiemKe(await getSession());
  if (!bp) return camVao();
  const { data, error } = await supabaseAdmin.storage.from(ST_KK_BUCKET).download(new URL(req.url).searchParams.get('khsx') && bp === 'HD' ? TEP_KHSX : tep(bp));
  if (error || !data) return loi('Chưa có danh sách chỉ thị', 404);
  return new NextResponse(await data.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

const UID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// POST { id, kk_id, line } — ghi 1 thùng. id do điện thoại sinh: mạng yếu gửi lại cùng id thì cập nhật đúng dòng đó, không thêm thùng.
export async function cdThem(req: Request) {
  const session = await getSession();
  const bp = boPhanKiemKe(session);
  if (!bp) return camVao();
  const b = (await req.json().catch(() => null)) as { id?: string; kk_id?: number; line?: CdLineIn } | null;
  const kkId = Number(b?.kk_id) || 0;
  if (!UID.test(String(b?.id))) return loi('Thiếu khoá thùng', 400);
  const c = cleanCdLine(b?.line ?? {}, bp);
  if (!c.row) return loi(c.error, 400);
  const { data: cu, error: e0 } = await supabaseAdmin.from('cd_kk_lines').select('kk_id, bo_phan').eq('id', b!.id!).maybeSingle();
  if (e0) return loi(e0.message, 500);
  if (cu && (cu.kk_id !== kkId || cu.bo_phan !== bp)) return loi('Thùng này đã lưu trước đó, xem danh sách bên dưới', 409);
  const dong = await moDeSua(kkId, bp);
  if (dong) return loi(dong, 409);
  const { data, error } = await supabaseAdmin.from('cd_kk_lines')
    .upsert({ id: b!.id, kk_id: kkId, ...c.row, created_by_name: session!.fullName, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select(LINE_COLS).single();
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true, line: data });
}

async function cuaToi(id: string, bp: BoPhan) {
  if (!UID.test(id)) return null;
  const { data } = await supabaseAdmin.from('cd_kk_lines').select('kk_id, khu, may, saeji, item_code').eq('id', id).eq('bo_phan', bp).maybeSingle();
  return data as { kk_id: number; khu: string; may: string | null; saeji: string | null; item_code: string } | null;
}

// PATCH { line } — sửa kg / vị trí / ghi chú, và chỉ thị + mã hàng nếu gửi kèm. Khu + máy không đổi: để nhầm máy thì xoá rồi quét lại.
export async function cdSua(id: string, req: Request) {
  const bp = boPhanKiemKe(await getSession());
  if (!bp) return camVao();
  const cu = await cuaToi(id, bp);
  if (!cu) return loi('Không tìm thấy dòng', 404);
  const b = (await req.json().catch(() => null)) as { line?: CdLineIn } | null;
  const c = cleanCdLine({ saeji: cu.saeji, item_code: cu.item_code, ...(b?.line ?? {}), khu: cu.khu, may: cu.may }, bp);
  if (!c.row) return loi(c.error, 400);
  const dong = await moDeSua(cu.kk_id, bp);
  if (dong) return loi(dong, 409);
  const { error } = await supabaseAdmin.from('cd_kk_lines').update({ ...c.row, updated_at: new Date().toISOString() }).eq('id', id);
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true });
}

export async function cdXoa(id: string) {
  const bp = boPhanKiemKe(await getSession());
  if (!bp) return camVao();
  const cu = await cuaToi(id, bp);
  if (!cu) return loi('Không tìm thấy dòng', 404);
  const dong = await moDeSua(cu.kk_id, bp);
  if (dong) return loi(dong, 409);
  const { error } = await supabaseAdmin.from('cd_kk_lines').delete().eq('id', id);
  return error ? loi(error.message, 500) : NextResponse.json({ ok: true });
}
