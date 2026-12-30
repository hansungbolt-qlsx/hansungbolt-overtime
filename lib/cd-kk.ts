// KIỂM KÊ CÔNG ĐOẠN HD + RL (anh Hữu chốt 29/12/2026). App chính mở version → tổ trưởng quét phiếu di chuyển, nhập kg từng thùng → Gửi → app chính chốt.
// Khác kiểm kê Sorting / Packing / Coating: mã vạch là SỐ CHỈ THỊ 9 số, nhiều thùng chung 1 chỉ thị là bình thường nên không chặn trùng.

export type BoPhan = 'HD' | 'RL';
export type Khu = 'hd_may' | 'hd_ngoai' | 'rl_may' | 'rl_ngoai' | 'ct';
/** nhom = nhóm máy trong danh sách app chính gửi; ngoai = khu có chỗ "ngoài máy". */
export const KHU: Record<Khu, { bp: BoPhan; ten: string; nhac: string; nhom?: 'HD' | 'RL' | 'CT'; ngoai?: boolean }> = {
  hd_may: { bp: 'HD', ten: 'Trên máy HD', nhac: 'Chọn máy, quét từng thùng ở máy đó.', nhom: 'HD' },
  hd_ngoai: { bp: 'HD', ten: 'Ngoài máy, khu HD', nhac: 'Mọi thùng để ở khu HD, không nằm ở máy.', ngoai: true },
  rl_may: { bp: 'RL', ten: 'Trên máy RL, SM', nhac: 'Chỉ quét thùng CHƯA cán. Thùng đã cán chờ CT thì quét ở khu CT.', nhom: 'RL' },
  rl_ngoai: { bp: 'RL', ten: 'Ngoài máy, khu RL', nhac: 'Thùng CHƯA cán để ở khu RL, không nằm ở máy.', ngoai: true },
  ct: { bp: 'RL', ten: 'Khu vực Cutting', nhac: 'Thùng đã cán chờ CT và mọi thùng đang ở khu CT.', nhom: 'CT', ngoai: true },
};
/** Tên khu như form 11 khu (= tên sheet Excel app chính). */
export const KHU_FORM: { ten: string; khu: Khu[] }[] = [
  { ten: '1. Chờ RL/SM - khu vực HD', khu: ['hd_may', 'hd_ngoai'] },
  { ten: '2. Chờ RL/SM - khu vực RL', khu: ['rl_may', 'rl_ngoai'] },
  { ten: '3. Khu vực Cutting', khu: ['ct'] },
];
export const khuCua = (bp: BoPhan) => (Object.keys(KHU) as Khu[]).filter((k) => KHU[k].bp === bp);

/** Trên mức này thì hỏi lại trước khi lưu (anh Hữu 29/12/2026). */
export const KG_HOI_LAI = 300;

/** bo_phan null = version ghép HD + RL trước 30/12/2026. */
export type CdKk = { id: number; bo_phan: BoPhan | null; so_ver: number; ngay: string; status: 'mo' | 'dong'; gui_hd_at: string | null; gui_hd_by: string | null; gui_rl_at: string | null; gui_rl_by: string | null };
export type CdLine = {
  id: string; bo_phan: BoPhan; khu: Khu; may: string | null; saeji: string | null; item_code: string; kg: number;
  vi_tri: string | null; note: string | null; created_by_name: string | null; created_at: string;
};
/** longDen = long đền mua về chờ lắp SM (đã kiểm ở phụ liệu) → không nhận. coCT: false = lộ trình không có Cutting, null = chưa biết. */
export type CdMa = { ma: string; ten: string; longDen: boolean; coCT: boolean | null };
export type CdDs = { kkId: number; ct: Map<string, CdMa>; ma: Map<string, CdMa>; may: Record<'HD' | 'RL' | 'CT', string[]> };

/** Tổ trưởng HD / RL. Trả bộ phận được quét, không được thì null. */
export function boPhanKiemKe(s: { role: string; department: string | null } | null): BoPhan | null {
  return s?.role === 'leader' && (s.department === 'HD' || s.department === 'RL') ? s.department : null;
}

/** { kk_id, items: [[mã, tên, 1 = long đền, 1 / 0 / -1 = có / không / chưa biết Cutting]], lots: [[chỉ thị, chỉ số mã]], may } → tra tại chỗ */
export function decodeCdDs(j: unknown): CdDs {
  const o = (j ?? {}) as { kk_id?: number; items?: [string, string, number, number][]; lots?: [string, number][]; may?: Partial<Record<'HD' | 'RL' | 'CT', string[]>> };
  const items = (Array.isArray(o.items) ? o.items : []).map(([ma, ten, w, c]): CdMa => ({ ma, ten: ten ?? '', longDen: w === 1, coCT: c === 1 ? true : c === 0 ? false : null }));
  const ct = new Map<string, CdMa>();
  for (const [s, i] of Array.isArray(o.lots) ? o.lots : []) if (items[i]) ct.set(s, items[i]);
  return { kkId: Number(o.kk_id) || 0, ct, ma: new Map(items.map((x) => [x.ma.toUpperCase(), x])), may: { HD: o.may?.HD ?? [], RL: o.may?.RL ?? [], CT: o.may?.CT ?? [] } };
}

/** KHSX mới nhất trên app chính: máy HD → các mã hàng xếp cho máy đó; duBi = mã chưa xếp máy. */
export type CdKhsx = { ver: number; luc: string; may: Record<string, string[]>; duBi: string[] };
/** { kk_id, khsx: { ver, luc, may, du_bi } } → null khi không phải của version này hoặc không có KHSX. */
export function decodeKhsx(j: unknown, kkId: number): CdKhsx | null {
  const o = (j ?? {}) as { kk_id?: number; khsx?: { ver?: number; luc?: string; may?: Record<string, string[]>; du_bi?: string[] } | null };
  const k = o.khsx;
  if (Number(o.kk_id) !== kkId || !k?.may || !Object.keys(k.may).length) return null;
  return { ver: Number(k.ver) || 0, luc: String(k.luc ?? ''), may: k.may, duBi: k.du_bi ?? [] };
}
/** Mã quét ở máy này không có trong KHSX của máy → câu báo cho tổ trưởng (anh Hữu 30/12/2026: chỉ cảnh báo, vẫn lưu được). Có trong KHSX → null. */
export function ngoaiKhsx(k: CdKhsx, may: string, ma: string): { cuaMay: string[]; noi: string } | null {
  const m = ma.trim().toUpperCase(), cuaMay = k.may[may] ?? [];
  if (cuaMay.includes(m)) return null;
  const o = Object.keys(k.may).filter((x) => k.may[x].includes(m));
  return { cuaMay, noi: o.length ? `KHSX đang xếp mã này ở ${o.join(', ')}` : k.duBi.includes(m) ? 'KHSX có mã này nhưng chưa xếp máy' : 'KHSX không có mã này' };
}

/** Mã vạch / chữ gõ → số chỉ thị 9 số, không phải thì ''. Nhận '*202612100*', '202612100', '2612-100', '2612100'. Tem LOT (10 số), tem cuộn NVL (có chữ) → ''. */
export function docChiThi(text: string): string {
  const t = (text ?? '').trim().replace(/^\*+|\*+$/g, '').replace(/\s+/g, '');
  if (!/^[\d-]+$/.test(t)) return '';
  const so = t.replace(/-/g, '');
  const n = so.length === 9 ? so : so.length === 7 && !so.startsWith('20') ? `20${so}` : '';
  return /^20\d{2}(0[1-9]|1[0-2])\d{3}$/.test(n) ? n : '';
}
/** '202612100' → '2612-100' như in trên phiếu di chuyển. */
export const chiThiHien = (s: string | null) => (s && s.length === 9 ? `${s.slice(2, 6)}-${s.slice(6)}` : s || 'Không có phiếu');

export type CdLineIn = { khu?: string; may?: string | null; saeji?: string | null; item_code?: string | null; kg?: number; vi_tri?: string | null; note?: string | null };
export type CdRow = { bo_phan: BoPhan; khu: Khu; may: string | null; saeji: string | null; item_code: string; kg: number; vi_tri: string | null; note: string | null };
export function cleanCdLine(b: CdLineIn, bp: BoPhan): { row?: CdRow; error?: string } {
  const khu = b.khu as Khu;
  const k = Object.prototype.hasOwnProperty.call(KHU, String(b.khu)) ? KHU[khu] : null;
  if (!k || k.bp !== bp) return { error: 'Sai khu vực' };
  const may = String(b.may ?? '').trim().toUpperCase().slice(0, 12) || null;
  if (may ? !k.nhom || !/^(HD|RL|SM|CT)-[0-9A-Z]{1,4}$/.test(may) : !k.ngoai) return { error: 'Chưa chọn máy' };
  const s = String(b.saeji ?? '').trim();
  const saeji = s ? docChiThi(s) : null;
  if (saeji === '') return { error: 'Số chỉ thị không đúng' };
  const item = String(b.item_code ?? '').trim().toUpperCase().slice(0, 32);
  if (!item) return { error: 'Chưa có mã hàng' };
  const kg = Number(b.kg);
  if (!Number.isFinite(kg) || kg <= 0 || kg >= 100000) return { error: 'Trọng lượng phải lớn hơn 0' };
  const chu = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n) || null;
  return { row: { bo_phan: bp, khu, may, saeji, item_code: item, kg: Math.round(kg * 1000) / 1000, vi_tri: chu(b.vi_tri, 60), note: chu(b.note, 200) } };
}
