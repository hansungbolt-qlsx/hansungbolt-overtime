'use client';

// KIỂM KÊ LINE (anh Hữu chốt 30/12/2026) — nguyên liệu và phụ liệu washer là 2 ver riêng. Chọn khu → máy → quét tem hoặc gõ size, mã → chọn mã → nhập số → lưu từng cuộn / thùng.
// Theo đúng nếp màn Kiểm kê HD, RL: mỗi bước 1 lớp phủ kín, lưu xong tự về danh sách, màn không nhảy; máy xanh = có, đỏ = không có, trắng = chưa kiểm.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import BarcodeScanButton from './BarcodeScanButton';
import KkLichSu from './KkLichSu';
import { OSo } from './StChung';
import { choRoiSorting, datDangNhapDo, kiemPhien } from '@/lib/dang-nhap-do';
import { KHO, KHU, decodeLineDs, doiEa, khuCua, lechTl, timMa, type Khu, type Kho, type LineDs, type LineKk, type LineMa, type LineRow } from '@/lib/line-kk';
import { quetCuon, quetLot, type KqQuet } from '@/lib/line-quet';

const API = '/api/line-kk';
const NGOAI = '';                                    // chỗ không theo máy
const CO = 'cd-line-kk';                             // tên cờ bắt đầu bằng cd- thì choRoiSorting mới hỏi khi chuyển tab
const SO_GOI_Y = 40;
/** Trên mức này cho 1 lần nhập thì hỏi lại: thường là gõ dư số (cuộn nặng nhất từng nhập 1.147 Kg). */
const HOI_LAI: Record<Kho, number> = { nvl: 1500, aux: 500000 };
/** tuKg: washer nhập Kg rồi đổi ra EA; false = đếm thẳng EA. maQuet = số cuộn / LOT lưu kèm dòng, tem = kết quả lần quét vừa rồi. uid = khoá của dòng đang nhập: mạng yếu bấm Lưu lại vẫn chỉ 1 dòng. */
type Nhap = { editId: string | null; tim: string; ma: LineMa | null; kg: string; ea: string; tuKg: boolean; viTri: string; note: string; maQuet: string; tem: KqQuet | null; uid: string };
const trong = (): Nhap => ({ editId: null, tim: '', ma: null, kg: '', ea: '', tuKg: false, viTri: '', note: '', maQuet: '', tem: null, uid: crypto.randomUUID() });
const so = (v: number, le = 0) => v.toLocaleString('en-US', { maximumFractionDigits: le });
const doc = (s: string) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));
const gio = (s: string) => new Date(s).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });

const inp = 'w-full h-12 px-3 border border-gray-300 rounded-md text-base text-brand-navy bg-white focus:outline-none focus:ring-2 focus:ring-brand-teal';
const oTo = 'block w-full h-14 px-3 border-2 rounded-md text-brand-navy font-bold text-xl focus:outline-none focus:ring-2 focus:ring-amber-300 disabled:bg-slate-100';
const nutLui = 'min-h-[44px] px-3 shrink-0 rounded-lg border border-brand-navy/30 bg-white text-sm font-bold text-brand-navy whitespace-nowrap';
const the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';
const mau = (co: number, khong: boolean) => (co ? 'bg-emerald-600 text-white border-emerald-600' : khong ? 'bg-red-600 text-white border-red-600' : 'bg-white text-brand-navy border-brand-navy/30');

function Man({ dau, children, ten }: { dau: ReactNode; children: ReactNode; ten: string }) {
  return createPortal(
    <div role="dialog" aria-label={ten} className="fixed inset-0 z-40 bg-slate-100 flex flex-col">
      <div className="shrink-0 bg-white border-b border-gray-300"><div className="max-w-md mx-auto px-3 py-2 space-y-2">{dau}</div></div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain"><div className="max-w-md mx-auto p-3 pb-10 space-y-2">{children}</div></div>
    </div>, document.body);
}

export default function LineKiemKeView() {
  const [kho, setKho] = useState<Kho>('nvl');
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="Kho kiểm kê">
        {(Object.keys(KHO) as Kho[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={k === kho} onClick={() => { if (k !== kho && choRoiSorting()) setKho(k); }}
            className={`min-h-[48px] rounded-xl border text-[15px] font-bold ${k === kho ? 'bg-brand-navy text-white border-brand-navy' : 'bg-white text-brand-navy border-brand-navy/30'}`}>{KHO[k].ten}</button>
        ))}
      </div>
      <MotKho key={kho} kho={kho} />
    </div>
  );
}

function MotKho({ kho }: { kho: Kho }) {
  const { dvt, vat } = KHO[kho], nvl = kho === 'nvl';
  const [kk, setKk] = useState<LineKk | null | undefined>(undefined);     // undefined = đang tải
  const [lines, setLines] = useState<LineRow[]>([]);
  const [ds, setDs] = useState<LineDs | null>(null);
  const [dsCu, setDsCu] = useState<LineDs | null>(null);                  // tên mã để xem ver cũ khi không có ver nào mở
  const [lanDs, setLanDs] = useState(0);                                 // bấm Tải lại: lấy lại cả danh mục, app chính có thể vừa cập nhật tồn ERP
  const [khu, setKhu] = useState<Khu | null>(null);                     // null = màn chọn khu
  const [cho, setCho] = useState<string | null>(null);                    // null = đang ở danh sách; '' = khu không theo máy
  const [khong, setKhong] = useState<string[]>([]);                       // máy đã đánh dấu không có gì, nhớ trên điện thoại này
  const [n, setN] = useState<Nhap>(trong);
  const [viTriCu, setViTriCu] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const oSo = useRef<HTMLDivElement>(null);
  const K = khu ? KHU[khu] : null;

  const luong = (l: LineRow) => (nvl ? l.kg : l.ea) ?? 0;
  const hien = (v: number) => `${so(v, nvl ? 1 : 0)} ${dvt}`;
  const tong = (d: LineRow[]) => hien(d.reduce((s, l) => s + luong(l), 0));

  const load = useCallback(async (): Promise<LineRow[] | null> => {
    try {
      const r = kiemPhien(await fetch(`${API}?kho=${kho}`, { cache: 'no-store' }));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const s = (v: unknown) => (v === null || v === undefined ? null : Number(v));
      const moi = (j.lines ?? []).map((l: LineRow) => ({ ...l, kg: s(l.kg), ea: s(l.ea), tl_1ea: s(l.tl_1ea) }));
      setKk(j.kk); setLines(moi);
      return moi;
    } catch (e) { setKk((k) => k ?? null); setErr((e as Error).message || 'Không tải được, thử lại'); return null; }
  }, [kho]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const kkId = kk?.id;
  const taiDs = useCallback(async () => {
    try {
      const r = await fetch(`${API}/catalog?kho=${kho}`, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const d = decodeLineDs(await r.json());
      if (d.kkId !== kkId) throw new Error();
      setDs(d); setErr('');
    } catch { setErr('Chưa tải được danh mục mã'); }
  }, [kho, kkId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (kkId) void taiDs(); }, [kkId, taiDs, lanDs]);
  const taiLai = async () => { setErr(''); if (await load()) setLanDs((x) => x + 1); };

  const khoaKhong = `line-kk-khong-${kkId}`;
  useEffect(() => {
    if (!kkId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setKhong(JSON.parse(localStorage.getItem(khoaKhong) ?? '[]')); } catch { setKhong([]); }
  }, [kkId, khoaKhong]);
  function danhDau(m: string, bat: boolean) {
    const moi = khong.filter((x) => x !== m).concat(bat ? [m] : []);
    setKhong(moi);
    try { localStorage.setItem(khoaKhong, JSON.stringify(moi)); } catch { /* không nhớ được thì lúc Gửi hỏi lại */ }
  }

  const dangDo = !!n.editId || !!n.ma || n.kg !== '' || n.ea !== '' || n.note !== '' || n.maQuet !== '';
  const dangMo = !!kk && khu !== null;               // đang ở trong 1 khu: không tự tải lại trang, khoá trang nền
  useEffect(() => { datDangNhapDo(CO, dangDo || dangMo); return () => datDangNhapDo(CO, false); }, [dangDo, dangMo]);
  useEffect(() => {
    if (!dangMo) return;
    const cu = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = cu; };
  }, [dangMo]);

  const goiY = useMemo(() => {
    if (!ds) return [];
    return n.tim.trim() ? timMa(ds.ma, n.tim) : ds.ma.filter((m) => m.ton > 0);
  }, [ds, n.tim]);
  const cungCho = lines.filter((l) => l.khu === khu && (l.may ?? NGOAI) === cho);
  const dem = (k: Khu, m?: string) => lines.filter((l) => l.khu === k && (m === undefined || l.may === m)).length;

  const roi = () => !dangDo || confirm(`Số đang nhập CHƯA LƯU. Bỏ ${vat} này?`);
  const xoaNhap = () => { setN(trong()); setErr(''); setMsg(''); };
  function doiKhu(k: Khu | null) { if (!roi()) return; setKhu(k); setCho(null); setViTriCu(''); xoaNhap(); }
  function doiMay(m: string | null) { if (!roi()) return; setCho(m); xoaNhap(); if (m === NGOAI) setN({ ...trong(), viTri: viTriCu }); }
  const vaoO = () => setTimeout(() => oSo.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({ preventScroll: true }), 80);
  function chon(m: LineMa) { setErr(''); setMsg(''); setN((c) => ({ ...c, ma: m, tim: '', kg: '', ea: '', tuKg: false })); vaoO(); }
  /** Quét tem: ra đúng 1 mã thì vào thẳng ô nhập số; không thì giữ số đã quét, chọn mã bằng tay. */
  function quet(text: string) {
    if (!ds) return;
    const t = nvl ? quetCuon(text, ds) : quetLot(text, ds);
    setErr(''); setMsg('');
    setN((c) => ({ ...c, tem: t, maQuet: t.so, tim: '', ma: t.ma, kg: '', ea: '', tuKg: false }));
    if (t.ma) vaoO();
  }
  /** Mã của 1 dòng đã lưu; danh mục lạ thì vẫn sửa được bằng chính số đã lưu. */
  const maCua = (l: LineRow): LineMa => ds?.tra.get(l.item_code) ?? { ma: l.item_code, ten: '', size: '', ton: 0, tl: l.tl_1ea };

  async function goi(url: string, method: string, body?: unknown) {
    const r = kiemPhien(await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Chưa lưu được, thử lại'), { trung: !!j.trung });
    return j;
  }
  async function lam(viec: () => Promise<string>) {
    setBusy(true); setErr(''); setMsg('');
    let loi = '';
    try { setMsg(await viec()); } catch (e) { loi = (e as Error).message === 'Failed to fetch' ? 'Mất mạng, chưa lưu. Bấm Lưu lại' : (e as Error).message; }
    await load();
    if (loi) setErr(loi);
    setBusy(false);
  }

  const kgSo = doc(n.kg), tl = n.ma?.tl ?? null;
  const eaDoi = n.tuKg && tl && kgSo > 0 ? doiEa(Math.round(kgSo * 1000) / 1000, tl) : null;

  function luu() {
    if (!kk || !khu || cho === null) return;
    if (!n.ma) return setErr('Gõ size hoặc mã rồi chọn mã trong danh sách');
    const theoKg = nvl || n.tuKg;
    if (theoKg && !(kgSo > 0)) return setErr('Nhập trọng lượng lớn hơn 0');
    const kg = theoKg ? Math.round(kgSo * 1000) / 1000 : null;
    const ea = nvl ? null : theoKg ? eaDoi : Number(n.ea);
    if (!nvl && !(Number.isInteger(ea) && ea! > 0)) return setErr('Nhập số EA hoặc Kg lớn hơn 0');
    const v = (nvl ? kg : ea)!, noi = cho || KHU[khu].ten;
    if (v > HOI_LAI[kho] && !confirm(`${hien(v)} cho 1 ${vat}, trên ${hien(HOI_LAI[kho])}. Đúng số này?`)) return;
    // nghi nhập trùng = cùng chỗ + cùng mã + cùng số: hỏi, không chặn. Bấm Lưu lại do mạng yếu (cùng uid) và sửa mà không đổi mã, số thì không hỏi
    const cu = n.editId ? lines.find((l) => l.id === n.editId) : undefined;
    const trung = cu && luong(cu) === v && cu.item_code === n.ma.ma ? undefined : cungCho.find((l) => l.id !== n.editId && l.id !== n.uid && !(nvl && n.maQuet && l.ma_quet) && l.item_code === n.ma!.ma && luong(l) === v);
    if (trung && !confirm(`⚠ CÓ THỂ NHẬP TRÙNG\n\n${noi} đã có 1 ${vat} ${hien(v)} của mã ${n.ma.ma}, nhập lúc ${gio(trung.created_at)}.\n\nOK = đây là ${vat} khác, lưu thêm.\nHuỷ = nhập trùng, không lưu.`)) {
      setMsg(''); return setErr('Chưa lưu. Nhập trùng thì quay lại danh sách; gõ nhầm số thì sửa rồi Lưu');
    }
    const line = { khu, may: cho || null, item_code: n.ma.ma, kg, ea, tl_1ea: !nvl && theoKg ? tl : null, vi_tri: n.viTri, note: n.note, ma_quet: n.maQuet };
    const ma = n.ma.ma;
    void lam(async () => {
      const ghi = (trung_ok: boolean) => (n.editId ? goi(`${API}/lines/${n.editId}`, 'PATCH', { line, trung_ok }) : goi(`${API}/lines`, 'POST', { id: n.uid, kk_id: kk.id, line, trung_ok }));
      try { await ghi(false); } catch (e) {
        if (!(e as { trung?: boolean }).trung) throw e;
        if (!confirm(`⚠ CUỘN NÀY ĐÃ NHẬP\n\n${(e as Error).message}.\n\nOK = cuộn khác có cùng số, lưu thêm.\nHuỷ = nhập trùng, không lưu.`)) throw new Error('Chưa lưu. Cuộn này đã nhập rồi');
        await ghi(true);
      }
      if (cho) danhDau(cho, false); else if (!n.editId) setViTriCu(n.viTri);
      setCho(null); setN(trong());
      return `✓ ${noi}: ${n.editId ? 'đã sửa' : 'đã lưu'} ${ma} · ${hien(v)}`;
    });
  }
  function sua(l: LineRow) {
    if (!roi()) return;
    setErr(''); setMsg(''); setKhu(l.khu); setCho(l.may ?? NGOAI);
    // dòng nhập bằng Kg giữ đúng trọng lượng 1 EA đã dùng lúc lưu
    setN({ editId: l.id, tim: '', ma: l.tl_1ea ? { ...maCua(l), tl: l.tl_1ea } : maCua(l), kg: l.kg === null ? '' : String(l.kg), ea: l.kg === null ? String(l.ea ?? '') : '', tuKg: !nvl && l.kg !== null, viTri: l.vi_tri ?? '', note: l.note ?? '', maQuet: l.ma_quet ?? '', tem: null, uid: '' });
  }
  /** Nhiều cuộn / thùng cùng mã ở 1 chỗ: khỏi tìm lại mã, chỉ gõ số. */
  function themCungMa(l: LineRow) {
    if (!roi()) return;
    setErr(''); setMsg(''); setKhu(l.khu); setCho(l.may ?? NGOAI);
    setN({ ...trong(), ma: maCua(l), viTri: l.vi_tri ?? '' });
    vaoO();
  }
  function xoa(l: LineRow) {
    if (!confirm(`Xoá ${vat} ${l.item_code} · ${hien(luong(l))}?`)) return;
    void lam(async () => { await goi(`${API}/lines/${l.id}`, 'DELETE'); if (n.editId === l.id) setN(trong()); return `Đã xoá ${vat} ${l.item_code}`; });
  }
  async function gui() {
    if (!kk || !ds) return;
    setBusy(true); setErr(''); setMsg('');
    const moi = await load();                        // tài khoản kia có thể vừa nhập thêm
    setBusy(false);
    if (!moi) return;
    const k = khuCua(kho).find((x) => KHU[x].may)!;
    const trongMay = ds.may.filter((m) => !moi.some((l) => l.khu === k && l.may === m));
    const chua = trongMay.filter((m) => !khong.includes(m)), da = trongMay.length - chua.length;
    const khuTrong = khuCua(kho).filter((x) => !KHU[x].may && !moi.some((l) => l.khu === x)).map((x) => KHU[x].ten);
    const cau = `Gửi kiểm kê Line ${KHO[kho].ten}: ${moi.length} ${vat}, ${tong(moi)}?`
      + (da ? `\n\n${da} máy màu đỏ: không có ${vat} nào.` : '')
      + (chua.length ? `\n\n⚠ ${chua.length} máy CHƯA KIỂM (còn màu trắng):\n${chua.join(', ')}` : '')
      + (khuTrong.length ? `\n\n⚠ Khu chưa nhập gì: ${khuTrong.join(', ')}` : '')
      + (chua.length || khuTrong.length ? `\n\nBấm OK = các chỗ này đều không có ${vat} nào.` : '');
    if (!confirm(cau)) return;
    void lam(async () => { const j = await goi(API, 'POST', { kk_id: kk.id, n: moi.length }); return `✓ Đã gửi ${j.n} ${vat} sang app chính`; });
  }

  const moTa = (l: LineRow) => {
    const m = (ds ?? dsCu)?.tra.get(l.item_code);
    return [m && [m.ten, m.size].filter(Boolean).join(' '), !nvl && l.kg !== null && `${so(l.kg, 3)} Kg ÷ ${l.tl_1ea} g`, l.ma_quet && `${nvl ? 'Cuộn' : 'LOT'} ${l.ma_quet}`, gio(l.created_at), l.vi_tri, l.note].filter(Boolean).join(' · ');
  };
  const het = (ma: string) => !((ds?.tra.get(ma)?.ton ?? 0) > 0);
  const theHet = <span className="inline-block rounded bg-amber-100 text-amber-900 text-[11px] font-bold px-1.5 py-0.5">Hết tồn Line ERP</span>;

  function dong(l: LineRow, i: number) {
    return (
      <div key={l.id} className="px-3 py-2">
        <div className="flex justify-between gap-2 text-sm font-bold text-brand-navy"><span className="min-w-0 break-all">{i + 1}. {l.may ? `${l.may} · ` : ''}{l.item_code}</span><span className="text-[#ea580c] whitespace-nowrap">{hien(luong(l))}</span></div>
        <div className="text-xs text-brand-navy-soft break-words">{moTa(l)} {het(l.item_code) && theHet}</div>
        <div className="flex justify-end -mb-1">
          <button type="button" onClick={() => themCungMa(l)} disabled={busy} className="min-h-[40px] px-2.5 text-sm text-brand-navy font-semibold">＋ Cùng mã</button>
          <button type="button" onClick={() => sua(l)} disabled={busy} aria-label={`Sửa ${l.item_code} ${hien(luong(l))}`} className="min-h-[40px] px-2.5 text-sm text-brand-teal font-semibold">Sửa</button>
          <button type="button" onClick={() => xoa(l)} disabled={busy} aria-label={`Xoá ${l.item_code} ${hien(luong(l))}`} className="min-h-[40px] px-2.5 text-sm text-red-600 font-semibold">Xoá</button>
        </div>
      </div>
    );
  }
  function bang(k: Khu) {
    const tt = (m: string | null) => { const i = m ? ds!.may.indexOf(m) : -1; return i < 0 ? 999 : i; };
    const co = lines.filter((l) => l.khu === k).sort((a, b) => tt(a.may) - tt(b.may) || a.created_at.localeCompare(b.created_at));
    return (
      <section key={k} aria-label={`Đã nhập: ${KHU[k].ten}`} className={`${the} overflow-hidden`}>
        <div className="px-3 py-2 bg-slate-200 flex justify-between gap-2 text-sm font-bold text-brand-navy"><span>{KHU[k].ten}</span><span className="whitespace-nowrap">{co.length} {vat} · {tong(co)}</span></div>
        {co.length ? <div className="divide-y divide-gray-200">{co.map(dong)}</div> : <div className="px-3 py-3 text-sm text-brand-navy-soft">Chưa nhập {vat} nào</div>}
      </section>
    );
  }

  async function taiTen() {
    if (ds || dsCu) return;
    try { const r = await fetch(`${API}/catalog?kho=${kho}`, { cache: 'no-store' }); if (r.ok) setDsCu(decodeLineDs(await r.json())); } catch { /* thiếu tên thì vẫn xem được mã và số */ }
  }
  const lichSu = (
    <KkLichSu<LineKk, LineRow> api={`${API}?kho=${kho}`} vat={vat} tieuDe={`Kiểm kê Line ${KHO[kho].ten}`} tong={tong} gui={(v) => ({ at: v.sent_at, by: v.sent_by_name })} khiMo={() => void taiTen()}
      nhom={(d) => khuCua(kho).map((k) => {
        const co = d.filter((l) => l.khu === k).sort((a, b) => (a.may ?? '').localeCompare(b.may ?? '') || a.created_at.localeCompare(b.created_at));
        return { ten: KHU[k].ten, tong: tong(co), dong: co.map((l) => ({ id: l.id, ten: `${l.may ? `${l.may} · ` : ''}${l.item_code}`, luong: hien(luong(l)), phu: [moTa(l), l.created_by_name].filter(Boolean).join(' · ') })) };
      })} />
  );

  if (kk === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!kk) {
    return (
      <div className={`${the} p-5 text-center space-y-3`}>
        <div className="text-base font-bold text-brand-navy">Chưa mở kiểm kê Line {KHO[kho].ten}</div>
        <p className="text-sm text-brand-navy-soft">App chính mở ver kiểm kê Line thì ở đây mới nhập được.</p>
        {err && <div className="text-sm text-red-600">{err}</div>}
        <button type="button" onClick={() => { setErr(''); void load(); }} className="px-5 py-2.5 rounded-xl border border-brand-teal text-brand-teal font-semibold">Tải lại</button>
        {lichSu}
      </div>
    );
  }
  const lech = nvl ? 0 : lechTl(tl), coQuet = !!(nvl ? ds?.cuon : ds?.lot);

  return (
    <div className="space-y-3">
      <div className={`${the} p-3 space-y-2`}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-brand-navy">{lines.length} {vat} · {tong(lines)}</div>
          <div className="text-xs font-bold text-white bg-brand-navy rounded-md px-2 py-1 whitespace-nowrap">Ver {kk.so_ver} · {kk.ngay.slice(8)}/{kk.ngay.slice(5, 7)}</div>
        </div>
        <div className={`text-xs border rounded-md px-3 py-2 ${kk.sent_at ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-800'}`}>
          {kk.sent_at ? `✅ ${kk.sent_by_name ?? ''} đã gửi app chính lúc ${gio(kk.sent_at)}. Nhập thêm hoặc sửa thì phải gửi lại.` : '📝 Đang nhập, chưa gửi app chính'}
        </div>
        {ds?.luc && <div className="text-xs font-semibold text-brand-navy-soft">Tồn Line ERP lúc {ds.luc}</div>}
        {khuCua(kho).map((k) => (
          <button key={k} type="button" disabled={!ds} onClick={() => doiKhu(k)}
            className="w-full min-h-[56px] px-3 rounded-lg border border-brand-navy bg-brand-navy text-white text-left text-base font-bold flex items-center justify-between gap-2 disabled:opacity-50">
            <span>{KHU[k].ten}</span><span className="text-sm font-semibold whitespace-nowrap">{dem(k)} {vat} ›</span>
          </button>
        ))}
      </div>

      {!ds && <div className="text-sm text-amber-700 text-center">Đang tải danh mục mã… <button type="button" className="underline font-semibold" onClick={() => void taiDs()}>Tải lại</button></div>}

      {ds && khu && K && (
        <Man ten="Danh sách" dau={<>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => doiKhu(null)} className={nutLui}>‹ Khu vực</button>
            <div className="min-w-0 flex-1 text-right"><div className="text-base font-bold text-brand-navy leading-tight">{K.ten}</div><div className="text-xs font-semibold text-brand-navy-soft">{K.may ? `Đã kiểm ${ds.may.filter((m) => dem(khu, m) || khong.includes(m)).length}/${ds.may.length} máy` : `${dem(khu)} ${vat}`}</div></div>
          </div>
          <div role="status" className={`h-5 truncate text-sm font-bold ${err ? 'text-red-600' : msg ? 'text-emerald-700' : 'text-brand-navy-soft'}`}>{err || msg || (K.may ? 'Chọn máy để nhập' : `Bấm Thêm ${vat}`)}</div>
          {K.may && <div className="flex gap-3 text-xs font-semibold text-brand-navy">
            {[['bg-emerald-600', `Có ${vat}`], ['bg-red-600', `Không có ${vat}`], ['bg-white border border-brand-navy/40', 'Chưa kiểm']].map(([c, t]) => <span key={t} className="flex items-center gap-1"><i className={`w-3 h-3 rounded-sm ${c}`} />{t}</span>)}
          </div>}</>}>
          {K.may ? <div className="grid grid-cols-4 gap-2">
            {ds.may.map((m) => {
              const c = dem(khu, m), k = khong.includes(m);
              return (
                <button key={m} type="button" onClick={() => doiMay(m)} aria-label={`${m}, ${c ? `${c} ${vat}` : k ? 'không có' : 'chưa kiểm'}`}
                  className={`h-[58px] rounded-lg border text-[15px] font-bold leading-tight ${mau(c, k)}`}>
                  {m}<span className="block text-[11px] font-semibold">{c ? `${c} ${vat}` : k ? 'không có' : '–'}</span>
                </button>
              );
            })}
          </div> : <button type="button" onClick={() => doiMay(NGOAI)} className="w-full h-[60px] rounded-lg bg-brand-navy text-white text-base font-bold">＋ Thêm {vat}</button>}
          {bang(khu)}
        </Man>
      )}

      {ds && khu && K && cho !== null && (
        <Man ten="Nhập số" dau={<>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => doiMay(null)} className={nutLui}>‹ Danh sách</button>
            <div className="min-w-0 flex-1 text-right"><div className={`${cho ? 'text-xl' : 'text-base'} font-bold text-brand-navy leading-tight`}>{cho || K.ten}</div><div className="text-xs font-semibold text-brand-navy-soft">{cungCho.length} {vat} · {tong(cungCho)}</div></div>
          </div>
          {!n.ma && !coQuet && <div className="text-xs font-semibold text-amber-800">Ver này mở trước khi có quét tem. App chính mở ver mới thì quét được.</div>}
          {!n.ma && <div className="flex gap-2"><input value={n.tim} onChange={(e) => { setErr(''); setMsg(''); setN({ ...n, tim: e.target.value }); }} autoComplete="off" autoCapitalize="characters" placeholder={nvl ? 'Gõ size hoặc mã' : 'Gõ mã, tên, size'} aria-label="Tìm mã" className={`${inp} min-w-0`} />
            {coQuet && <div className="shrink-0 flex"><BarcodeScanButton label={nvl ? '📷 Quét tem' : '📷 Quét LOT'} onScan={quet} /></div>}</div>}
        </>}>
          {!n.ma ? <>
            {err && <div role="status" className="text-sm font-semibold text-red-600">{err}</div>}
            {n.tem && !n.tim && (
              <div role="alert" data-testid="tem" className="rounded-md border border-amber-400 bg-amber-50 p-3 space-y-2">
                <div className="text-sm font-semibold text-amber-900 break-words">{n.tem.tin}</div>
                {n.tem.goiY.map((m) => <button key={m.ma} type="button" onClick={() => chon(m)} className="w-full min-h-[48px] px-3 rounded-lg border border-brand-navy bg-white text-left text-base font-bold text-brand-navy">{m.ma} <span className="text-xs font-semibold">{m.ten} · {m.size}</span></button>)}
              </div>
            )}
            {cho && !cungCho.length && !n.tim && (khong.includes(cho)
              ? <button type="button" onClick={() => danhDau(cho, false)} className="w-full min-h-[52px] rounded-xl bg-red-600 text-white text-base font-bold">Đã đánh dấu không có {vat} · Bỏ dấu</button>
              : <button type="button" disabled={busy} onClick={() => { danhDau(cho, true); doiMay(null); }} className="w-full min-h-[52px] rounded-xl border-2 border-red-600 bg-white text-red-600 text-base font-bold">Máy này không có {vat} nào</button>)}
            {!!cungCho.length && !n.tim && <div className={`${the} divide-y divide-gray-200`}><div className="px-3 py-2 text-sm font-bold text-brand-navy">Đã lưu ở đây</div>{cungCho.map(dong)}</div>}
            <div className="pt-1 text-xs font-semibold text-brand-navy-soft">{n.tim.trim() ? `${goiY.length} mã khớp` : `${goiY.length} mã còn tồn Line trên ERP`}</div>
            <div className={`${the} divide-y divide-gray-200 overflow-hidden`} data-testid="goi-y">
              {goiY.slice(0, SO_GOI_Y).map((m) => (
                <button key={m.ma} type="button" onClick={() => chon(m)} className="w-full min-h-[56px] px-3 py-2 text-left flex items-center justify-between gap-2 active:bg-brand-teal/10">
                  <span className="min-w-0"><span className="block text-base font-bold text-brand-navy break-all">{m.ma}</span><span className="block text-xs text-brand-navy-soft break-words">{m.ten} · <b className="text-brand-navy">{m.size}</b></span></span>
                  <span className="shrink-0 text-right text-xs font-semibold">{m.ton > 0 ? <span className="text-emerald-700">Line {hien(m.ton)}</span> : theHet}</span>
                </button>
              ))}
              {!goiY.length && <div className="px-3 py-4 text-sm text-brand-navy-soft">Không có mã nào khớp. Kiểm lại size hoặc mã.</div>}
            </div>
            {goiY.length > SO_GOI_Y && <div className="text-xs text-brand-navy-soft text-center">Còn {goiY.length - SO_GOI_Y} mã nữa, gõ thêm để thu hẹp</div>}
          </> : (
            <div className={`${the} p-3 space-y-2`}>
              <div className={`rounded-md border px-3 py-2 flex items-center justify-between gap-2 ${n.ma.ton > 0 ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-400'}`}>
                <div className="min-w-0">
                  <div className="text-lg font-bold leading-tight text-brand-navy break-all">{n.ma.ma}</div>
                  <div className="text-xs text-brand-navy break-words">{n.ma.ten} · <b>{n.ma.size}</b>{!nvl && (tl ? ` · 1 EA = ${tl} g` : ' · chưa có TL 1 EA')}</div>
                  {n.ma.ton > 0 ? <div className="text-xs font-semibold text-emerald-800">Tồn Line ERP: {hien(n.ma.ton)}</div>
                    : <div role="alert" className="text-sm font-bold text-amber-900">⚠ Mã này hết tồn Line trên ERP. Đúng mã thì vẫn lưu.</div>}
                </div>
                <button type="button" onClick={() => setN({ ...n, ma: null, kg: '', ea: '', tuKg: false, ...(n.tem?.ma ? { tem: null, maQuet: '' } : {}) })} className={nutLui}>Đổi mã</button>
              </div>
              {(n.maQuet || n.tem?.ma) && (
                <div data-testid="tem" className="rounded-md border border-gray-300 bg-slate-50 px-3 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 text-sm font-semibold text-brand-navy break-words">{n.tem?.ma ? `✓ ${n.tem.tin}` : `${nvl ? 'Số trên tem' : 'LOT'}: ${n.maQuet}`}</div>
                    {n.maQuet && <button type="button" onClick={() => setN({ ...n, maQuet: '', tem: null })} aria-label="Bỏ số đã quét" className="shrink-0 min-h-[40px] px-2 text-sm font-semibold text-red-600">Bỏ số</button>}
                  </div>
                  {n.tem?.canhBao && <div className="text-sm font-bold text-amber-900">⚠ {n.tem.canhBao}</div>}
                  {nvl && !!n.tem?.kg && <button type="button" onClick={() => setN({ ...n, kg: String(n.tem!.kg) })} className="w-full min-h-[44px] rounded-lg border border-brand-teal bg-white text-sm font-bold text-brand-teal">Cuộn còn nguyên: lấy {so(n.tem.kg, 1)} Kg</button>}
                </div>
              )}
              <div ref={oSo} className="space-y-2">
                {nvl ? (
                  <label className="block text-sm font-semibold text-brand-navy">Kg thực tế của cuộn
                    <OSo le value={n.kg} onChange={(kg) => setN({ ...n, kg })} className={`${oTo} border-amber-400 bg-white`} /></label>
                ) : <>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block min-w-0 text-sm font-semibold text-brand-navy">Số EA
                      <OSo value={n.tuKg ? (eaDoi === null ? '' : String(eaDoi)) : n.ea} onChange={(ea) => setN({ ...n, ea, kg: '', tuKg: false })} className={`${oTo} ${n.tuKg ? 'border-gray-300 bg-slate-100' : 'border-amber-400 bg-white'}`} /></label>
                    <label className={`block min-w-0 text-sm font-semibold text-brand-navy ${tl ? '' : 'opacity-50'}`}>hoặc Kg, đã trừ bì
                      <OSo le disabled={!tl} value={n.kg} onChange={(kg) => setN({ ...n, kg, ea: '', tuKg: kg.trim() !== '' })} className={`${oTo} ${n.tuKg ? 'border-amber-400 bg-white' : 'border-gray-300 bg-white'}`} /></label>
                  </div>
                  <div className="min-h-[20px] text-xs font-semibold text-brand-navy">{!tl ? 'ERP chưa có trọng lượng 1 EA của mã này: phải đếm EA.' : eaDoi !== null ? `${so(kgSo, 3)} Kg ÷ ${tl} g = ${so(eaDoi)} EA` : 'Nhập 1 trong 2 ô. Nhập Kg thì app tự đổi ra EA.'}</div>
                  {!!lech && n.tuKg && <div className="rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">⚠ Washer quá nhẹ ({tl} g): đổi từ Kg có thể lệch khoảng {lech} %. Đếm được EA thì nhập EA.</div>}
                </>}
              </div>
              <div role="status" className={`min-h-[20px] text-sm font-semibold ${err ? 'text-red-600' : 'text-emerald-700'}`}>{err || msg}</div>
              <button type="button" onClick={luu} disabled={busy} className="w-full h-14 rounded-xl bg-brand-teal text-white text-lg font-bold disabled:opacity-50">{busy ? '…' : n.editId ? 'Lưu sửa' : 'Lưu'}</button>
              {!cho && <input value={n.viTri} onChange={(e) => setN({ ...n, viTri: e.target.value })} maxLength={60} placeholder="Vị trí để hàng (nếu có)" aria-label="Vị trí" className={inp} />}
              <input value={n.note} onChange={(e) => setN({ ...n, note: e.target.value })} maxLength={200} placeholder="Ghi chú (nếu có)" aria-label="Ghi chú" className={inp} />
              {n.editId && <button type="button" onClick={() => { setCho(null); xoaNhap(); }} className="w-full min-h-[44px] rounded-lg border border-gray-300 text-sm font-semibold text-brand-navy">Huỷ sửa</button>}
            </div>
          )}
        </Man>
      )}

      {khu === null && (err || msg) && <div role="status" className={`text-sm font-semibold text-center ${err ? 'text-red-600' : 'text-emerald-700'}`}>{err || msg}</div>}
      <button type="button" onClick={() => void gui()} disabled={busy || !ds || !lines.length || !!kk.sent_at || dangDo} className="w-full min-h-[52px] rounded-xl bg-[#ea580c] text-white text-base font-bold disabled:opacity-50">
        {kk.sent_at ? '✅ Đã gửi app chính' : `📤 Gửi kiểm kê Line ${KHO[kho].ten}`}
      </button>
      {ds && <>
        <div className="flex items-center justify-between gap-2 pt-1"><div className="text-base font-bold text-brand-navy">Danh sách đã nhập</div><button type="button" disabled={busy} onClick={() => void taiLai()} className={nutLui}>Tải lại</button></div>
        {khuCua(kho).map(bang)}
      </>}
      {lichSu}
    </div>
  );
}
