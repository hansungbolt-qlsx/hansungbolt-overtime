'use client';

// ĐĂNG KÝ NHẬP HÀNG ĐÃ SORTING trên điện thoại (anh Hữu 25/12/2026) — cùng ô nhập, cùng cách tính, cùng cảnh báo với app chính
// (app/templates/sorting/nhap/nhap.html). Lưu → app chính lấy trong khoảng 1 phút, ghi phiếu, trả số phiếu hoặc lý do từ chối.
import { useEffect, useState } from 'react';
import BarcodeScanButton from './BarcodeScanButton';
import { ChonNguoi, ChuaCoDanhSach, KhungCho, KhungTuChoi, MatNhip, ONgayGio, OSo, OSoNguoi } from './StChung';
import { useStNhap } from './useStNhap';
import { datDangNhapDo } from '@/lib/dang-nhap-do';
import { lotHien } from '@/lib/st-kk';
import { chuanLot, denMacDinh, goiYTruoc, hienGio, kiemGio, kiemNhap, phutTungNgay, soEa, thieuGio, tuMacDinh, type KqTra, type LotInfo, type NhapData, type Op, type Phieu } from '@/lib/st-nhap';

type O = { ngay: string; may: string; nguoi: string; tu: string; den: string; kg: string; ea: string; ngDau: string; ngLan: string; ngKhac: string; ngGhi: string; ok: string; ghi: string;
  xong: boolean; qua: boolean; lyDo: string; quaNgay: boolean; truoc: Dong[]; vh: string | null; xm: string; hetCho: boolean };   // hetCho = đã xác nhận nhập LOT không còn trong hàng chờ · vh null = chủ tài khoản · xm = LOT xi mạ trên tem (hàng 89)
/** 1 ngày trước của LOT qua ngày. tayD / tayA = người dùng đã tự sửa → không gợi ý đè. */
type Dong = { d: string; a: string; b: string; tayD?: boolean; tayA?: boolean };
/** Đang nhập mới (sua = null), sửa phiếu đã vào app chính, hoặc sửa lại lệnh bị từ chối (thay). */
type Goc = { inputId: number; lot: string; ma: string; lan: number; phieu: Phieu | null; thay: string | null; uid: string; lai: boolean };
const nf = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const so = (s: string) => (s.trim() === '' ? 0 : Number(s.trim().replace(',', '.')));
const homNay = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const ngayVn = (s: string) => s.split('-').reverse().join('/');
const trong = (): O => ({ ngay: homNay(), may: '', nguoi: '1', tu: '', den: '', kg: '', ea: '', ngDau: '0', ngLan: '0', ngKhac: '0', ngGhi: '', ok: '', ghi: '', xong: true, qua: false, lyDo: '', quaNgay: false, truoc: [], vh: null, xm: '', hetCho: false });
const chuPhut = (p: number) => `${Math.floor(p / 60)} giờ${p % 60 ? ` ${String(p % 60).padStart(2, '0')}` : ''}`;
/** Lượng của 1 lệnh: phiếu chạy lại tính theo EA. */
const luong = (d: NhapData) => (d.chay_lai ? `Chạy lại ${nf(d.input_ea)} EA` : `${nf(d.input_kg, 1)} Kg`);
const congNgay = (s: string, n: number) => new Date(Date.parse(s) + n * 86400_000).toISOString().slice(0, 10);

export default function StNhapView() {
  const st = useStNhap();
  const { dl, nhip, toi, nguoi, busy, err, setErr, msg, setMsg, load, gui, lam, bo } = st;
  const ops = st.ops.filter((x): x is Op => !x.data.kieu);
  const [lotText, setLotText] = useState('');
  const [kqQuet, setKq] = useState<KqTra | null>(null);
  const [goc, setGoc] = useState<Goc | null>(null);
  const [o, setO] = useState<O>(trong);
  const [xemNgay, setXemNgay] = useState(homNay);
  const cho = ops.filter((x) => x.status === 'cho' || x.status === 'dang');
  useEffect(() => { datDangNhapDo('st-nhap', !!goc); return () => datDangNhapDo('st-nhap', false); }, [goc]);

  const lamLai = () => { setGoc(null); setKq(null); setO(trong()); setLotText(''); };
  const choCuaLot = (lot: string, inputId?: number) => cho.filter((x) => x.viec === 'them' && x.data.lot_no === lot && !x.data.chay_lai && x.id !== goc?.uid && (inputId === undefined || x.data.input_id === inputId));
  /** Tra LOT, tính cả phiếu Hoàn thành vừa lưu mà app chính chưa nhận — theo từng lần lựa: chờ phiếu lần 1 không chặn lần 2. */
  function tra(d: NonNullable<typeof dl>, text: string): KqTra {
    const k = d.tra(text);
    if (!k.ok) return k;
    const xong = (i: number) => choCuaLot(k.x.lot, i).some((c) => c.data.done), lan1 = k.lan1 && !xong(k.lan1.inputId) ? k.lan1 : undefined;
    if (!xong(k.x.inputId)) return { ...k, lan1 };
    return lan1 ? { ...k, x: lan1, lan1: undefined, duocLai: false } : { ok: false, lot: k.x.lot, loi: 'LOT đã sort xong, phiếu đang chờ app chính nhận', lichSu: [] };
  }

  /** LOT xi mạ đã nối của LOT 89: theo app chính, hoặc phiếu vừa lưu app chính chưa nhận. */
  const noiCua = (lot: string) => dl?.d.noi?.[lot]?.[0] || choCuaLot(lot).find((c) => c.data.lot_xm)?.data.lot_xm || '';

  function quet(text: string) {
    const xm = chuanLot(text);                     // đang mở LOT 89 mà quét tem xi mạ trên cùng thùng → chọn LOT xi mạ
    if (goc && noi?.[1].some((u) => u[0] === xm)) { setErr(''); setO((v) => ({ ...v, xm })); return; }
    setLotText(text); setErr(''); setMsg('');
    if (chuanLot(text).length !== 10 || !dl) { setKq(null); setGoc(null); return; }
    const k = tra(dl, text);
    setKq(k);
    if (!k.ok) { setGoc(null); return; }
    if (k.lan1) { setGoc(null); return; }            // phải chọn lần 1 hay lần 2 trước
    moLot(k.x);
  }
  function moLot(x: LotInfo) {
    const kgCho = choCuaLot(x.lot, x.inputId).reduce((s, p) => s + p.data.input_kg, 0);         // phiếu vừa lưu, app chính chưa ghi
    const kg = Math.max(Math.round((x.conKg - kgCho) * 1000) / 1000, 0), ea = kgCho && x.conKg ? Math.round((x.conEa * kg) / x.conKg) : x.conEa;
    setGoc({ inputId: x.inputId, lot: x.lot, ma: x.ma, lan: x.lan, phieu: null, thay: null, uid: crypto.randomUUID(), lai: false });
    setO({ ...trong(), kg: String(kg), ea: String(ea), ok: String(ea), xm: noiCua(x.lot) });
  }

  /** Tích / bỏ tích "Chạy lại": LOT đã lựa xong, nay lựa thêm. */
  function batLai(co: boolean) {
    setErr('');
    const i = kq && (kq.ok ? kq.x : kq.lai);
    if (!i || !co) return quet(lotText);
    setGoc({ inputId: i.inputId, lot: i.lot, ma: i.ma, lan: i.lan, phieu: null, thay: null, uid: crypto.randomUUID(), lai: true });
    setO(trong());
  }

  // LOT đang mở mà app chính vừa ghi phiếu → tính lại theo danh sách mới nhất, không giữ số lúc quét
  const kq = ((): KqTra | null => {
    if (!kqQuet?.ok || !dl) return kqQuet;
    const k = goc?.lai ? dl.tra(kqQuet.x.lot) : tra(dl, kqQuet.x.lot);
    return k.ok && k.x.inputId !== kqQuet.x.inputId ? { ok: false, lot: k.x.lot, loi: 'LOT vừa đổi ở app chính, quét lại', lichSu: [] } : k;
  })();
  const lan1 = kq?.ok ? kq.lan1 : undefined;       // LOT 86A đã Coating mà chưa có phiếu lần 1
  const x: LotInfo | null = kq?.ok ? (!lan1 ? kq.x : !goc ? null : goc.inputId === lan1.inputId ? lan1 : kq.x) : (goc?.lai && kq?.lai) || null;
  const noi = goc && !goc.lai ? dl?.d.noi?.[goc.lot] : undefined;                // chỉ LOT 89 lựa lần 2
  const hienLai = goc?.lai || (!goc?.phieu && !!kq && (kq.ok ? kq.duocLai : !!kq.lai));
  const dongLot = goc ? dl?.theoId.get(goc.inputId) : undefined;                 // kg / ea gốc của LOT để đổi kg → EA
  const tongNg = (v: O) => soEa(v.ngDau) + soEa(v.ngLan) + soEa(v.ngKhac);
  const tinhOk = (v: O): O => (v.ea.trim() === '' ? v : { ...v, ok: String(Math.max(soEa(v.ea) - tongNg(v), 0)) });
  const doiKg = (s: string) => setO((v) => { const kg = so(s); return tinhOk({ ...v, kg: s, ea: dongLot && dongLot[8] > 0 && s.trim() !== '' && Number.isFinite(kg) ? String(Math.round((dongLot[9] * kg) / dongLot[8])) : v.ea }); });
  const doi = (k: keyof O, tinh = false) => (e: { target: { value: string } }) => { setErr(''); setO((v) => (tinh ? tinhOk({ ...v, [k]: e.target.value }) : { ...v, [k]: e.target.value })); };
  const fifo = goc && !goc.phieu && !goc.lai && x ? x.fifo.filter((f) => !choCuaLot(chuanLot(f.lot)).some((c) => c.data.done)) : [];

  // LOT đã rời hàng chờ mà chưa có phiếu (đã lựa trong Excel, đã có tem đóng gói…): phải xác nhận mới lưu, tránh nhập trùng (anh Hữu 28/12/2026)
  const hetCho = !!goc && !goc.phieu && !goc.lai && !!kq?.ok && kq.duocLai && x?.inputId === kq.x.inputId;
  const lyDoHet = hetCho ? dl?.d.xoa?.find((r) => r[0] === goc!.inputId) : undefined;

  // ── LOT qua ngày: ngày trước + giờ bắt đầu gợi ý theo LOT cuối của máy (kể cả phiếu vừa lưu, app chính chưa nhận)
  const goiY = (v: O, ngay: string) => goiYTruoc([...(dl?.phieu ?? []), ...cho.filter((c) => c.viec === 'them').map((c) => ({ may: c.data.machine_id, ngay: c.data.sort_date, den: c.data.end_time }))], Number(v.may), ngay);
  const dien = (v: O): O => {                      // đổi máy / ngày sort: điền lại ô người dùng chưa sửa
    if (!v.quaNgay || v.truoc.length !== 1) return v;
    const g = goiY(v, v.ngay), t = v.truoc[0], d = t.tayD ? t.d : g.ngay;
    return { ...v, truoc: [{ ...t, d, a: t.tayA ? t.a : d === g.ngay ? g.tu : '' }] };
  };
  const doiNen = (k: 'ngay' | 'may') => (e: { target: { value: string } }) => { setErr(''); setO((v) => dien({ ...v, [k]: e.target.value })); };
  const tichQua = (co: boolean) => { setErr(''); setO((v) => dien({ ...v, quaNgay: co, truoc: co ? [{ d: '', a: '', b: '' }] : [] })); };
  const doiDong = (i: number, m: Partial<Dong>) => { setErr(''); setO((v) => ({ ...v, truoc: v.truoc.map((t, j) => (j === i ? { ...t, ...m } : t)) })); };
  const themNgay = () => setO((v) => { const g = goiY(v, v.truoc[0]?.d || v.ngay); return { ...v, truoc: [{ d: g.ngay, a: g.tu, b: '' }, ...v.truoc] }; });
  const boDong = (i: number) => setO((v) => { const truoc = v.truoc.filter((_, j) => j !== i); return { ...v, truoc, quaNgay: truoc.length > 0 }; });
  const truocCua = (v: O) => (v.quaNgay ? v.truoc.map((t): [string, string, string] => [t.d, t.a, t.b]) : []);
  const denTu = denMacDinh(o.ngay, !!goc && !goc.phieu, st.bayGio), denHien = o.den || denTu;      // để trống = lấy giờ lúc bấm Lưu
  // Để trống Bắt đầu = giờ hoàn thành của thùng trước trên cùng thiết bị. Thủ công nhiều người lựa song song, LOT qua ngày bắt đầu từ hôm trước → không tự lấy
  const tuDuoc = !!goc && !goc.phieu && !!o.may && !o.quaNgay && dl?.l.may.find((m) => String(m[0]) === o.may)?.[2] !== 'TAY';
  const tuCua = (v: O, den: string) => (!tuDuoc ? '' : tuMacDinh([...(dl?.phieu ?? []), ...(dl?.d.cong?.phieu ?? []).map((c) => ({ may: c[6], ngay: c[2], den: c[8] })),
    ...cho.filter((c) => c.viec === 'them' && c.id !== goc?.thay && c.id !== goc?.uid).map((c) => ({ may: c.data.machine_id, ngay: c.data.sort_date, den: c.data.end_time }))], Number(v.may), v.ngay, den));
  const tuTu = tuCua(o, denHien), tuHien = o.tu || tuTu;
  const loiGio = kiemGio(o.ngay, tuHien, denHien, o.quaNgay ? truocCua(o) : null);
  const phutLua = !loiGio && tuHien && denHien ? phutTungNgay(tuHien, denHien, truocCua(o)) : null;

  const uocTinh = (() => {
    if (!dl || !goc || !o.may || !x) return '';
    const r = dl.rpm(Number(o.may), goc.ma, goc.lan);
    if (!r) return '';
    if (goc.lai) return `RPM ${nf(r.rpm)}`;
    const n = r.nhom === 'TAY' ? Math.max(Number(o.nguoi) || 1, 1) : 1, phut = x.conEa / (r.rpm * n);
    return `RPM ${nf(r.rpm)}${n > 1 ? ` × ${n} người` : ''} · ước tính ${Math.floor(phut / 60)}h${String(Math.round(phut % 60)).padStart(2, '0')}`;
  })();

  function duLieu(g: Goc, v: O): Partial<NhapData> {
    return { input_id: g.inputId, lot_no: g.lot, entry_no: g.phieu?.so, gdcode: g.ma, pass_no: g.lan, sort_date: v.ngay, machine_id: Number(v.may), start_time: v.tu, end_time: v.den,
      operator_count: so(v.nguoi) || 1, input_kg: so(v.kg), input_ea: soEa(v.ea), ok_ea: v.ok.trim() === '' ? undefined : soEa(v.ok), ng_dau_than_ea: soEa(v.ngDau), ng_lan_ea: soEa(v.ngLan), ng_khac_ea: soEa(v.ngKhac),
      ng_khac_note: v.ngGhi, note: v.ghi, done: v.xong, fifo_override: fifo.length > 0 && v.qua, fifo_note: v.lyDo,
      chay_lai: g.lai, gio_truoc: truocCua(v), nguoi_vh: v.vh ?? toi, lot_xm: !g.lai && dl?.d.noi?.[g.lot] ? v.xm : undefined };
  }
  function luu() {
    if (!goc) return;
    if (!goc.phieu && !x) return setErr(kq && !kq.ok ? kq.loi : 'Quét lại LOT');
    const den = o.den || denMacDinh(o.ngay, !goc.phieu), v = { ...o, den, tu: o.tu || tuCua(o, den) };
    const loi = thieuGio(v.tu, v.den, goc.phieu) || kiemGio(v.ngay, v.tu, v.den, v.quaNgay ? truocCua(v) : null);
    if (loi) return setErr(loi);
    const c = kiemNhap(duLieu(goc, v));
    if (!c.data) return setErr(c.loi!);
    const d = c.data;
    if (noi && (d.lot_xm ?? '').length !== 10) return setErr('Chưa chọn LOT xi mạ ghi trên tem');
    if (noi && d.lot_xm === goc.lot) return setErr('Đây là LOT 89, hãy chọn LOT xi mạ trên tem');
    if (hetCho && !o.hetCho) return setErr('LOT này không còn trong hàng chờ: xem lại thùng, đúng thì tích xác nhận');
    if (fifo.length && !d.fifo_override) return setErr('FIFO NAMI: phải xác nhận cho qua và ghi lý do');
    if (!goc.phieu && !goc.lai && x) {
      const con = x.conKg - choCuaLot(x.lot, x.inputId).reduce((s, p) => s + p.data.input_kg, 0);
      d.con_kg = Math.round(con * 1000) / 1000;    // app chính so lại: máy khác vừa nhập LOT này thì từ chối, không cộng dư
      if (d.input_kg > con + 0.05 && !confirm(`Trọng lượng sort lớn hơn số còn chờ của LOT: ${nf(d.input_kg, 1)} > ${nf(Math.max(con, 0), 1)} Kg. Vẫn lưu?`)) return;
    }
    if (!goc.lai && !d.done && dongLot && dongLot[8] > 0) {      // bỏ tích Hoàn thành thì phải còn kg chưa lựa
      const con = goc.phieu ? dongLot[8] - dl!.phieu.filter((p) => p.inputId === goc.inputId && !p.lai && p.id !== goc.phieu!.id).reduce((s, p) => s + p.kg, 0)
        : (x?.conKg ?? 0) - choCuaLot(goc.lot, goc.inputId).reduce((s, p) => s + p.data.input_kg, 0);
      if (d.input_kg >= con - 0.0005) return setErr(`LOT còn hàng chưa lựa thì Trọng lượng sort phải nhỏ hơn số còn chờ (${nf(Math.max(con, 0), 1)} Kg)`);
    }
    const g = goc;
    setO((y) => ({ ...y, tu: v.tu, den: v.den }));             // mạng chập chờn phải bấm Lưu lại: giữ giờ của lần bấm đầu
    void lam(async () => {
      await gui({ id: g.uid, viec: g.phieu ? 'sua' : 'them', entry_id: g.phieu?.id, base_ver: g.phieu?.ver, data: d, thay: g.thay ?? undefined }, g.uid);
      lamLai();
      return `✓ Đã lưu ${lotHien(g.lot)} · ${luong(d)}. App chính nhận trong khoảng 1 phút`;
    });
  }
  const tuPhieu = (p: Phieu): O => ({ ngay: p.ngay, may: p.may ? String(p.may) : '', nguoi: String(p.nguoi), tu: p.tu, den: p.den, kg: p.kg || !p.lai ? String(p.kg) : '', ea: String(p.ea), ngDau: String(p.ngDau), ngLan: String(p.ngLan),
    ngKhac: String(p.ngKhac), ngGhi: p.ngGhi, ok: String(p.ok), ghi: p.ghi, xong: p.xong, qua: false, lyDo: '',
    quaNgay: p.truoc.length > 0, truoc: p.truoc.map(([d, a, b]) => ({ d, a, b, tayD: true, tayA: true })), vh: p.vh, xm: dl?.d.noi?.[p.lot]?.[0] ?? '', hetCho: false });
  function moForm(g: Goc, v: O) {
    setErr(''); setMsg(''); setLotText(lotHien(g.lot)); setKq(null); setGoc(g); setO(v);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function sua(p: Phieu) { moForm({ inputId: p.inputId, lot: p.lot, ma: p.ma, lan: p.lan, phieu: p, thay: null, uid: crypto.randomUUID(), lai: p.lai }, tuPhieu(p)); }
  function suaLai(c: Op) {
    const d = c.data, p = c.viec === 'sua' ? dl?.phieu.find((y) => y.id === c.entry_id) ?? null : null;
    if (c.viec === 'sua' && !p) return setErr('Phiếu này không còn ở app chính, bấm Bỏ');
    if (p && p.ver !== c.base_ver) {                // nơi khác đã sửa: mở theo số mới nhất, không đè bằng số cũ
      moForm({ inputId: p.inputId, lot: p.lot, ma: p.ma, lan: p.lan, phieu: p, thay: c.id, uid: crypto.randomUUID(), lai: p.lai }, tuPhieu(p));
      return setErr('Phiếu đã được sửa ở nơi khác. Đây là số mới nhất, sửa lại chỗ cần rồi lưu');
    }
    moForm({ inputId: d.input_id, lot: d.lot_no, ma: d.gdcode, lan: d.pass_no, phieu: p, thay: c.id, uid: crypto.randomUUID(), lai: !!d.chay_lai },
      { ngay: d.sort_date, may: String(d.machine_id), nguoi: String(d.operator_count), tu: d.start_time, den: d.end_time, kg: d.input_kg || !d.chay_lai ? String(d.input_kg) : '', ea: String(d.input_ea), ngDau: String(d.ng_dau_than_ea), ngLan: String(d.ng_lan_ea),
        ngKhac: String(d.ng_khac_ea), ngGhi: d.ng_khac_note, ok: String(d.ok_ea), ghi: d.note, xong: d.done, qua: d.fifo_override, lyDo: d.fifo_note,
        quaNgay: !!d.gio_truoc?.length, truoc: (d.gio_truoc ?? []).map(([z, a, b]) => ({ d: z, a, b, tayD: true, tayA: true })), vh: d.nguoi_vh ?? '', xm: d.lot_xm || (dl?.d.noi?.[d.lot_no]?.[0] ?? ''), hetCho: false });
    if (!p && dl) { const k = d.chay_lai ? dl.tra(d.lot_no) : tra(dl, d.lot_no); setKq(k); if (k.ok && !d.chay_lai) { const y = k.lan1?.inputId === d.input_id ? k.lan1 : k.x; setGoc((g) => g && { ...g, inputId: y.inputId, lan: y.lan }); } }
  }
  function xoa(p: Phieu) {
    if (!confirm(p.lai ? `Xoá phiếu chạy lại ${p.so}?` : `Xoá phiếu ${p.so}? LOT sẽ trở lại hàng chờ.`)) return;
    const uid = crypto.randomUUID(), g: Goc = { inputId: p.inputId, lot: p.lot, ma: p.ma, lan: p.lan, phieu: p, thay: null, uid, lai: p.lai };
    const v = tuPhieu(p);
    void lam(async () => {
      await gui({ id: uid, viec: 'xoa', entry_id: p.id, base_ver: p.ver, data: { ...duLieu(g, { ...v, may: v.may || '1', ea: p.ea > 0 ? v.ea : '1', ...(p.ea > 0 ? {} : { ok: '1', ngDau: '', ngLan: '', ngKhac: '' }) }), fifo_override: false } }, uid);
      if (goc?.phieu?.id === p.id) lamLai();
      return `Đã gửi lệnh xoá ${p.so}, app chính nhận trong khoảng 1 phút`;
    });
  }
  const inp = 'w-full min-w-0 h-12 px-2 border border-gray-300 rounded-md text-base text-brand-navy bg-white text-center focus:outline-none focus:ring-2 focus:ring-brand-teal disabled:bg-gray-100';
  const key = `${inp} border-2 border-amber-400 font-bold`;
  const the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';
  const lab = 'block min-w-0 text-xs text-brand-navy';
  const oSo = (nhan: string, k: keyof O, tinh = false, cls = inp) => (
    <label className={lab}>{nhan}<OSo value={o[k] as string} onChange={(v) => doi(k, tinh)({ target: { value: v } })} className={cls} /></label>);

  const dongCu = (p: Phieu) => (
    <div key={p.id} className="text-xs">{[ngayVn(p.ngay), p.so, p.kg ? `${nf(p.kg, 1)} Kg` : '', `${nf(p.ea)} EA`, dl?.may(p.may)?.[1], p.lai ? 'Chạy lại' : p.xong && '✓'].filter(Boolean).join(' · ')}</div>);

  if (nhip === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!dl) return <ChuaCoDanhSach err={err} load={load} />;
  const tuChoi = ops.filter((c) => c.status === 'loi');
  const dsNgay = dl.phieu.filter((p) => p.ngay === xemNgay).reverse();
  const moTa = (c: Op) => `${c.viec === 'them' ? 'Nhập' : c.viec === 'sua' ? `Sửa ${c.data.entry_no}` : `Xoá ${c.data.entry_no}`} · ${lotHien(c.data.lot_no)} · ${luong(c.data)}`;
  const choPhieu = (p: Phieu) => cho.find((c) => c.entry_id === p.id);

  return (
    <div className="space-y-3">
      <MatNhip nhip={nhip} bayGio={st.bayGio} />
      <KhungTuChoi ops={tuChoi} moTa={moTa} suaLai={suaLai} bo={bo} busy={busy} />
      {st.ops.some((c) => c.data.kieu === 'cong' && c.status === 'loi') && <div className="rounded-xl border-2 border-red-400 bg-red-50 p-3 text-sm font-bold text-red-700">Mục Hàng cong có phiếu bị app chính từ chối, mở mục đó để sửa</div>}

      <div className={`${the} p-3 space-y-3`}>
        <div className="text-sm font-bold text-brand-navy">{goc?.phieu ? `Sửa phiếu ${goc.phieu.so}` : 'Đăng ký nhập hàng đã Sorting'}</div>
        <div className="flex gap-2">
          <input value={lotText} disabled={!!goc?.phieu} onChange={(e) => quet(e.target.value)} inputMode="numeric" placeholder="Quét tem hoặc gõ 10 số LOT" className={`${inp} flex-1 text-left font-mono`} />
          {!goc?.phieu && <BarcodeScanButton label="📷 Quét" onScan={quet} />}
        </div>

        {kq && !kq.ok && (
          <div className="text-sm rounded-md border bg-red-50 border-red-300 text-red-800 px-3 py-2">
            <div className="font-bold">⚠ {kq.lot && `${lotHien(kq.lot)}: `}{kq.loi}</div>
            {kq.lichSu.map(dongCu)}
          </div>
        )}
        {lan1 && kq?.ok && !goc?.lai && (
          <div className="text-sm rounded-md border-2 border-amber-400 bg-amber-50 text-amber-950 px-3 py-2 space-y-2">
            <div className="font-bold">{lotHien(lan1.lot)}: đã Coating nhưng chưa có phiếu lựa lần 1. Đang nhập phiếu nào?</div>
            {([[lan1, 'Lựa lần 1 (trước Coating)'], [kq.x, 'Lựa lần 2 (sau Coating)']] as const).map(([y, ten]) => (
              <label key={y.inputId} className="flex items-center gap-3 rounded-lg border border-gray-300 bg-white px-3 py-2.5 font-bold">
                <input type="radio" name="lan" checked={goc?.inputId === y.inputId} onChange={() => { setErr(''); moLot(y); }} className="w-6 h-6 shrink-0" />{ten}</label>))}
          </div>
        )}
        {hienLai && (
          <label className="flex items-start gap-3 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-3 text-indigo-950">
            {!goc?.phieu && <input type="checkbox" checked={!!goc?.lai} onChange={(e) => batLai(e.target.checked)} className="w-6 h-6 shrink-0" />}
            <span><b>Chạy lại</b><span className="block text-xs">LOT đã lựa xong, nay lựa thêm (hàng cong, hàng NG…). Không trừ hàng chờ, không cộng vào sản lượng. Trọng lượng để trống được.</span></span>
          </label>
        )}
        {x && (
          <div className="text-sm rounded-md border bg-emerald-50 border-emerald-300 text-emerald-950 px-3 py-2 space-y-0.5">
            <div className="font-bold text-base">{lotHien(x.lot)}{x.vendor && ` · ${x.vendor}`}</div>
            <div className="font-bold">{x.ma} <span className="font-normal">{x.ten}{x.quyCach && ` · ${x.quyCach}`}</span></div>
            <div className="text-xs">Part No: {x.partno || '—'}{x.khach && ` · ${x.khach}`}</div>
            <div className="text-xs">{x.nhom} · lần {x.lan} ({x.nguon}) · Chỉ thị {x.saeji || '—'} · Về {ngayVn(x.ngayVe)}</div>
            <div className="text-xs">LOT {nf(x.kg, 1)} Kg · {nf(x.ea)} EA</div>
            {!goc?.lai && <div className="font-bold text-blue-700">Còn chờ {nf(x.conKg, 1)} Kg · {nf(x.conEa)} EA</div>}
          </div>
        )}
        {x && x.nPhieu > 0 && kq?.ok && (
          <div className="text-sm rounded-md border bg-amber-50 border-amber-300 text-amber-900 px-3 py-2">
            <div className="font-bold">⚠ LOT này đã sort trước đó {x.nPhieu} lần: {nf(x.daKg, 1)} Kg · {nf(x.daEa)} EA</div>
            {x.lichSu.map(dongCu)}
          </div>
        )}
        {x && choCuaLot(x.lot).length > 0 && (
          <div className="text-sm rounded-md border bg-amber-50 border-amber-300 text-amber-900 px-3 py-2 font-bold">
            ⚠ LOT này vừa lưu {choCuaLot(x.lot).map((c) => `${nf(c.data.input_kg, 1)} Kg${c.data.done ? ' (Hoàn thành)' : ''}`).join(', ')}, đang chờ app chính nhận</div>
        )}

        {goc && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <ONgayGio lab={lab} nhan="Ngày sort" noiBat kieu="date" value={o.ngay} max={homNay()} onChange={doiNen('ngay')} />
              <OSoNguoi lab={lab} value={o.nguoi} onChange={(v) => doi('nguoi')({ target: { value: v } })} />
              {dl.d.noi && <ChonNguoi className={`${lab} col-span-2`} inp={inp} toi={toi} nguoi={nguoi} value={o.vh} onChange={(vh) => setO((v) => ({ ...v, vh }))} />}
              <label className={`${lab} col-span-2`}>Thiết bị
                <select value={o.may} onChange={doiNen('may')} className={inp}>
                  <option value="">— chọn —</option>
                  {dl.l.may.filter((m) => m[3] || String(m[0]) === o.may).map((m) => <option key={m[0]} value={m[0]}>{m[1]}</option>)}
                </select></label>
              {uocTinh && <div className="col-span-2 text-xs text-brand-navy-soft">{uocTinh}</div>}
              <div className="col-span-2 rounded-lg border border-gray-300 bg-slate-50 p-2 grid grid-cols-2 gap-2">
                <label className="col-span-2 flex items-center gap-3 py-1 text-sm font-bold text-brand-navy">
                  <input type="checkbox" checked={o.quaNgay} onChange={(e) => tichQua(e.target.checked)} className="w-6 h-6 shrink-0" />Qua ngày <span className="font-normal text-xs">(LOT bắt đầu từ hôm trước)</span></label>
                {o.truoc.map((t, i) => (
                  <div key={o.truoc.length - i} className="col-span-2 grid grid-cols-2 gap-2 border-b border-gray-300 pb-2">
                    <ONgayGio lab={lab} nhan="Hôm trước" kieu="date" value={t.d} onChange={(e) => doiDong(i, { d: e.target.value, tayD: true })} />
                    <div className="flex items-end justify-end gap-2">
                      {i === 0 && <button type="button" onClick={themNgay} className="h-12 px-2 text-xs text-brand-teal font-semibold">+ Thêm ngày</button>}
                      {o.truoc.length > 1 && <button type="button" aria-label="Bỏ ngày này" onClick={() => boDong(i)} className="h-12 px-3 text-red-600 font-semibold">✕</button>}
                    </div>
                    <ONgayGio lab={lab} nhan="Hôm trước: bắt đầu" kieu="time" value={t.a} onChange={(e) => doiDong(i, { a: e.target.value, tayA: true })} />
                    <ONgayGio lab={lab} nhan="Hôm trước: kết thúc" kieu="time" value={t.b} onChange={(e) => doiDong(i, { b: e.target.value })} />
                  </div>
                ))}
                <ONgayGio lab={lab} nhan={o.quaNgay ? 'Hôm nay: bắt đầu' : 'Bắt đầu'} kieu="time" value={o.tu} macDinh={tuTu} onChange={doi('tu')} />
                <ONgayGio lab={lab} nhan={o.quaNgay ? 'Hôm nay: kết thúc' : 'Hoàn thành'} kieu="time" value={o.den} macDinh={denTu} onChange={doi('den')} />
                {tuTu && !o.tu && <div className="col-span-2 text-xs text-brand-navy-soft">Giờ bắt đầu theo thùng trước của thiết bị này: <b>{tuTu}</b>. Có nghỉ hoặc dừng máy thì gõ lại giờ.</div>}
                {tuDuoc && !tuTu && !o.tu && <div className="col-span-2 text-xs text-brand-navy-soft">Thùng đầu tiên trong ngày của thiết bị này: gõ giờ bắt đầu. Làm dở từ hôm trước thì tích Qua ngày.</div>}
                {denTu && !o.den && <div className="col-span-2 text-xs text-brand-navy-soft">Giờ hoàn thành tự lấy lúc bấm Lưu phiếu. Xong sớm hơn thì gõ lại giờ.</div>}
                {phutLua && <div className="col-span-2 text-xs text-brand-navy">Thời gian lựa: {phutLua.length > 1 && `${phutLua.map(chuPhut).join(' + ')} = `}<b>{chuPhut(phutLua.reduce((a, b) => a + b, 0))}</b></div>}
                {loiGio && (tuHien || o.den) && <div className="col-span-2 text-xs font-semibold text-red-600">{loiGio}</div>}
              </div>
              <label className={lab}>Trọng lượng sort (Kg)<OSo le value={o.kg} onChange={doiKg} className={key} /></label>
              {oSo('Số lượng (EA)', 'ea', true)}
              {oSo('NG đen đầu thân (EA)', 'ngDau', true)}
              {oSo('NG hàng lẫn (EA)', 'ngLan', true)}
              {oSo('NG khác (EA)', 'ngKhac', true)}
              <label className={lab}>Nội dung NG khác<input value={o.ngGhi} onChange={doi('ngGhi')} maxLength={255} className={inp} /></label>
              {so(o.ngKhac) > 0 && (dl.d.ng ?? []).length > 0 && (
                <div className="col-span-2 flex flex-wrap gap-2">
                  {dl.d.ng!.map((t) => {
                    const co = o.ngGhi.split(',').map((y) => y.trim()).filter(Boolean), dang = co.includes(t);
                    return <button key={t} type="button" aria-pressed={dang} onClick={() => setO({ ...o, ngGhi: (dang ? co.filter((y) => y !== t) : [...co, t]).join(', ') })}
                      className={`min-h-[40px] px-3 rounded-full border text-sm ${dang ? 'bg-brand-teal border-brand-teal text-white font-bold' : 'bg-white border-gray-300 text-brand-navy'}`}>{t}</button>;
                  })}
                </div>)}
              {oSo('Số lượng OK (EA)', 'ok', false, key)}
              <label className={lab}>Ghi chú<input value={o.ghi} onChange={doi('ghi')} maxLength={500} className={inp} /></label>
            </div>
            {noi && (
              <div className="rounded-lg border-2 border-amber-400 bg-amber-50 p-3 space-y-2">
                <div className="text-sm font-bold text-brand-navy">LOT xi mạ ghi trên tem (bắt buộc)</div>
                {noi[1].filter((u) => !u[4] || u[0] === o.xm).map(([l, ea, ngay, khop, du]) => (
                  <label key={l} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${o.xm === l ? 'border-emerald-500 bg-emerald-50' : 'border-gray-300 bg-white'}`}>
                    <input type="radio" name="xm" checked={o.xm === l} onChange={() => { setErr(''); setO({ ...o, xm: l }); }} className="w-6 h-6 shrink-0" />
                    <span className="min-w-0"><b className="text-base text-brand-navy">{lotHien(l)}</b>
                      <span className="block text-xs text-brand-navy">{nf(ea)} EA · về {ngay.slice(6)}/{ngay.slice(4, 6)}{khop ? <b className="text-emerald-700"> · khớp số lượng</b> : ''}{du ? ' · đã nối đủ' : ''}</span></span>
                  </label>))}
                <div className="flex gap-2">
                  <input value={noi[1].some((u) => u[0] === o.xm) ? '' : o.xm} onChange={(e) => { setErr(''); setO({ ...o, xm: chuanLot(e.target.value) }); }} inputMode="numeric" placeholder="LOT khác ghi trên tem" className={`${inp} flex-1 text-left`} />
                  <BarcodeScanButton label="📷 Quét" onScan={(t) => { setErr(''); setO((v) => ({ ...v, xm: chuanLot(t) })); }} />
                </div>
              </div>
            )}
            {!goc.lai && <label className="flex items-center gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-3 font-bold text-emerald-900">
              <input type="checkbox" checked={o.xong} onChange={(e) => setO({ ...o, xong: e.target.checked })} className="w-6 h-6 shrink-0" />Hoàn thành — LOT này đã sort xong</label>}
            {hetCho && (
              <div className="rounded-md border-2 border-amber-400 bg-amber-50 px-3 py-3 space-y-2 text-sm text-amber-950">
                <div><b>⚠ LOT này không còn trong hàng chờ</b>: {lyDoHet ? `${lyDoHet[1]}${lyDoHet[2] ? ` (${ngayVn(lyDoHet[2])})` : ''}` : 'đã có tem đóng gói hoặc chỉ thị đã clear trên ERP'}. Nhập nữa có thể trùng sản lượng.</div>
                <label className="flex items-center gap-3 font-semibold"><input type="checkbox" checked={o.hetCho} onChange={(e) => setO({ ...o, hetCho: e.target.checked })} className="w-6 h-6 shrink-0" />LOT này chưa nhập phiếu, vẫn lưu</label>
              </div>
            )}
            {fifo.length > 0 && (
              <div className="rounded-md border-2 border-red-400 bg-red-50 px-3 py-3 space-y-2 text-sm text-red-800">
                <div><b>⛔ FIFO NAMI</b> — còn LOT về sớm hơn chưa sort: {fifo.slice(0, 5).map((f) => `${f.lot} (${f.ngay}, ${nf(f.kg, 1)} Kg)`).join(', ')}{fifo.length > 5 && ' …'}. Hãy sort LOT cũ nhất trước.</div>
                <label className="flex items-center gap-3 font-semibold"><input type="checkbox" checked={o.qua} onChange={(e) => setO({ ...o, qua: e.target.checked })} className="w-6 h-6 shrink-0" />Đã lỡ sort LOT này — xác nhận cho qua</label>
                <input value={o.lyDo} onChange={doi('lyDo')} maxLength={255} placeholder="Lý do (bắt buộc)" className={`${inp} text-left`} />
              </div>
            )}
          </div>
        )}
        {err && <div className="text-sm font-semibold text-red-600">{err}</div>}
        {msg && <div className="text-sm font-semibold text-emerald-700">{msg}</div>}
        {goc && (
          <div className="flex gap-2">
            <button type="button" onClick={luu} disabled={busy || (fifo.length > 0 && !o.qua) || (hetCho && !o.hetCho)} className="flex-1 min-h-[48px] rounded-xl bg-brand-teal text-white font-bold disabled:opacity-50">{busy ? 'Đang lưu…' : goc.phieu ? 'Lưu sửa' : 'Lưu phiếu'}</button>
            <button type="button" onClick={() => { setErr(''); lamLai(); }} disabled={busy} className="px-4 rounded-xl border border-gray-300 text-brand-navy">Huỷ</button>
          </div>
        )}
      </div>

      <KhungCho ops={cho} moTa={moTa} bo={bo} busy={busy} />

      <div className={the}>
        <div className="flex items-center gap-2 p-2 border-b border-brand-surface-alt">
          <button type="button" aria-label="Ngày trước" onClick={() => setXemNgay(congNgay(xemNgay, -1))} disabled={xemNgay <= congNgay(homNay(), -31)} className="w-11 h-11 rounded-lg border border-brand-navy/30 font-bold text-brand-navy disabled:opacity-30">‹</button>
          <div className="flex-1 text-center text-sm font-bold text-brand-navy">{xemNgay === homNay() ? 'Phiếu hôm nay' : `Phiếu ${ngayVn(xemNgay)}`} ({dsNgay.length})</div>
          <button type="button" aria-label="Ngày sau" onClick={() => setXemNgay(congNgay(xemNgay, 1))} disabled={xemNgay >= homNay()} className="w-11 h-11 rounded-lg border border-brand-navy/30 font-bold text-brand-navy disabled:opacity-30">›</button>
        </div>
        <div className="divide-y divide-brand-surface-alt">
          {dsNgay.map((p) => (
            <div key={p.id} className="px-4 py-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-brand-navy">{lotHien(p.lot)} <span className="font-normal text-xs">lần {p.lan} · {p.so}</span></div>
                <div className="font-bold text-[#ea580c] whitespace-nowrap">{p.lai && !p.kg ? `${nf(p.ea)} EA` : `${nf(p.kg, 1)} Kg`}</div>
              </div>
              <div className="text-xs text-brand-navy-soft">{[p.ma, dl.ten(p.ma), dl.may(p.may)?.[1], (p.tu || p.den) && hienGio(p.tu, p.den, p.truoc)].filter(Boolean).join(' · ')}</div>
              <div className="text-xs text-brand-navy">{nf(p.ea)} EA · OK {nf(p.ok)} · NG {nf(p.ngDau + p.ngLan + p.ngKhac)} · {p.lai ? <b className="text-indigo-700">Chạy lại</b> : p.xong ? '✓ Hoàn thành' : 'Chưa hoàn thành'}{p.vh && ` · ${p.vh}`}</div>
              {choPhieu(p) ? <div className="text-xs font-semibold text-amber-700 mt-1">⏳ Đang chờ app chính {choPhieu(p)!.viec === 'xoa' ? 'xoá' : 'sửa'}</div> : (
                <div className="flex gap-6 mt-1">
                  <button type="button" onClick={() => sua(p)} disabled={busy} className="py-1 text-xs text-brand-teal font-semibold">Sửa</button>
                  <button type="button" onClick={() => xoa(p)} disabled={busy} className="py-1 text-xs text-red-600 font-semibold">Xoá</button>
                </div>
              )}
            </div>
          ))}
          {!dsNgay.length && <p className="p-5 text-sm text-brand-navy-soft text-center">Chưa có phiếu nào.</p>}
        </div>
      </div>
    </div>
  );
}
