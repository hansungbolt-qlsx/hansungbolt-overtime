// KIỂM KÊ LINE — nguyên liệu và phụ liệu washer (anh Hữu chốt 30/12/2026). App chính mở ver → tài khoản qlsx, anh Cường nhập từng cuộn / thùng → Gửi → app chính chốt.
// 2 kho = 2 ver riêng, không chờ nhau. Quét tem (lib/line-quet.ts) hoặc gõ size, mã để tìm. Mã hết tồn Line trên ERP: báo, vẫn cho lưu. Dầu không kiểm ở đây.
import { SO_QUET_MAX, theoSoCuon, type Cuon, type Lot } from '@/lib/line-quet';

export type Kho = 'nvl' | 'aux';
export type Khu = 'hd_may' | 'nvl_cho' | 'sm_may' | 'w_ngoai' | 'w_du';
export const KHO: Record<Kho, { ten: string; dvt: string; vat: string }> = {
  nvl: { ten: 'Nguyên liệu', dvt: 'Kg', vat: 'cuộn' },
  aux: { ten: 'Phụ liệu washer', dvt: 'EA', vat: 'thùng' },
};
/** may = khu chọn theo máy. Khoá dùng chung với app chính (services/kiem_ke_line.py). */
export const KHU: Record<Khu, { kho: Kho; ten: string; may: boolean }> = {
  hd_may: { kho: 'nvl', ten: 'Trên máy HD', may: true },
  nvl_cho: { kho: 'nvl', ten: 'Chờ lên máy', may: false },
  sm_may: { kho: 'aux', ten: 'Trên máy SM', may: true },
  w_ngoai: { kho: 'aux', ten: 'Ngoài máy, chờ trên Line', may: false },
  w_du: { kho: 'aux', ten: 'Kệ hàng dư', may: false },
};
export const khuCua = (kho: Kho) => (Object.keys(KHU) as Khu[]).filter((k) => KHU[k].kho === kho);

export type LineKk = { id: number; kho: Kho; so_ver: number; ngay: string; status: 'mo' | 'dong'; sent_at: string | null; sent_by_name: string | null };
export type LineRow = {
  id: string; khu: Khu; may: string | null; item_code: string; kg: number | null; ea: number | null; tl_1ea: number | null;
  vi_tri: string | null; note: string | null; ma_quet: string | null; created_by_name: string | null; created_at: string;
};
/** ton = tồn Line trên ERP lúc mở ver hoặc lần app chính cập nhật sau cùng (nvl: Kg, washer: EA) · tl = trọng lượng thành phẩm 1 EA (gam) trên ERP. */
export type LineMa = { ma: string; ten: string; size: string; ton: number; tl: number | null };
export type LineDs = { kkId: number; ma: LineMa[]; tra: Map<string, LineMa>; may: string[]; cuon: Cuon[] | null; soCuon: Map<string, Cuon[]> | null; lot: Map<string, Lot> | null; luc: string };

/** Chỉ 2 tài khoản này (anh Hữu 30/12/2026). qlsx là admin (vào /dashboard), anh Cường vào /register. */
export function canKiemKeLine(s: { username?: string } | null | undefined): boolean {
  return s?.username === 'qlsx' || s?.username === 'phamvancuong';
}
export const laKho = (v: unknown): v is Kho => v === 'nvl' || v === 'aux';

/** { kk_id, items: [[mã, tên, size, tồn Line, TL 1EA]], may: [...], cuon?: [[số cuộn, lot, mã, kg, 1 = còn ở Main, ngày xuất]], lot?: [[mã vạch 10 số, mã, NCC, EA]] }
 *  luc = giờ đọc tồn ERP. cuon / lot null = ver mở từ trước khi có quét tem. */
export function decodeLineDs(j: unknown): LineDs {
  const o = (j ?? {}) as { kk_id?: number; items?: [string, string, string, number, number | null][]; may?: string[]; cuon?: [string, string | null, string, number, number, string | null][]; lot?: [string, string, string, number][]; luc?: string };
  const ma = (Array.isArray(o.items) ? o.items : []).map(([m, ten, size, ton, tl]): LineMa => ({ ma: m, ten: ten ?? '', size: size ?? '', ton: Number(ton) || 0, tl: Number(tl) > 0 ? Number(tl) : null }));
  const cuon = Array.isArray(o.cuon) ? o.cuon.map(([so, lot, m, kg, main, ngay]): Cuon => ({ so, lot, ma: m, kg: Number(kg) || 0, main: main === 1, ngay })) : null;
  const lot = Array.isArray(o.lot) ? new Map(o.lot.map(([k, m, ncc, sl]): [string, Lot] => [k, { ma: m, ncc: ncc ?? '', sl: Number(sl) || 0 }])) : null;
  return { kkId: Number(o.kk_id) || 0, cuon, soCuon: cuon && theoSoCuon(cuon), lot, ma, tra: new Map(ma.map((x) => [x.ma, x])), may: Array.isArray(o.may) ? o.may : [], luc: o.luc ?? '' };
}

const chuan = (s: string) => s.toLowerCase().replace(/,/g, '.');
/** Gõ size, mã hoặc tên (nhiều từ thì phải khớp hết). Mã còn tồn Line lên trước, rồi size đúng y, rồi size bắt đầu bằng chữ gõ. */
export function timMa(ds: LineMa[], go: string): LineMa[] {
  const tu = chuan(go).split(/\s+/).filter(Boolean);
  if (!tu.length) return [];
  const diem = (m: LineMa) => {
    const size = chuan(m.size), so = tu.some((t) => size === t || Number(t) === Number(size)) ? 0 : tu.some((t) => size.startsWith(t)) ? 1 : 2;
    return (m.ton > 0 ? 0 : 10) + so;
  };
  return ds.filter((m) => { const c = `${chuan(m.ma)} ${chuan(m.ten)} ${chuan(m.size)}`; return tu.every((t) => c.includes(t)); })
    .map((m) => ({ m, d: diem(m) })).sort((a, b) => a.d - b.d || a.m.ma.localeCompare(b.m.ma)).map((x) => x.m);
}

/** Kg → EA theo trọng lượng thành phẩm 1 EA (gam), làm tròn số nguyên. */
export const doiEa = (kg: number, tl: number) => Math.round((kg * 1000) / tl);
/** TL trên ERP chỉ có 2 số lẻ: 1 EA dưới 0,1 g thì riêng phần làm tròn đã lệch trên 5 %. Trả % lệch, không đáng kể thì 0. */
export const lechTl = (tl: number | null) => (tl && tl < 0.1 ? Math.round((0.005 / tl) * 100) : 0);

export type LineIn = { khu?: string; may?: string | null; item_code?: string | null; kg?: number | null; ea?: number | null; tl_1ea?: number | null; vi_tri?: string | null; note?: string | null; ma_quet?: string | null };
export type LineClean = Omit<LineRow, 'id' | 'created_by_name' | 'created_at'>;
export function cleanLine(b: LineIn, kho: Kho): { row?: LineClean; error?: string } {
  const khu = b.khu as Khu;
  const k = Object.prototype.hasOwnProperty.call(KHU, String(b.khu)) ? KHU[khu] : null;
  if (!k || k.kho !== kho) return { error: 'Sai khu vực' };
  const may = String(b.may ?? '').trim().toUpperCase().slice(0, 12) || null;
  if (k.may ? !may || !(kho === 'nvl' ? /^HD-[0-9A-Z]{1,4}$/ : /^SM-[0-9A-Z]{1,4}$/).test(may) : may) return { error: 'Chưa chọn máy' };
  const item = String(b.item_code ?? '').trim().slice(0, 64);
  if (!item) return { error: 'Chưa chọn mã' };
  const co = (v: unknown) => v !== null && v !== undefined && v !== '';
  const kg = co(b.kg) ? Math.round(Number(b.kg) * 1000) / 1000 : null;
  if (kg !== null && !(kg > 0 && kg < 100000)) return { error: 'Trọng lượng phải lớn hơn 0' };
  let ea: number | null = null, tl: number | null = null;
  if (kho === 'nvl') {
    if (kg === null) return { error: 'Nhập trọng lượng cuộn' };
  } else if (kg !== null) {                          // nhập Kg: máy chủ tự đổi lại, không tin số đổi gửi lên
    tl = Number(b.tl_1ea);
    if (!(tl > 0)) return { error: 'Mã này chưa có trọng lượng 1 EA trên ERP, phải đếm EA' };
    ea = doiEa(kg, tl);
    if (ea < 1) return { error: 'Trọng lượng quá nhỏ, chưa đủ 1 EA' };
  } else {
    ea = Number(b.ea);
    if (!Number.isInteger(ea) || ea <= 0 || ea >= 1e9) return { error: 'Số EA phải là số nguyên lớn hơn 0' };
  }
  const chu = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n) || null;
  return { row: { khu, may, item_code: item, kg, ea, tl_1ea: tl, vi_tri: chu(b.vi_tri, 60), note: chu(b.note, 200), ma_quet: chu(b.ma_quet, SO_QUET_MAX) } };
}
