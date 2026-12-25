// NHẬP SẢN LƯỢNG SORTING trên điện thoại (anh Hữu 25/12/2026) — cùng bảng nhập với trang "Đăng ký nhập hàng đã Sorting" ở app chính.
// App chính đẩy 2 tệp: 'lot' (mọi LOT đầu vào + mã + thiết bị + RPM) và 'dong' (đang chờ / đã sort + phiếu 31 ngày).
// ⚠ traLot() phải ra ĐÚNG như st_core.tra_lot bên app chính — sửa bên nào cũng phải sửa bên kia (bài kiểm so từng LOT).

export type Phieu = {
  id: number; so: string; ngay: string; inputId: number; lot: string; lan: number; ma: string; may: number | null;
  tu: string; den: string; nguoi: number; kg: number; ea: number; ok: number; ngDau: number; ngLan: number; ngKhac: number;
  ngGhi: string; xong: boolean; fifo: boolean; ghi: string; ver: number;
};
export type Op = {
  id: string; viec: 'them' | 'sua' | 'xoa'; entry_id: number | null; base_ver: number | null; data: NhapData;
  status: 'cho' | 'dang' | 'xong' | 'loi' | 'bo'; loi: string | null; entry_no: string | null; created_by_name: string | null; created_at: string;
};
/** Đúng tên trường của form app chính (st_core.kiem_va_ghi). */
export type NhapData = {
  input_id: number; lot_no: string; entry_no?: string; gdcode: string; pass_no: number; sort_date: string; machine_id: number; start_time: string; end_time: string;
  operator_count: number; input_kg: number; input_ea: number; ok_ea: number; ng_dau_than_ea: number; ng_lan_ea: number; ng_khac_ea: number;
  ng_khac_note: string; note: string; done: boolean; fifo_override: boolean; fifo_note: string;
};
type Item = [string, string, string, string, string, string, number, number];      // mã, tên, quy cách, nhóm, Part No, khách, NAMI, không cần lựa
type LotRow = [number, string, number, number, string, string, string, string, number, number, number]; // id, lot, lần, mã, nguồn, NCC, chỉ thị, ngày về, kg, ea, ERP đã xoá
type TtRow = [number, number, string, number, number, number, number, number, number]; // id, xong, đã sang CĐ sau, đã kg, đã ea, số phiếu, còn kg, còn ea, đang chờ
export type TepLot = { items: Item[]; nguon: Record<string, string>; may: [number, string, string, number][]; rpm: [number, number, string, number][]; lots: LotRow[] };
export type TepDong = { tt: TtRow[]; phieu: (string | number | null)[][] };

export type LotInfo = {
  inputId: number; lot: string; lan: number; nguon: string; vendor: string; ma: string; ten: string; quyCach: string; nhom: string;
  partno: string; khach: string; saeji: string; ngayVe: string; kg: number; ea: number; daKg: number; daEa: number; nPhieu: number;
  conKg: number; conEa: number; lichSu: Phieu[]; fifo: { lot: string; ngay: string; kg: number }[];
};
export type KqTra = { ok: true; x: LotInfo } | { ok: false; lot: string; loi: string; lichSu: Phieu[] };

export const chuanLot = (s: string) => (s || '').replace(/\D/g, '').slice(0, 10);

export function docPhieu(r: (string | number | null)[]): Phieu {
  const n = (i: number) => Number(r[i]) || 0, s = (i: number) => String(r[i] ?? '');
  return { id: n(0), so: s(1), ngay: s(2), inputId: n(3), lot: s(4), lan: n(5), ma: s(6), may: r[7] === null ? null : n(7), tu: s(8), den: s(9), nguoi: n(10),
    kg: n(11), ea: n(12), ok: n(13), ngDau: n(14), ngLan: n(15), ngKhac: n(16), ngGhi: s(17), xong: n(18) === 1, fifo: n(19) === 1, ghi: s(20), ver: n(21) };
}

export class DuLieuSt {
  readonly theoLot = new Map<string, LotRow[]>();
  readonly theoId = new Map<number, LotRow>();
  readonly tt = new Map<number, TtRow>();
  readonly phieu: Phieu[];
  private readonly rpmMap = new Map<string, number>();
  constructor(readonly l: TepLot, d: TepDong) {
    for (const x of l.lots) {
      this.theoId.set(x[0], x);
      const c = this.theoLot.get(x[1]);
      if (c) c.push(x); else this.theoLot.set(x[1], [x]);
    }
    for (const t of d.tt) this.tt.set(t[0], t);
    this.phieu = d.phieu.map(docPhieu);
    for (const [i, lan, nhom, rpm] of l.rpm) this.rpmMap.set(`${l.items[i][0]}|${lan}|${nhom}`, rpm);
  }

  ten(ma: string): string { return this.l.items.find((i) => i[0] === ma)?.[1] ?? ''; }
  may(id: number | null) { return this.l.may.find((m) => m[0] === id); }
  rpm(mayId: number, ma: string, lan: number): { rpm: number; nhom: string } | null {
    const nhom = this.may(mayId)?.[2] ?? '';
    const r = this.rpmMap.get(`${ma}|${lan}|${nhom}`);
    return r ? { rpm: r, nhom } : null;
  }

  private lichSu(ids: number[]): Phieu[] { return this.phieu.filter((p) => ids.includes(p.inputId)); }

  tra(chuoi: string): KqTra {
    const lot = chuanLot(chuoi);
    if (lot.length !== 10) return { ok: false, lot: '', loi: 'Mã LOT không hợp lệ (cần 10 số, vd 261003-0154)', lichSu: [] };
    const cac = this.theoLot.get(lot);
    if (!cac) return { ok: false, lot, loi: 'Không có LOT này trong đầu vào Sorting', lichSu: [] };
    const ids = cac.map((x) => x[0]);
    if (cac.some((x) => this.l.items[x[3]][7])) {
      return { ok: false, lot, loi: 'Mã hàng của LOT này đã đăng ký Không cần lựa (trang Mã sản phẩm Sorting)', lichSu: this.lichSu(ids) };
    }
    const x = cac.find((y) => !y[10] && !this.tt.get(y[0])?.[1]);
    if (!x) {
      const y = cac.find((z) => !z[10]) ?? cac[0];
      return { ok: false, lot, loi: y[10] ? 'ERP đã xoá LOT này' : this.tt.get(y[0])?.[2] || 'LOT đã sort xong', lichSu: this.lichSu(ids) };
    }
    const it = this.l.items[x[3]], t = this.tt.get(x[0]);
    const fifo = it[6] ? this.l.lots.filter((y) => y[3] === x[3] && y[2] === x[2] && this.tt.get(y[0])?.[8]
      && (y[7] < x[7] || (y[7] === x[7] && y[1] < x[1]))).sort((a, b) => (a[7] + a[1] < b[7] + b[1] ? -1 : 1))
      .map((y) => ({ lot: `${y[1].slice(0, 6)}-${y[1].slice(6)}`, ngay: y[7].split('-').reverse().join('/'), kg: this.tt.get(y[0])![6] })) : [];
    return { ok: true, x: {
      inputId: x[0], lot, lan: x[2], nguon: this.l.nguon[x[4]] ?? x[4], vendor: x[5], ma: it[0], ten: it[1], quyCach: it[2], nhom: it[3], partno: it[4], khach: it[5],
      saeji: x[6], ngayVe: x[7], kg: x[8], ea: x[9], daKg: t?.[3] ?? 0, daEa: t?.[4] ?? 0, nPhieu: t?.[5] ?? 0,
      conKg: t ? t[6] : Math.round(x[8] * 1000) / 1000, conEa: t ? t[7] : x[8] ? Math.round(x[9]) : 0, lichSu: t?.[5] ? this.lichSu([x[0]]) : [], fifo } };
  }
}

const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/, RE_GIO = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Kiểm + chuẩn hoá trước khi lưu lệnh (điện thoại và API dùng chung). App chính vẫn kiểm lại lần cuối. */
export function kiemNhap(d: Partial<NhapData> | null | undefined): { data?: NhapData; loi?: string } {
  if (!d) return { loi: 'Thiếu dữ liệu' };
  const so = (v: unknown) => (v === '' || v === null || v === undefined ? 0 : Number(v));
  const chu = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
  const lot = chu(d.lot_no, 16), ngay = chu(d.sort_date, 10);
  if (!Number.isInteger(d.input_id) || !lot) return { loi: 'Chưa quét LOT' };
  if (!RE_NGAY.test(ngay) || Number.isNaN(Date.parse(ngay))) return { loi: 'Ngày sort không hợp lệ' };
  const may = so(d.machine_id);
  if (!Number.isInteger(may) || may <= 0) return { loi: 'Chưa chọn thiết bị' };
  const tu = chu(d.start_time, 5), den = chu(d.end_time, 5);
  if ((tu && !RE_GIO.test(tu)) || (den && !RE_GIO.test(den))) return { loi: 'Giờ không hợp lệ' };
  const kg = so(d.input_kg), ea = so(d.input_ea), n1 = so(d.ng_dau_than_ea), n2 = so(d.ng_lan_ea), n3 = so(d.ng_khac_ea), ng = so(d.operator_count);
  const ok = String(d.ok_ea ?? '') === '' ? ea - n1 - n2 - n3 : so(d.ok_ea);
  if (![kg, ea, ok, n1, n2, n3, ng].every((v) => Number.isFinite(v) && v < 1e9)) return { loi: 'Số nhập không hợp lệ' };
  if (kg <= 0) return { loi: 'Trọng lượng sort phải > 0' };
  if (ea <= 0) return { loi: 'Số lượng (EA) phải > 0' };
  if (n1 < 0 || n2 < 0 || n3 < 0) return { loi: 'Số NG không được âm' };
  if (ok < 0 || n1 + n2 + n3 > ea) return { loi: 'Số NG lớn hơn số lượng sort' };
  const qua = d.fifo_override === true, lyDo = chu(d.fifo_note, 255);
  if (qua && !lyDo) return { loi: 'Xác nhận cho qua FIFO phải ghi lý do' };
  return { data: { input_id: d.input_id as number, lot_no: lot, entry_no: chu(d.entry_no, 24) || undefined, gdcode: chu(d.gdcode, 32), pass_no: so(d.pass_no) || 1,
    sort_date: ngay, machine_id: may, start_time: tu, end_time: den, operator_count: Math.max(Math.trunc(ng), 1), input_kg: Math.round(kg * 1000) / 1000,
    input_ea: Math.round(ea), ok_ea: Math.round(ok), ng_dau_than_ea: Math.round(n1), ng_lan_ea: Math.round(n2), ng_khac_ea: Math.round(n3),
    ng_khac_note: chu(d.ng_khac_note, 255), note: chu(d.note, 500), done: d.done === true, fifo_override: qua, fifo_note: lyDo } };
}
