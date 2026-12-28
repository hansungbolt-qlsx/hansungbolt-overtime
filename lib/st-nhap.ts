// NHẬP SẢN LƯỢNG SORTING trên điện thoại (anh Hữu 25/12/2026) — cùng bảng nhập với trang "Đăng ký nhập hàng đã Sorting" ở app chính.
// App chính đẩy 2 tệp: 'lot' (mọi LOT đầu vào + mã + thiết bị + RPM) và 'dong' (đang chờ / đã sort + phiếu 31 ngày).
// LOT qua ngày (gio_truoc) + phiếu CHẠY LẠI (chay_lai): cùng luật với st_gio.py / st_core.py — anh Hữu 25/12/2026.
// ⚠ traLot() phải ra ĐÚNG như st_core.tra_lot bên app chính — sửa bên nào cũng phải sửa bên kia (bài kiểm so từng LOT).

export type Phieu = {
  id: number; so: string; ngay: string; inputId: number; lot: string; lan: number; ma: string; may: number | null;
  tu: string; den: string; nguoi: number; kg: number; ea: number; ok: number; ngDau: number; ngLan: number; ngKhac: number;
  ngGhi: string; xong: boolean; fifo: boolean; ghi: string; ver: number; lai: boolean; truoc: Truoc[]; vh: string;
};
/** LOT qua ngày: 1 dòng = phần lựa của 1 ngày trước ngày sort: [ngày, bắt đầu, kết thúc]. */
export type Truoc = [string, string, string];
/** kieu của lệnh: không có = phiếu Sorting · 'cong' = phiếu hàng cong (anh Hữu 26/12/2026). */
export type Op<D = NhapData> = {
  id: string; viec: 'them' | 'sua' | 'xoa'; entry_id: number | null; base_ver: number | null; data: D;
  status: 'cho' | 'dang' | 'xong' | 'loi' | 'bo'; loi: string | null; entry_no: string | null; created_by_name: string | null; created_at: string;
};
/** Đúng tên trường của form app chính (st_core.kiem_va_ghi). */
export type NhapData = {
  input_id: number; lot_no: string; entry_no?: string; gdcode: string; pass_no: number; sort_date: string; machine_id: number; start_time: string; end_time: string;
  operator_count: number; input_kg: number; input_ea: number; ok_ea: number; ng_dau_than_ea: number; ng_lan_ea: number; ng_khac_ea: number;
  ng_khac_note: string; note: string; done: boolean; fifo_override: boolean; fifo_note: string;
  chay_lai: boolean; gio_truoc: Truoc[]; nguoi_vh?: string; lot_xm?: string; con_kg?: number; kieu?: undefined;
};
type Item = [string, string, string, string, string, string, number, number];      // mã, tên, quy cách, nhóm, Part No, khách, NAMI, không cần lựa
type LotRow = [number, string, number, number, string, string, string, string, number, number, number]; // id, lot, lần, mã, nguồn, NCC, chỉ thị, ngày về, kg, ea, ERP đã xoá
type TtRow = [number, number, string, number, number, number, number, number, number]; // id, xong, đã sang CĐ sau, đã kg, đã ea, số phiếu, còn kg, còn ea, đang chờ
export type TepLot = { items: Item[]; nguon: Record<string, string>; may: [number, string, string, number][]; rpm: [number, number, string, number][]; lots: LotRow[] };
/** ng / cong / noi: chỉ có khi app chính đã lên bản 26/12/2026. */
export type TepDong = { tt: TtRow[]; phieu: DongPhieu[]; ng?: string[]; cong?: { ton: TonCong[]; phieu: DongCong[] }; noi?: Record<string, Noi89>; muon?: [number, number][]; pk?: PkRow[] | null; co?: CoRow[] | null; nguoi?: string[]; xoa?: [number, string, string][] };   // xoa: LOT bị bỏ khỏi hàng chờ [id, lý do, ngày]
/** Hàng chờ Packing app chính tính sẵn (pk_core.hang_cho): lot, mã, tên, nhóm, vào hàng chờ từ, từ ngày, chỉ thị, tổng EA, đã đóng EA, còn EA, còn kg. */
type PkRow = [string, string, string, string, string, string, string, number, number, number, number];
/** Hàng chờ Coating (ct_core.hang_cho): lot, mã, tên, nhóm, vào hàng chờ từ, ngày về, chỉ thị, tổng kg, đã Coating kg, còn EA, còn kg. */
export type CoRow = PkRow;
/** muon: LOT lần 1 đã Coating mà chưa có phiếu lựa [id, kg chưa có phiếu] → vẫn nhập được phiếu lần 1 muộn (st_core.lan_1_muon).
 *  LOT 89 → LOT xi mạ đã nối + gợi ý [LOT, EA, ngày về YYYYMMDD, khớp số lượng, đã nối đủ]. Lựa lần 2 bắt buộc chọn theo tem mới lưu được. */
export type Noi89 = [string, [string, number, string, number, number][]];
export type TonCong = [string, string, number, number | null, string];           // mã, tên, chờ ép kg, EA, ngày ép cuối
type DongCong = [number, string, string, LoaiCong, string, string, number | null, string, string, number, number, number, string, string, number];
type DongPhieu = (string | number | null | Truoc[])[];

export type LotInfo = {
  inputId: number; lot: string; lan: number; nguon: string; vendor: string; ma: string; ten: string; quyCach: string; nhom: string;
  partno: string; khach: string; saeji: string; ngayVe: string; kg: number; ea: number; daKg: number; daEa: number; nPhieu: number;
  conKg: number; conEa: number; lichSu: Phieu[]; fifo: { lot: string; ngay: string; kg: number }[];
};
/** duocLai / lai: LOT đã rời hàng chờ / đã lựa xong → nhập được phiếu CHẠY LẠI (lai = lần lựa mà phiếu gắn vào). */
/** lan1: LOT 86A đã Coating mà chưa có phiếu lần 1 → phải hỏi đang nhập lần 1 hay lần 2. */
export type KqTra = { ok: true; x: LotInfo; duocLai: boolean; lan1?: LotInfo } | { ok: false; lot: string; loi: string; lichSu: Phieu[]; lai?: LotInfo };

export const chuanLot = (s: string) => (s || '').replace(/\D/g, '').slice(0, 10);

export function docPhieu(r: DongPhieu): Phieu {
  const n = (i: number) => Number(r[i]) || 0, s = (i: number) => String(r[i] ?? '');
  return { id: n(0), so: s(1), ngay: s(2), inputId: n(3), lot: s(4), lan: n(5), ma: s(6), may: r[7] === null ? null : n(7), tu: s(8), den: s(9), nguoi: n(10),
    kg: n(11), ea: n(12), ok: n(13), ngDau: n(14), ngLan: n(15), ngKhac: n(16), ngGhi: s(17), xong: n(18) === 1, fifo: n(19) === 1, ghi: s(20), ver: n(21), lai: n(22) === 1, truoc: Array.isArray(r[23]) ? r[23] : [], vh: s(24) };
}

export class DuLieuSt {
  readonly theoLot = new Map<string, LotRow[]>();
  readonly theoId = new Map<number, LotRow>();
  readonly tt = new Map<number, TtRow>();
  readonly phieu: Phieu[];
  readonly cong: PhieuCong[];
  private readonly muon: Map<number, number>;
  private readonly rpmMap = new Map<string, number>();
  constructor(readonly l: TepLot, readonly d: TepDong) {
    for (const x of l.lots) {
      this.theoId.set(x[0], x);
      const c = this.theoLot.get(x[1]);
      if (c) c.push(x); else this.theoLot.set(x[1], [x]);
    }
    for (const t of d.tt) this.tt.set(t[0], t);
    this.muon = new Map(d.muon ?? []);
    this.phieu = d.phieu.map(docPhieu);
    this.cong = (d.cong?.phieu ?? []).map(([id, so, ngay, loai, ma, lot, may, tu, den, ok, cong, ep, vh, ghi, ver]) => ({ id, so, ngay, loai, ma, lot, may, tu, den, ok, cong, ep, vh, ghi, ver }));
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
    const m = cac.find((y) => this.muon.has(y[0])), kgM = m ? this.muon.get(m[0])! : 0;
    const lan1 = m && { ...this.thongTin(m), conKg: kgM, conEa: m[8] ? Math.round((m[9] * kgM) / m[8]) : 0 };
    if (!x && lan1) return { ok: true, duocLai: false, x: lan1 };
    if (!x) {
      const y = cac.find((z) => !z[10]) ?? cac[0], cuoi = cac.filter((z) => !z[10]).at(-1);
      return { ok: false, lai: cuoi && this.thongTin(cuoi), lot, loi: y[10] ? 'ERP đã xoá LOT này' : this.tt.get(y[0])?.[2] || 'LOT đã sort xong', lichSu: this.lichSu(ids) };
    }
    const it = this.l.items[x[3]];
    const fifo = it[6] ? this.l.lots.filter((y) => y[3] === x[3] && y[2] === x[2] && this.tt.get(y[0])?.[8]
      && (y[7] < x[7] || (y[7] === x[7] && y[1] < x[1]))).sort((a, b) => (a[7] + a[1] < b[7] + b[1] ? -1 : 1))
      .map((y) => ({ lot: `${y[1].slice(0, 6)}-${y[1].slice(6)}`, ngay: y[7].split('-').reverse().join('/'), kg: this.tt.get(y[0])![6] })) : [];
    return { ok: true, duocLai: !this.tt.get(x[0])?.[8], x: { ...this.thongTin(x), fifo }, lan1 };
  }

  private thongTin(x: LotRow): LotInfo {
    const it = this.l.items[x[3]], t = this.tt.get(x[0]);
    return {
      inputId: x[0], lot: x[1], lan: x[2], nguon: this.l.nguon[x[4]] ?? x[4], vendor: x[5], ma: it[0], ten: it[1], quyCach: it[2], nhom: it[3], partno: it[4], khach: it[5],
      saeji: x[6], ngayVe: x[7], kg: x[8], ea: x[9], daKg: t?.[3] ?? 0, daEa: t?.[4] ?? 0, nPhieu: t?.[5] ?? 0,
      conKg: t ? t[6] : Math.round(x[8] * 1000) / 1000, conEa: t ? t[7] : x[8] ? Math.round(x[9]) : 0, lichSu: t?.[5] ? this.lichSu([x[0]]) : [], fifo: [] };
  }
}

// ─────────── HÀNG CHỜ chỉ để xem (anh Hữu 26/12/2026) — bằng st_core.hang_cho và pk_core.hang_cho bên app chính ───────────
export type LotCho = { lot: string; ma: string; ten: string; nhom: string; lan: number; nguon: string; ngay: string; saeji: string; kg: number; ea: number; daLam: string };
export type MaCho = { khoa: string; ma: string; ten: string; nhom: string; lan: number; kg: number; lots: LotCho[] };
const soCho = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d });
export function choSorting(dl: DuLieuSt): LotCho[] {
  return dl.d.tt.filter((t) => t[8]).flatMap((t) => {
    const x = dl.theoId.get(t[0]);
    if (!x) return [];
    const it = dl.l.items[x[3]];
    return [{ lot: x[1], ma: it[0], ten: it[1], nhom: it[3], lan: x[2], nguon: x[5] || (dl.l.nguon[x[4]] ?? x[4]), ngay: x[7], saeji: x[6], kg: t[6], ea: t[7], daLam: t[3] > 0 ? `đã lựa ${soCho(t[3], 1)} / ${soCho(x[8], 1)} Kg` : '' }];
  });
}
/** null = app chính chưa gửi hoặc chưa đọc được tem đóng gói ERP. */
export function choPacking(dl: DuLieuSt): LotCho[] | null {
  return dl.d.pk?.map(([lot, ma, ten, nhom, nguon, ngay, saeji, tong, da, ea, kg]) => ({ lot, ma, ten, nhom, lan: 1, nguon, ngay, saeji, kg, ea, daLam: da > 0 ? `đã đóng ${soCho(da)} / ${soCho(tong)} EA` : '' })) ?? null;
}
export function choCoating(co: CoRow[]): LotCho[] {
  return co.map(([lot, ma, ten, nhom, nguon, ngay, saeji, tong, da, ea, kg]) => ({ lot, ma, ten, nhom, lan: 1, nguon, ngay, saeji, kg, ea, daLam: da > 0 ? `đã Coating ${soCho(da, 1)} / ${soCho(tong, 1)} Kg` : '' }));
}
/** Gom theo mã + lần lựa, LOT cũ nhất trước. Tìm theo mã, tên, LOT (có hoặc không có gạch), chỉ thị. */
export function gomCho(lots: LotCho[], tim: string): MaCho[] {
  const q = tim.trim().toLowerCase().replace(/^(\d{6})-(\d)/, '$1$2'), m = new Map<string, MaCho>();
  for (const x of [...lots].sort((a, b) => (a.ngay + a.lot < b.ngay + b.lot ? -1 : 1))) {
    if (q && ![x.lot, x.ma, x.ten, x.saeji].some((v) => v.toLowerCase().includes(q))) continue;
    const khoa = `${x.ma}|${x.lan}`, g = m.get(khoa);
    if (g) { g.lots.push(x); g.kg += x.kg; } else m.set(khoa, { khoa, ma: x.ma, ten: x.ten, nhom: x.nhom, lan: x.lan, kg: x.kg, lots: [x] });
  }
  return [...m.values()];
}

export const homNayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/, RE_GIO = /^([01]\d|2[0-3]):[0-5]\d$/;
const phut = (a: string, b: string) => Number(b.slice(0, 2)) * 60 + Number(b.slice(3)) - Number(a.slice(0, 2)) * 60 - Number(a.slice(3));
const congNgay = (s: string, n: number) => new Date(Date.parse(s) + n * 86400_000).toISOString().slice(0, 10);
export const gioDung = (g: string) => RE_GIO.test(g);
/** Gõ giờ bằng bàn phím số: '1530' → 15:30, '930' / '9:30' → 09:30. Chưa đủ số thì giữ nguyên phần đang gõ, không đoán ('153' → '15:3'). */
export function goGio(s: string): string {
  const t = s.trim().replace(/[.,hH\s]/g, ':'), m = /^(\d{1,2}):(\d{0,2})/.exec(t);
  if (m) return m[2].length === 2 ? `${m[1].padStart(2, '0')}:${m[2]}` : m[0];
  const d = t.replace(/\D/g, '').slice(0, 4);
  if (d.length === 3 && d[0] > '2') return `0${d[0]}:${d.slice(1)}`;
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
}
/** Giờ lựa, cùng luật với app chính (st_gio.kiem). Trả câu lỗi, '' = đúng. LOT qua ngày: mỗi ngày đủ bắt đầu + kết thúc. */
export function kiemGio(ngay: string, tu: string, den: string, truoc: Truoc[] | null): string {
  if ([tu, den, ...(truoc ?? []).flatMap((t) => [t[1], t[2]])].some((g) => g && !RE_GIO.test(g))) return 'Giờ chưa đúng. Gõ đủ 4 số, ví dụ 1530 là 15:30';
  if (!truoc) return tu && den && phut(tu, den) <= 0 ? 'Giờ hoàn thành phải sau giờ bắt đầu. LOT bắt đầu từ hôm trước thì tích Qua ngày' : '';
  if (!tu || !den || truoc.some((t) => !t[1] || !t[2])) return 'LOT qua ngày phải nhập đủ giờ bắt đầu và kết thúc của từng ngày';
  if (new Set(truoc.map((t) => t[0])).size !== truoc.length || truoc.some((t) => !RE_NGAY.test(t[0]) || t[0] >= ngay || t[0] < congNgay(ngay, -31)))
    return 'Ngày hôm trước không đúng: phải trước ngày sort, trong 31 ngày, mỗi ngày 1 dòng';
  if (truoc.some((t) => phut(t[1], t[2]) <= 0)) return 'Hôm trước: giờ kết thúc phải sau giờ bắt đầu';
  return phut(tu, den) <= 0 ? 'Hôm nay: giờ kết thúc phải sau giờ bắt đầu' : '';
}
/** Giờ hoàn thành mặc định = lúc bấm Lưu (anh Hữu 28/12/2026): chỉ phiếu mới của hôm nay, người nhập chưa gõ giờ. '' = phải tự nhập. */
export const denMacDinh = (ngay: string, phieuMoi: boolean, luc = Date.now()): string =>
  phieuMoi && ngay === homNayVn() ? new Date(luc + 7 * 3600_000).toISOString().slice(11, 16) : '';
/** Giờ bắt đầu mặc định = giờ hoàn thành của thùng liền trước trên cùng thiết bị, cùng ngày (anh Hữu 28/12/2026). Chỉ xét thùng xong trước giờ hoàn thành của phiếu này. '' = phải tự nhập. */
export function tuMacDinh(phieu: { may: number | null; ngay: string; den: string }[], may: number, ngay: string, den: string): string {
  if (!may) return '';
  return phieu.reduce((m, p) => (p.may === may && p.ngay === ngay && RE_GIO.test(p.den) && (!RE_GIO.test(den) || p.den < den) && p.den > m ? p.den : m), '');
}
/** Mọi phiếu có thiết bị + giờ hoàn thành: Sorting, Hàng cong, cả phiếu vừa lưu app chính chưa nhận. bo = lệnh đang nhập / sửa lại. */
export const gioCacMay = (dl: { phieu: Phieu[]; cong: PhieuCong[] } | null | undefined, ops: Op<NhapData | CongData>[], bo: (string | null | undefined)[]) => [
  ...(dl?.phieu ?? []), ...(dl?.cong ?? []),
  ...ops.filter((c) => c.viec === 'them' && (c.status === 'cho' || c.status === 'dang') && !bo.includes(c.id))
    .map(({ data: d }) => ({ may: d.machine_id, ngay: d.kieu === 'cong' ? d.ngay : d.sort_date, den: d.end_time }))];
/** Phiếu mới bắt buộc đủ giờ (anh Hữu 28/12/2026). cu = phiếu đang sửa: phiếu cũ vốn thiếu giờ thì vẫn sửa được chỗ khác, phiếu đã đủ giờ thì không được xoá giờ. */
export const thieuGio = (tu: string, den: string, cu?: { tu: string; den: string } | null): string =>
  (!tu || !den) && (!cu || (!!cu.tu && !!cu.den)) ? 'Phải nhập giờ Bắt đầu và Hoàn thành mới lưu được' : '';
/** Số phút lựa của từng ngày (cũ → mới). */
export const phutTungNgay = (tu: string, den: string, truoc: Truoc[]) => [...truoc.map((t) => phut(t[1], t[2])), phut(tu, den)];
/** '08:00–10:30' · qua ngày: '18:15–19:30 (02/01) + 07:30–08:55'. */
export const hienGio = (tu: string, den: string, truoc: Truoc[]) =>
  [...truoc.map(([d, a, b]) => `${a}–${b} (${d.slice(8)}/${d.slice(5, 7)})`), tu + (den && `–${den}`)].join(' + ');
/** Gợi ý ngày trước + giờ bắt đầu theo máy (như st_core.goi_y_truoc): LOT qua ngày thường bắt đầu ngay sau LOT cuối của máy. */
export function goiYTruoc(phieu: { may: number | null; ngay: string; den: string }[], may: number, ngay: string): { ngay: string; tu: string } {
  const c = phieu.filter((p) => p.may === may && p.ngay < ngay && p.ngay >= congNgay(ngay, -7));
  if (!may || !c.length) return { ngay: congNgay(ngay, new Date(ngay).getUTCDay() === 1 ? -2 : -1), tu: '' };
  const d = c.reduce((m, p) => (p.ngay > m ? p.ngay : m), '');
  return { ngay: d, tu: c.filter((p) => p.ngay === d).reduce((m, p) => (p.den > m ? p.den : m), '') };
}
/** Đọc ô số lượng (EA): '12,500' / '12.500' là 12500, không phải 12,5. */
export const soEa = (s: string) => { const t = s.trim(); return t === '' ? 0 : Number(/^\d{1,3}([.,]\d{3})+$/.test(t) ? t.replace(/[.,]/g, '') : t.replace(',', '.')); };
/** Kiểm + chuẩn hoá trước khi lưu lệnh (điện thoại và API dùng chung). App chính vẫn kiểm lại lần cuối. */
export function kiemNhap(d: Partial<NhapData> | null | undefined): { data?: NhapData; loi?: string } {
  if (!d) return { loi: 'Thiếu dữ liệu' };
  const so = (v: unknown) => (v === '' || v === null || v === undefined ? 0 : Number(v));
  const chu = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
  const lot = chu(d.lot_no, 16), ngay = chu(d.sort_date, 10);
  if (!Number.isInteger(d.input_id) || !lot) return { loi: 'Chưa quét LOT' };
  if (!RE_NGAY.test(ngay) || Number.isNaN(Date.parse(ngay))) return { loi: 'Ngày sort không hợp lệ' };
  if (ngay > homNayVn()) return { loi: 'Ngày sort không được sau hôm nay' };
  const may = so(d.machine_id);
  if (!Number.isInteger(may) || may <= 0) return { loi: 'Chưa chọn thiết bị' };
  const tu = chu(d.start_time, 5), den = chu(d.end_time, 5);
  if ((tu && !RE_GIO.test(tu)) || (den && !RE_GIO.test(den))) return { loi: 'Giờ không hợp lệ' };
  const lai = d.chay_lai === true, truoc = (Array.isArray(d.gio_truoc) ? d.gio_truoc : []).slice(0, 31)
    .map((t) => [chu(t?.[0], 10), chu(t?.[1], 5), chu(t?.[2], 5)] as Truoc).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (truoc.some((t) => [t[1], t[2]].some((g) => g && !RE_GIO.test(g)))) return { loi: 'Giờ không hợp lệ' };
  const loiGio = kiemGio(ngay, tu, den, truoc.length ? truoc : null);
  if (loiGio) return { loi: loiGio };
  const kg = so(d.input_kg), ea = so(d.input_ea), n1 = so(d.ng_dau_than_ea), n2 = so(d.ng_lan_ea), n3 = so(d.ng_khac_ea), ng = so(d.operator_count);
  const ok = String(d.ok_ea ?? '') === '' ? ea - n1 - n2 - n3 : so(d.ok_ea);
  if (![kg, ea, ok, n1, n2, n3, ng].every((v) => Number.isFinite(v) && v < 1e9)) return { loi: 'Số nhập không hợp lệ' };
  if (kg < 0 || (kg === 0 && !lai)) return { loi: 'Trọng lượng sort phải > 0' };
  if (ea <= 0) return { loi: lai ? 'Phiếu chạy lại phải nhập Số lượng (EA)' : 'Số lượng (EA) phải > 0' };
  if (n1 < 0 || n2 < 0 || n3 < 0) return { loi: 'Số NG không được âm' };
  if (ok < 0 || n1 + n2 + n3 > ea) return { loi: 'Số NG lớn hơn số lượng sort' };
  if (Math.round(ok) + Math.round(n1 + n2 + n3) > Math.round(ea)) return { loi: 'Số OK + NG lớn hơn số lượng sort' };
  const qua = d.fifo_override === true, lyDo = chu(d.fifo_note, 255);
  if (qua && !lyDo) return { loi: 'Xác nhận cho qua FIFO phải ghi lý do' };
  return { data: { input_id: d.input_id as number, lot_no: lot, entry_no: chu(d.entry_no, 24) || undefined, gdcode: chu(d.gdcode, 32), pass_no: so(d.pass_no) || 1,
    sort_date: ngay, machine_id: may, start_time: tu, end_time: den, operator_count: Math.max(Math.trunc(ng), 1), input_kg: Math.round(kg * 1000) / 1000,
    input_ea: Math.round(ea), ok_ea: Math.round(ok), ng_dau_than_ea: Math.round(n1), ng_lan_ea: Math.round(n2), ng_khac_ea: Math.round(n3),
    ng_khac_note: chu(d.ng_khac_note, 255), note: chu(d.note, 500), done: lai || d.done === true, fifo_override: qua && !lai, fifo_note: lyDo,
    chay_lai: lai, gio_truoc: truoc, nguoi_vh: d.nguoi_vh === undefined ? undefined : chu(d.nguoi_vh, 64), lot_xm: d.lot_xm ? chuanLot(chu(d.lot_xm, 20)) : undefined,
    con_kg: typeof d.con_kg === 'number' && Number.isFinite(d.con_kg) ? Math.round(d.con_kg * 1000) / 1000 : undefined } };
}

// ─────────── HÀNG CONG (anh Hữu 26/12/2026) — cùng luật với st_cong.kiem_va_ghi bên app chính ───────────
export type LoaiCong = 'CHAY_LAI' | 'EP' | 'EP_LAI' | 'DEM';
export const TEN_CONG: Record<LoaiCong, string> = { CHAY_LAI: 'Cong chạy lại', EP: 'Ép thẳng', EP_LAI: 'Ép thẳng chạy lại', DEM: 'Đếm tồn thực tế' };
export type PhieuCong = { id: number; so: string; ngay: string; loai: LoaiCong; ma: string; lot: string; may: number | null; tu: string; den: string; ok: number; cong: number; ep: number; vh: string; ghi: string; ver: number };
export type CongData = { kieu: 'cong'; entry_no?: string; loai: LoaiCong; gdcode: string; ngay: string; lot_no: string; machine_id: number | null; start_time: string; end_time: string;
  ok_ea: number; cong_kg: number; ep_kg: number; nguoi_vh: string; note: string };

/** LOT tự tạo kế tiếp của ngày (như st_cong.lot_goi_y): YYMMDD + 0901, 0902… lots = LOT đã dùng, kể cả phiếu app chính chưa nhận. */
export function lotCongMoi(ngay: string, lots: string[]): string {
  const dau = ngay.slice(2).replace(/-/g, '');
  const n = lots.filter((l) => l.startsWith(dau)).map((l) => Number(l.slice(6))).filter((v) => v > 900 && v < 8999);
  return dau + String(Math.max(900, ...n) + 1).padStart(4, '0');
}
export function kiemCong(d: Partial<CongData> | null | undefined): { data?: CongData; loi?: string } {
  if (!d) return { loi: 'Thiếu dữ liệu' };
  const so = (v: unknown) => (v === '' || v === null || v === undefined ? 0 : Number(v));
  const chu = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
  const loai = d.loai as LoaiCong, ngay = chu(d.ngay, 10), gdcode = chu(d.gdcode, 32), tu = chu(d.start_time, 5), den = chu(d.end_time, 5);
  if (!['CHAY_LAI', 'EP', 'EP_LAI'].includes(loai)) return { loi: 'Chưa chọn loại phiếu' };
  if (!gdcode) return { loi: 'Chưa chọn mã hàng' };
  if (!RE_NGAY.test(ngay) || Number.isNaN(Date.parse(ngay))) return { loi: 'Ngày không hợp lệ' };
  if (ngay > homNayVn()) return { loi: 'Ngày không được sau hôm nay' };
  if ((tu && !RE_GIO.test(tu)) || (den && !RE_GIO.test(den))) return { loi: 'Giờ không hợp lệ' };
  let ok = so(d.ok_ea), cong = so(d.cong_kg), ep = so(d.ep_kg), lot = '', may: number | null = null;
  if (![ok, cong, ep].every((v) => Number.isFinite(v) && v >= 0 && v < 1e9)) return { loi: 'Số nhập không hợp lệ' };
  if (loai === 'EP') {
    ok = 0; cong = 0;
    if (Math.round(ep * 1000) <= 0) return { loi: 'Phải nhập kg đem ép' };
  } else {
    ep = 0; ok = Math.round(ok);
    if (ok <= 0 && Math.round(cong * 1000) <= 0) return { loi: 'Phải nhập số lượng đạt hoặc kg cong cuối' };
    lot = String(d.lot_no ?? '').replace(/\D/g, '');
    if (lot.length === 9) lot = lot.slice(0, 6) + lot.slice(6).padStart(4, '0');       // '261226-901'
    const n = Number(lot.slice(6)), ngayLot = `20${lot.slice(0, 2)}-${lot.slice(2, 4)}-${lot.slice(4, 6)}`;
    if (lot.length !== 10 || n < 500 || n > 8999) return { loi: 'LOT tự tạo phải có số cuối từ 500 trở lên, vd 261226-901' };
    if (Number.isNaN(Date.parse(ngayLot)) || new Date(ngayLot).toISOString().slice(0, 10) !== ngayLot) return { loi: '6 số đầu của LOT phải là ngày (năm, tháng, ngày)' };
    may = so(d.machine_id);
    if (!Number.isInteger(may) || may <= 0) return { loi: 'Chưa chọn thiết bị' };
  }
  return { data: { kieu: 'cong', entry_no: chu(d.entry_no, 24) || undefined, loai, gdcode, ngay, lot_no: lot, machine_id: may, start_time: tu, end_time: den,
    ok_ea: ok, cong_kg: Math.round(cong * 1000) / 1000, ep_kg: Math.round(ep * 1000) / 1000, nguoi_vh: chu(d.nguoi_vh, 64), note: chu(d.note, 300) } };
}
