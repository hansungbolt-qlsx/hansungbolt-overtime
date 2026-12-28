// KIỂM KÊ HÀNG CHỜ SORTING + PACKING (anh Hữu chốt 25/12/2026) + COATING (28/12/2026). App chính mở version → điện thoại quét từng thùng → Gửi → app chính chốt.
// Ai dùng: tổ trưởng CO (anh Hiếu phụ trách luôn Sorting + đóng gói) + tổ Sorting + Packing ('ST', 28/12/2026).

export const ST_KK_BUCKET = 'plan-files';

export type StKk = { id: number; so_ver: number; ngay: string; status: 'mo' | 'dong'; sent_at: string | null; sent_by_name: string | null };
export type StLine = {
  id: string; lot_no: string | null; item_code: string | null; kg: number; thung: number;
  khu_vuc: string | null; note: string | null; created_by_name: string | null; created_at: string;
};
/** cho = LOT nằm trong danh sách chờ lúc mở version (kg = kg còn chờ). ben_st = kiểm kê Packing: LOT app còn để ở hàng chờ Sorting. */
export type StLot = { lot: string; item: string; name: string; kg: number; cho: boolean; ben_st: boolean };
/** codes = mã gợi ý cho thùng mất tem; khongLua = mã Không cần lựa: kiểm kê Sorting không nhận (anh Hữu 28/12/2026). */
export type StDs = { kkId: number; lots: Map<string, StLot>; codes: string[]; khongLua: Set<string> };

export function canKiemKeSt(s: { role: string; department: string | null } | null): boolean {
  return !!s && ((s.department === 'CO' && s.role === 'leader') || (s.department === 'ST' && (s.role === 'leader' || s.role === 'worker')));
}

/** Hàng chờ + kiểm kê Coating (anh Hữu 28/12/2026): cả tổ Coating. Bấm Gửi vẫn chỉ tổ trưởng. */
export function canKiemKeCo(s: { role: string; department: string | null } | null): boolean {
  return !!s && s.department === 'CO' && (s.role === 'leader' || s.role === 'worker');
}

/** { kk_id, items: [[mã, tên, 1 = Không cần lựa]], lots: [[lot, chỉ_số_mã, kg, 0|1|2]] } → Map */
export function decodeStLots(j: unknown): StDs {
  const o = (j ?? {}) as { kk_id?: number; items?: [string, string, number?][]; lots?: [string, number, number, number][] };
  const items = Array.isArray(o.items) ? o.items : [];
  const lots = new Map<string, StLot>();
  for (const [lot, i, kg, cho] of Array.isArray(o.lots) ? o.lots : []) {
    lots.set(lot, { lot, item: items[i]?.[0] ?? '', name: items[i]?.[1] ?? '', kg: Number(kg) || 0, cho: cho === 1, ben_st: cho === 2 });
  }
  return { kkId: Number(o.kk_id) || 0, lots, codes: items.filter((x) => !x[2]).map((x) => x[0]), khongLua: new Set(items.filter((x) => x[2]).map((x) => x[0].toUpperCase())) };
}

export const lotHien = (l: string | null) => (l && l.length === 10 ? `${l.slice(0, 6)}-${l.slice(6)}` : l || 'Mất tem');

export type StLineIn = { lot_no?: string | null; item_code?: string | null; kg?: number; khu_vuc?: string | null; note?: string | null };
export function cleanStLine(b: StLineIn): { row?: { lot_no: string | null; item_code: string | null; kg: number; khu_vuc: string | null; note: string | null }; error?: string } {
  const lot = String(b.lot_no ?? '').trim() || null;
  if (lot && !/^\d{10}$/.test(lot)) return { error: 'Số LOT phải đủ 10 số' };
  const item = String(b.item_code ?? '').trim().toUpperCase().slice(0, 32) || null;
  if (!lot && !item) return { error: 'Thùng mất tem phải nhập mã hàng' };
  const kg = Number(b.kg);
  if (!Number.isFinite(kg) || kg <= 0 || kg >= 100000) return { error: 'Trọng lượng phải lớn hơn 0' };
  const chu = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n) || null;
  return { row: { lot_no: lot, item_code: item, kg: Math.round(kg * 1000) / 1000, khu_vuc: chu(b.khu_vuc, 60), note: chu(b.note, 200) } };
}
