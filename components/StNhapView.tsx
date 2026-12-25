'use client';

// ĐĂNG KÝ NHẬP HÀNG ĐÃ SORTING trên điện thoại (anh Hữu 25/12/2026) — cùng ô nhập, cùng cách tính, cùng cảnh báo với app chính
// (app/templates/sorting/nhap/nhap.html). Lưu → app chính lấy trong khoảng 1 phút, ghi phiếu, trả số phiếu hoặc lý do từ chối.
import { useCallback, useEffect, useRef, useState } from 'react';
import BarcodeScanButton from './BarcodeScanButton';
import { datDangNhapDo } from '@/lib/dang-nhap-do';
import { lotHien } from '@/lib/st-kk';
import { DuLieuSt, chuanLot, goiYTruoc, hienGio, kiemGio, kiemNhap, phutTungNgay, type KqTra, type LotInfo, type NhapData, type Op, type Phieu, type TepDong, type TepLot } from '@/lib/st-nhap';

type O = { ngay: string; may: string; nguoi: string; tu: string; den: string; kg: string; ea: string; ngDau: string; ngLan: string; ngKhac: string; ngGhi: string; ok: string; ghi: string;
  xong: boolean; qua: boolean; lyDo: string; quaNgay: boolean; truoc: Dong[] };
/** 1 ngày trước của LOT qua ngày. tayD / tayA = người dùng đã tự sửa → không gợi ý đè. */
type Dong = { d: string; a: string; b: string; tayD?: boolean; tayA?: boolean };
/** Đang nhập mới (sua = null), sửa phiếu đã vào app chính, hoặc sửa lại lệnh bị từ chối (thay). */
type Goc = { inputId: number; lot: string; ma: string; lan: number; phieu: Phieu | null; thay: string | null; uid: string; lai: boolean };
const nf = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const so = (s: string) => (s.trim() === '' ? 0 : Number(s.trim().replace(',', '.')));
const homNay = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const ngayVn = (s: string) => s.split('-').reverse().join('/');
const trong = (): O => ({ ngay: homNay(), may: '', nguoi: '1', tu: '', den: '', kg: '', ea: '', ngDau: '0', ngLan: '0', ngKhac: '0', ngGhi: '', ok: '', ghi: '', xong: true, qua: false, lyDo: '', quaNgay: false, truoc: [] });
const chuPhut = (p: number) => `${Math.floor(p / 60)} giờ${p % 60 ? ` ${String(p % 60).padStart(2, '0')}` : ''}`;
/** Lượng của 1 lệnh: phiếu chạy lại tính theo EA. */
const luong = (d: NhapData) => (d.chay_lai ? `Chạy lại ${nf(d.input_ea)} EA` : `${nf(d.input_kg, 1)} Kg`);
const congNgay = (s: string, n: number) => new Date(Date.parse(s) + n * 86400_000).toISOString().slice(0, 10);

export default function StNhapView() {
  const [dl, setDl] = useState<DuLieuSt | null>(null);
  const [ops, setOps] = useState<Op[]>([]);
  const [nhip, setNhip] = useState<string | null | undefined>(undefined);
  const [bayGio, setBayGio] = useState(() => Date.now());
  const [lotText, setLotText] = useState('');
  const [kqQuet, setKq] = useState<KqTra | null>(null);
  const [goc, setGoc] = useState<Goc | null>(null);
  const [o, setO] = useState<O>(trong);
  const [xemNgay, setXemNgay] = useState(homNay);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const tep = useRef<{ lot?: string; dong?: string; l?: TepLot; d?: TepDong }>({});
  const vuaGui = useRef<Set<string>>(new Set());
  const dangTai = useRef(false);

  const load = useCallback(async () => {
    if (dangTai.current) return;
    dangTai.current = true;
    try {
      const r = await fetch(`/api/st-nhap?xem=${[...vuaGui.current].join(',')}`, { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Không tải được, thử lại');
      let doi = false;
      for (const t of ['lot', 'dong'] as const) {
        if (!j.ver[t] || tep.current[t] === j.ver[t]) continue;
        const f = await fetch(`/api/st-nhap/tep?ten=${t}`, { cache: 'no-store' });
        if (!f.ok) throw new Error('Chưa tải được danh sách LOT, thử lại');
        const x = await f.json();
        if (t === 'lot') tep.current.l = x.d; else tep.current.d = x.d;
        tep.current[t] = x.ver;
        doi = true;
      }
      if (doi && tep.current.l && tep.current.d) setDl(new DuLieuSt(tep.current.l, tep.current.d));
      setOps(j.ops ?? []); setNhip(j.nhip); setBayGio(Date.now());
      const xong = (j.xong ?? []) as Op[];
      if (xong.length) {
        xong.forEach((x) => vuaGui.current.delete(x.id));
        const c = xong[xong.length - 1];
        setMsg(`✓ App chính đã ${c.viec === 'them' ? 'nhận phiếu' : c.viec === 'sua' ? 'sửa phiếu' : 'xoá phiếu'} ${xong.map((x) => x.entry_no).join(', ')}`);
      }
      const tuChoi = ((j.ops ?? []) as Op[]).filter((x) => x.status === 'loi' && vuaGui.current.has(x.id));
      if (tuChoi.length) { tuChoi.forEach((x) => vuaGui.current.delete(x.id)); setMsg(''); setErr(`App chính từ chối: ${tuChoi[0].loi}`); }
      else setErr((e) => (e.startsWith('Không tải') || e.startsWith('Chưa tải') ? '' : e));
    } catch (e) { setNhip((n) => n ?? null); setErr((e as Error).message || 'Không tải được, thử lại'); }
    finally { dangTai.current = false; }
  }, []);
  const cho = ops.filter((x) => x.status === 'cho' || x.status === 'dang');
  const coCho = cho.length > 0;
  useEffect(() => {
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, coCho ? 10_000 : 120_000);
    const f = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [load, coCho]);
  useEffect(() => { datDangNhapDo('st-nhap', !!goc); return () => datDangNhapDo('st-nhap', false); }, [goc]);

  const lamLai = () => { setGoc(null); setKq(null); setO(trong()); setLotText(''); };
  const choCuaLot = (lot: string) => cho.filter((x) => x.viec === 'them' && x.data.lot_no === lot && !x.data.chay_lai);

  function quet(text: string) {
    setLotText(text); setErr(''); setMsg('');
    if (chuanLot(text).length !== 10 || !dl) { setKq(null); setGoc(null); return; }
    let k = dl.tra(text);
    if (k.ok && choCuaLot(k.x.lot).some((c) => c.data.done)) k = { ok: false, lot: k.x.lot, loi: 'LOT đã sort xong, phiếu đang chờ app chính nhận', lichSu: [] };
    setKq(k);
    if (!k.ok) { setGoc(null); return; }
    const x = k.x, kgCho = choCuaLot(x.lot).reduce((s, p) => s + p.data.input_kg, 0);         // phiếu vừa lưu, app chính chưa ghi
    const kg = Math.max(Math.round((x.conKg - kgCho) * 1000) / 1000, 0), ea = kgCho && x.conKg ? Math.round((x.conEa * kg) / x.conKg) : x.conEa;
    setGoc({ inputId: x.inputId, lot: x.lot, ma: x.ma, lan: x.lan, phieu: null, thay: null, uid: crypto.randomUUID(), lai: false });
    setO({ ...trong(), kg: String(kg), ea: String(ea), ok: String(ea) });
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
    const k = dl.tra(kqQuet.x.lot);
    return k.ok && k.x.inputId !== kqQuet.x.inputId ? { ok: false, lot: k.x.lot, loi: 'LOT vừa đổi ở app chính, quét lại', lichSu: [] } : k;
  })();
  const x: LotInfo | null = kq?.ok ? kq.x : (goc?.lai && kq?.lai) || null;
  const hienLai = goc?.lai || (!goc?.phieu && !!kq && (kq.ok ? kq.duocLai : !!kq.lai));
  const dongLot = goc ? dl?.theoId.get(goc.inputId) : undefined;                 // kg / ea gốc của LOT để đổi kg → EA
  const tongNg = (v: O) => so(v.ngDau) + so(v.ngLan) + so(v.ngKhac);
  const tinhOk = (v: O): O => (v.ea.trim() === '' ? v : { ...v, ok: String(Math.max(so(v.ea) - tongNg(v), 0)) });
  const doiKg = (s: string) => setO((v) => { const kg = so(s); return tinhOk({ ...v, kg: s, ea: dongLot && dongLot[8] > 0 && s.trim() !== '' && Number.isFinite(kg) ? String(Math.round((dongLot[9] * kg) / dongLot[8])) : v.ea }); });
  const doi = (k: keyof O, tinh = false) => (e: { target: { value: string } }) => { setErr(''); setO((v) => (tinh ? tinhOk({ ...v, [k]: e.target.value }) : { ...v, [k]: e.target.value })); };
  const fifo = goc && !goc.phieu && !goc.lai && x ? x.fifo.filter((f) => !choCuaLot(chuanLot(f.lot)).some((c) => c.data.done)) : [];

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
  const loiGio = kiemGio(o.ngay, o.tu, o.den, o.quaNgay ? truocCua(o) : null);
  const phutLua = !loiGio && o.tu && o.den ? phutTungNgay(o.tu, o.den, truocCua(o)) : null;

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
      operator_count: so(v.nguoi) || 1, input_kg: so(v.kg), input_ea: so(v.ea), ok_ea: v.ok.trim() === '' ? undefined : so(v.ok), ng_dau_than_ea: so(v.ngDau), ng_lan_ea: so(v.ngLan), ng_khac_ea: so(v.ngKhac),
      ng_khac_note: v.ngGhi, note: v.ghi, done: v.xong, fifo_override: fifo.length > 0 && v.qua, fifo_note: v.lyDo,
      chay_lai: g.lai, gio_truoc: truocCua(v) };
  }
  async function gui(body: Record<string, unknown>, uid: string) {
    const r = await fetch('/api/st-nhap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Chưa lưu được, thử lại');
    vuaGui.current.add(uid);
  }
  async function lam(viec: () => Promise<string>) {
    setBusy(true); setErr(''); setMsg('');
    try { const m = await viec(); await load(); setMsg((c) => c || m); } catch (e) { setErr((e as Error).message || 'Chưa lưu được, thử lại'); }
    setBusy(false);
  }
  function luu() {
    if (!goc) return;
    if (!goc.phieu && !x) return setErr(kq && !kq.ok ? kq.loi : 'Quét lại LOT');
    if (loiGio) return setErr(loiGio);
    const c = kiemNhap(duLieu(goc, o));
    if (!c.data) return setErr(c.loi!);
    const d = c.data;
    if (fifo.length && !d.fifo_override) return setErr('FIFO NAMI: phải xác nhận cho qua và ghi lý do');
    if (!goc.phieu && !goc.lai && x) {
      const con = x.conKg - choCuaLot(x.lot).reduce((s, p) => s + p.data.input_kg, 0);
      if (d.input_kg > con + 0.05 && !confirm(`Trọng lượng sort lớn hơn số còn chờ của LOT: ${nf(d.input_kg, 1)} > ${nf(Math.max(con, 0), 1)} Kg. Vẫn lưu?`)) return;
    }
    const g = goc;
    void lam(async () => {
      await gui({ id: g.uid, viec: g.phieu ? 'sua' : 'them', entry_id: g.phieu?.id, base_ver: g.phieu?.ver, data: d, thay: g.thay ?? undefined }, g.uid);
      lamLai();
      return `✓ Đã lưu ${lotHien(g.lot)} · ${luong(d)}. App chính nhận trong khoảng 1 phút`;
    });
  }
  const tuPhieu = (p: Phieu): O => ({ ngay: p.ngay, may: p.may ? String(p.may) : '', nguoi: String(p.nguoi), tu: p.tu, den: p.den, kg: p.kg || !p.lai ? String(p.kg) : '', ea: String(p.ea), ngDau: String(p.ngDau), ngLan: String(p.ngLan),
    ngKhac: String(p.ngKhac), ngGhi: p.ngGhi, ok: String(p.ok), ghi: p.ghi, xong: p.xong, qua: false, lyDo: '',
    quaNgay: p.truoc.length > 0, truoc: p.truoc.map(([d, a, b]) => ({ d, a, b, tayD: true, tayA: true })) });
  function moForm(g: Goc, v: O) {
    setErr(''); setMsg(''); setLotText(lotHien(g.lot)); setKq(null); setGoc(g); setO(v);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function sua(p: Phieu) { moForm({ inputId: p.inputId, lot: p.lot, ma: p.ma, lan: p.lan, phieu: p, thay: null, uid: crypto.randomUUID(), lai: p.lai }, tuPhieu(p)); }
  function suaLai(c: Op) {
    const d = c.data, p = c.viec === 'sua' ? dl?.phieu.find((y) => y.id === c.entry_id) ?? null : null;
    if (c.viec === 'sua' && !p) return setErr('Phiếu này không còn ở app chính, bấm Bỏ');
    moForm({ inputId: d.input_id, lot: d.lot_no, ma: d.gdcode, lan: d.pass_no, phieu: p, thay: c.id, uid: crypto.randomUUID(), lai: !!d.chay_lai },
      { ngay: d.sort_date, may: String(d.machine_id), nguoi: String(d.operator_count), tu: d.start_time, den: d.end_time, kg: d.input_kg || !d.chay_lai ? String(d.input_kg) : '', ea: String(d.input_ea), ngDau: String(d.ng_dau_than_ea), ngLan: String(d.ng_lan_ea),
        ngKhac: String(d.ng_khac_ea), ngGhi: d.ng_khac_note, ok: String(d.ok_ea), ghi: d.note, xong: d.done, qua: d.fifo_override, lyDo: d.fifo_note,
        quaNgay: !!d.gio_truoc?.length, truoc: (d.gio_truoc ?? []).map(([z, a, b]) => ({ d: z, a, b, tayD: true, tayA: true })) });
    if (!p && dl) { const k = dl.tra(d.lot_no); setKq(k); if (k.ok && !d.chay_lai) setGoc((g) => g && { ...g, inputId: k.x.inputId, lan: k.x.lan }); }
  }
  function xoa(p: Phieu) {
    if (!confirm(p.lai ? `Xoá phiếu chạy lại ${p.so}?` : `Xoá phiếu ${p.so}? LOT sẽ trở lại hàng chờ.`)) return;
    const uid = crypto.randomUUID(), g: Goc = { inputId: p.inputId, lot: p.lot, ma: p.ma, lan: p.lan, phieu: p, thay: null, uid, lai: p.lai };
    const v = tuPhieu(p);
    void lam(async () => {
      await gui({ id: uid, viec: 'xoa', entry_id: p.id, base_ver: p.ver, data: { ...duLieu(g, { ...v, may: v.may || '1' }), fifo_override: false } }, uid);
      if (goc?.phieu?.id === p.id) lamLai();
      return `Đã gửi lệnh xoá ${p.so}, app chính nhận trong khoảng 1 phút`;
    });
  }
  function bo(c: Op) {
    if (!confirm(c.status === 'loi' ? 'Bỏ phiếu bị từ chối này?' : 'Huỷ lệnh này? App chính chưa nhận.')) return;
    void lam(async () => {
      const r = await fetch(`/api/st-nhap?id=${c.id}`, { method: 'DELETE' });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Chưa huỷ được, thử lại');
      return 'Đã bỏ';
    });
  }

  const inp = 'w-full min-w-0 h-12 px-2 border border-gray-300 rounded-md text-base text-brand-navy bg-white text-center focus:outline-none focus:ring-2 focus:ring-brand-teal disabled:bg-gray-100';
  const key = `${inp} border-2 border-amber-400 font-bold`;
  const the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';
  const lab = 'block min-w-0 text-xs text-brand-navy';
  const oSo = (nhan: string, k: keyof O, tinh = false, cls = inp) => (
    <label className={lab}>{nhan}<input inputMode="numeric" value={o[k] as string} onChange={doi(k, tinh)} onFocus={(e) => e.target.select()} className={cls} /></label>);

  const dongCu = (p: Phieu) => (
    <div key={p.id} className="text-xs">{[ngayVn(p.ngay), p.so, p.kg ? `${nf(p.kg, 1)} Kg` : '', `${nf(p.ea)} EA`, dl?.may(p.may)?.[1], p.lai ? 'Chạy lại' : p.xong && '✓'].filter(Boolean).join(' · ')}</div>);

  if (nhip === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!dl) {
    return (
      <div className={`${the} p-5 text-center space-y-3`}>
        <div className="text-base font-bold text-brand-navy">Chưa có danh sách LOT</div>
        <p className="text-sm text-brand-navy-soft">App chính gửi danh sách LOT sang thì ở đây mới nhập được.</p>
        {err && <div className="text-sm text-red-600">{err}</div>}
        <button type="button" onClick={() => void load()} className="px-5 py-2.5 rounded-xl border border-brand-teal text-brand-teal font-semibold">Tải lại</button>
      </div>
    );
  }
  const matNhip = !nhip || bayGio - Date.parse(nhip) > 15 * 60_000;
  const tuChoi = ops.filter((c) => c.status === 'loi');
  const dsNgay = dl.phieu.filter((p) => p.ngay === xemNgay).reverse();
  const choPhieu = (p: Phieu) => cho.find((c) => c.entry_id === p.id);

  return (
    <div className="space-y-3">
      {matNhip && <div className="text-xs border rounded-md px-3 py-2 bg-amber-50 border-amber-300 text-amber-800">App chính đang tắt hoặc mất mạng{nhip ? ` từ ${new Date(nhip).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : ''}. Vẫn nhập và lưu được, app chính chạy lại sẽ tự nhận.</div>}

      {tuChoi.length > 0 && (
        <div className="rounded-xl border-2 border-red-400 bg-red-50 p-3 space-y-2">
          <div className="text-sm font-bold text-red-700">App chính từ chối {tuChoi.length} phiếu, cần sửa lại</div>
          {tuChoi.map((c) => (
            <div key={c.id} className="bg-white rounded-lg border border-red-200 px-3 py-2 text-sm">
              <div className="font-bold text-brand-navy">{c.viec === 'them' ? 'Nhập' : c.viec === 'sua' ? `Sửa ${c.data.entry_no}` : `Xoá ${c.data.entry_no}`} · {lotHien(c.data.lot_no)} · {luong(c.data)}</div>
              <div className="text-red-700">{c.loi}</div>
              <div className="flex gap-6 mt-1">
                {c.viec !== 'xoa' && <button type="button" onClick={() => suaLai(c)} disabled={busy} className="py-1 text-sm text-brand-teal font-semibold">Sửa lại</button>}
                <button type="button" onClick={() => bo(c)} disabled={busy} className="py-1 text-sm text-red-600 font-semibold">Bỏ</button>
              </div>
            </div>
          ))}
        </div>
      )}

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
              <label className={lab}>Ngày sort<input type="date" value={o.ngay} onChange={doiNen('ngay')} className={inp} /></label>
              <label className={lab}>Số người<input inputMode="numeric" value={o.nguoi} onChange={doi('nguoi')} onFocus={(e) => e.target.select()} className={inp} /></label>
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
                    <label className={lab}>Hôm trước<input type="date" value={t.d} onChange={(e) => doiDong(i, { d: e.target.value, tayD: true })} className={inp} /></label>
                    <div className="flex items-end justify-end gap-2">
                      {i === 0 && <button type="button" onClick={themNgay} className="h-12 px-2 text-xs text-brand-teal font-semibold">+ Thêm ngày</button>}
                      {o.truoc.length > 1 && <button type="button" aria-label="Bỏ ngày này" onClick={() => boDong(i)} className="h-12 px-3 text-red-600 font-semibold">✕</button>}
                    </div>
                    <label className={lab}>Hôm trước: bắt đầu<input type="time" value={t.a} onChange={(e) => doiDong(i, { a: e.target.value, tayA: true })} className={inp} /></label>
                    <label className={lab}>Hôm trước: kết thúc<input type="time" value={t.b} onChange={(e) => doiDong(i, { b: e.target.value })} className={inp} /></label>
                  </div>
                ))}
                <label className={lab}>{o.quaNgay ? 'Hôm nay: bắt đầu' : 'Bắt đầu'}<input type="time" value={o.tu} onChange={doi('tu')} className={inp} /></label>
                <label className={lab}>{o.quaNgay ? 'Hôm nay: kết thúc' : 'Hoàn thành'}<input type="time" value={o.den} onChange={doi('den')} className={inp} /></label>
                {phutLua && <div className="col-span-2 text-xs text-brand-navy">Thời gian lựa: {phutLua.length > 1 && `${phutLua.map(chuPhut).join(' + ')} = `}<b>{chuPhut(phutLua.reduce((a, b) => a + b, 0))}</b></div>}
                {loiGio && (o.tu || o.den) && <div className="col-span-2 text-xs font-semibold text-red-600">{loiGio}</div>}
              </div>
              <label className={lab}>Trọng lượng sort (Kg)<input inputMode="decimal" value={o.kg} onChange={(e) => doiKg(e.target.value)} onFocus={(e) => e.target.select()} className={key} /></label>
              {oSo('Số lượng (EA)', 'ea', true)}
              {oSo('NG đen đầu thân (EA)', 'ngDau', true)}
              {oSo('NG hàng lẫn (EA)', 'ngLan', true)}
              {oSo('NG khác (EA)', 'ngKhac', true)}
              <label className={lab}>Nội dung NG khác<input value={o.ngGhi} onChange={doi('ngGhi')} maxLength={255} className={inp} /></label>
              {oSo('Số lượng OK (EA)', 'ok', false, key)}
              <label className={lab}>Ghi chú<input value={o.ghi} onChange={doi('ghi')} maxLength={500} className={inp} /></label>
            </div>
            {!goc.lai && <label className="flex items-center gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-3 font-bold text-emerald-900">
              <input type="checkbox" checked={o.xong} onChange={(e) => setO({ ...o, xong: e.target.checked })} className="w-6 h-6 shrink-0" />Hoàn thành — LOT này đã sort xong</label>}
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
            <button type="button" onClick={luu} disabled={busy || (fifo.length > 0 && !o.qua)} className="flex-1 min-h-[48px] rounded-xl bg-brand-teal text-white font-bold disabled:opacity-50">{busy ? 'Đang lưu…' : goc.phieu ? 'Lưu sửa' : 'Lưu phiếu'}</button>
            <button type="button" onClick={() => { setErr(''); lamLai(); }} disabled={busy} className="px-4 rounded-xl border border-gray-300 text-brand-navy">Huỷ</button>
          </div>
        )}
      </div>

      {cho.length > 0 && (
        <div className={`${the} p-3 space-y-1.5`}>
          <div className="text-sm font-bold text-amber-800">⏳ Đang chờ app chính nhận ({cho.length})</div>
          {cho.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 text-sm border-t border-brand-surface-alt pt-1.5">
              <div className="min-w-0 text-brand-navy">{c.viec === 'them' ? 'Nhập' : c.viec === 'sua' ? `Sửa ${c.data.entry_no}` : `Xoá ${c.data.entry_no}`} · <b>{lotHien(c.data.lot_no)}</b> · {luong(c.data)}</div>
              {c.status === 'cho' && <button type="button" onClick={() => bo(c)} disabled={busy} className="py-1 px-2 text-xs text-red-600 font-semibold">Huỷ</button>}
            </div>
          ))}
        </div>
      )}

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
              <div className="text-xs text-brand-navy">{nf(p.ea)} EA · OK {nf(p.ok)} · NG {nf(p.ngDau + p.ngLan + p.ngKhac)} · {p.lai ? <b className="text-indigo-700">Chạy lại</b> : p.xong ? '✓ Hoàn thành' : 'Chưa hoàn thành'}</div>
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
