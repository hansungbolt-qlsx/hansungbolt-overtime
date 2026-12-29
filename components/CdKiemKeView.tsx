'use client';

// KIỂM KÊ CÔNG ĐOẠN HD + RL (anh Hữu chốt 29/12/2026) — chọn khu → danh sách máy → quét của 1 máy. Lưu xong giữ nguyên chỉ thị: thùng sau cùng
// chỉ thị chỉ gõ kg. Máy xanh = có thùng, đỏ = tổ trưởng bấm "không có thùng nào", trắng = chưa kiểm.
// MÀN KHÔNG ĐƯỢC NHẢY (anh Hữu 29/12/2026, sau khi quét thử): mỗi bước là 1 lớp phủ kín chồng lên nhau, không cuộn trang; quay lại thì danh sách máy
// đứng yên chỗ cũ; khung mã hàng và dòng thông báo chừa chỗ sẵn nên nút Lưu không xô; mọi ô cần gõ nằm trên bàn phím.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import BarcodeScanButton from './BarcodeScanButton';
import { OSo } from './StChung';
import { datDangNhapDo, kiemPhien } from '@/lib/dang-nhap-do';
import { KG_HOI_LAI, KHU, chiThiHien, decodeCdDs, docChiThi, khuCua, type BoPhan, type CdDs, type CdKk, type CdLine, type Khu } from '@/lib/cd-kk';

const API = '/api/cd-kk';
const NGOAI = '';                                   // chỗ "ngoài máy"
type Nhap = { editId: string | null; text: string; khongPhieu: boolean; item: string; kg: string; viTri: string; note: string; uid: string };
/** uid = khoá của thùng đang nhập: mạng yếu bấm Lưu lại vẫn chỉ 1 dòng. */
const trong = (): Nhap => ({ editId: null, text: '', khongPhieu: false, item: '', kg: '', viTri: '', note: '', uid: crypto.randomUUID() });
const kgHien = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const tongKg = (ds: CdLine[]) => ds.reduce((s, l) => s + l.kg, 0);

const inp = 'w-full h-12 px-3 border border-gray-300 rounded-md text-base text-brand-navy bg-white focus:outline-none focus:ring-2 focus:ring-brand-teal';
const nutLui = 'min-h-[44px] px-3 shrink-0 rounded-lg border border-brand-navy/30 bg-white text-sm font-bold text-brand-navy whitespace-nowrap';
const the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';

const mau = (thung: number, khong: boolean) => (thung ? 'bg-emerald-600 text-white border-emerald-600' : khong ? 'bg-red-600 text-white border-red-600' : 'bg-white text-brand-navy border-brand-navy/30');

/** 1 lớp phủ kín màn hình. dau đứng yên, chỉ phần dưới cuộn. Nút quét phải nằm ở dau: khung camera đặt trong vùng cuộn dễ bị iPhone cắt mất. */
function Man({ dau, children, cuon, ten }: { dau: ReactNode; children: ReactNode; cuon?: React.Ref<HTMLDivElement>; ten: string }) {
  return createPortal(
    <div role="dialog" aria-label={ten} className="fixed inset-0 z-40 bg-slate-100 flex flex-col">
      <div className="shrink-0 bg-white border-b border-gray-300"><div className="max-w-md mx-auto px-3 py-2 space-y-2">{dau}</div></div>
      <div ref={cuon} className="flex-1 min-h-0 overflow-y-auto overscroll-contain"><div className="max-w-md mx-auto p-3 pb-10 space-y-2">{children}</div></div>
    </div>, document.body);
}

export default function CdKiemKeView({ boPhan }: { boPhan: BoPhan }) {
  const [kk, setKk] = useState<CdKk | null | undefined>(undefined);      // undefined = đang tải
  const [lines, setLines] = useState<CdLine[]>([]);
  const [ds, setDs] = useState<CdDs | null>(null);
  const [khu, setKhu] = useState<Khu | null>(null);                    // null = màn chọn khu
  const [may, setMay] = useState<string | null>(null);                   // null = đang ở danh sách máy
  const [khong, setKhong] = useState<string[]>([]);                      // 'khu|máy' đã đánh dấu không có thùng, nhớ trên điện thoại này
  const [n, setN] = useState<Nhap>(trong);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const oKg = useRef<HTMLDivElement>(null);
  const cuon = useRef<HTMLDivElement>(null);
  const K = khu ? KHU[khu] : null;
  const cho = !K ? null : K.nhom ? may : NGOAI;     // khu không có máy → vào thẳng màn quét

  const load = useCallback(async (): Promise<CdLine[] | null> => {
    try {
      const r = kiemPhien(await fetch(API, { cache: 'no-store' }));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const moi = (j.lines ?? []).map((l: CdLine) => ({ ...l, kg: Number(l.kg) }));
      setKk(j.kk); setLines(moi);
      return moi;
    } catch (e) { setKk((k) => k ?? null); setErr((e as Error).message || 'Không tải được, thử lại'); return null; }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const kkId = kk?.id;
  const taiDs = useCallback(async () => {
    try {
      const r = await fetch(`${API}/catalog`, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const d = decodeCdDs(await r.json());
      if (d.kkId !== kkId) throw new Error();
      setDs(d); setErr('');
    } catch { setErr('Chưa tải được danh sách máy và chỉ thị'); }
  }, [kkId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (kkId) void taiDs(); }, [kkId, taiDs]);

  const khoaKhong = `cd-kk-khong-${kkId}`;
  useEffect(() => {
    if (!kkId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setKhong(JSON.parse(localStorage.getItem(khoaKhong) ?? '[]')); } catch { setKhong([]); }
  }, [kkId, khoaKhong]);
  function danhDau(k: Khu, m: string, bat: boolean) {
    const moi = khong.filter((x) => x !== `${k}|${m}`).concat(bat ? [`${k}|${m}`] : []);
    setKhong(moi);
    try { localStorage.setItem(khoaKhong, JSON.stringify(moi)); } catch { /* không nhớ được thì lúc Gửi hỏi lại */ }
  }

  const saeji = n.khongPhieu ? '' : docChiThi(n.text);
  const biet = saeji ? ds?.ct.get(saeji) : undefined;
  const maHang = (n.khongPhieu || !biet ? n.item : biet.ma).trim().toUpperCase();
  const tt = biet ?? ds?.ma.get(maHang);
  const longDen = !!tt?.longDen;
  const coHang = n.khongPhieu ? !!maHang : !!saeji;
  const dangDo = !!n.editId || n.kg !== '' || n.note !== '';
  const dangMo = !!kk && khu !== null;              // đang ở trong 1 khu: không tự tải lại trang, khoá trang nền
  useEffect(() => { datDangNhapDo('cd-kiem-ke', dangDo || dangMo); return () => datDangNhapDo('cd-kiem-ke', false); }, [dangDo, dangMo]);
  useEffect(() => {
    if (!dangMo) return;
    const cu = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = cu; };
  }, [dangMo]);

  const cungCho = useMemo(() => lines.filter((l) => l.khu === khu && (l.may ?? NGOAI) === cho), [lines, khu, cho]);
  const cungChiThi = saeji ? lines.filter((l) => l.saeji === saeji && l.id !== n.editId).length : 0;
  const dem = (k: Khu, m?: string) => lines.filter((l) => l.khu === k && (m === undefined || (l.may ?? NGOAI) === m)).length;

  /** Rời chỗ đang nhập dở: hỏi trước, khỏi mất số vừa gõ. */
  const roi = () => !dangDo || confirm('Thùng đang nhập CHƯA LƯU. Bỏ thùng này?');
  const xoaNhap = () => { setN(trong()); setErr(''); setMsg(''); };
  function doiKhu(k: Khu | null) { if (!roi()) return; setKhu(k); setMay(null); xoaNhap(); }
  function doiMay(m: string | null) { if (!roi()) return; setMay(m); xoaNhap(); }
  const lui = () => (K?.nhom ? doiMay(null) : doiKhu(null));
  function quet(text: string) {
    setMsg(''); setErr('');
    const s = docChiThi(text);
    if (!s) { setErr('Không phải mã vạch phiếu di chuyển. Quét mã vạch trên phiếu, không quét tem cuộn NVL hay tem LOT'); return; }
    setN((c) => ({ ...c, text: s, khongPhieu: false, item: '' }));
    setTimeout(() => oKg.current?.querySelector('input')?.focus({ preventScroll: true }), 150);
  }

  async function goi(url: string, method: string, body?: unknown) {
    const r = kiemPhien(await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Chưa lưu được, thử lại');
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

  function luu() {
    if (!kk || !khu || cho === null) return;
    const kg = Number(n.kg.trim().replace(',', '.'));
    if (!n.khongPhieu && !saeji) return setErr('Quét phiếu hoặc gõ đủ số chỉ thị');
    if (!maHang) return setErr('Chưa nhập mã hàng');
    if (longDen) return setErr('Long đền đã kiểm ở kho phụ liệu, không lưu ở đây');
    if (n.kg.trim() === '' || !Number.isFinite(kg) || kg <= 0) return setErr('Nhập trọng lượng lớn hơn 0');
    if (kg > KG_HOI_LAI && !confirm(`${kgHien(kg)} Kg cho 1 thùng, trên ${KG_HOI_LAI} Kg. Đúng số này?`)) return;
    if (khu === 'ct' && tt?.coCT === false && !n.editId && !confirm(`Mã ${maHang} không qua CT, thùng này để Minh đếm. Vẫn lưu ở khu CT?`)) return;
    const line = { khu, may: cho || null, saeji: saeji || null, item_code: maHang, kg, vi_tri: n.viTri, note: n.note };
    void lam(async () => {
      if (n.editId) await goi(`${API}/lines/${n.editId}`, 'PATCH', { line });
      else await goi(`${API}/lines`, 'POST', { id: n.uid, kk_id: kk.id, line });
      if (cho) danhDau(khu, cho, false);
      setN((c) => (c.editId ? trong() : { ...c, kg: '', note: '', uid: crypto.randomUUID() }));      // giữ chỉ thị + vị trí cho thùng sau
      return `✓ ${n.editId ? 'Đã sửa' : 'Đã lưu'} ${maHang} · ${kgHien(kg)} Kg`;
    });
  }
  function sua(l: CdLine) {
    if (!roi()) return;
    setErr(''); setMsg('');
    setN({ editId: l.id, text: l.saeji ?? '', khongPhieu: !l.saeji, item: l.item_code, kg: String(l.kg), viTri: l.vi_tri ?? '', note: l.note ?? '', uid: '' });
    if (cuon.current) cuon.current.scrollTop = 0;
  }
  function xoa(l: CdLine) {
    if (!confirm(`Xoá thùng ${l.item_code} · ${kgHien(l.kg)} Kg?`)) return;
    void lam(async () => { await goi(`${API}/lines/${l.id}`, 'DELETE'); if (n.editId === l.id) setN(trong()); return 'Đã xoá thùng'; });
  }
  async function gui() {
    if (!kk || !ds) return;
    setBusy(true); setErr(''); setMsg('');
    const moi = await load();                       // điện thoại khác có thể vừa quét thêm
    setBusy(false);
    if (!moi) return;
    const trongMay = khuCua(boPhan).flatMap((k) => (KHU[k].nhom ? ds.may[KHU[k].nhom!].filter((m) => !moi.some((l) => l.khu === k && l.may === m)).map((m) => ({ m, da: khong.includes(`${k}|${m}`) })) : []));
    const chua = trongMay.filter((x) => !x.da).map((x) => x.m), da = trongMay.length - chua.length;
    const cau = `Gửi kiểm kê ${boPhan}: ${moi.length} thùng, ${kgHien(tongKg(moi))} Kg?`
      + (da ? `\n\n${da} máy màu đỏ: không có thùng.` : '')
      + (chua.length ? `\n\n⚠ ${chua.length} máy CHƯA KIỂM (còn màu trắng):\n${chua.join(', ')}\n\nBấm OK = các máy này đều không có thùng.` : '');
    if (!confirm(cau)) return;
    void lam(async () => { const j = await goi(API, 'POST', { kk_id: kk.id, n: moi.length }); return `✓ Đã gửi ${j.n} thùng sang app chính`; });
  }

  if (kk === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!kk) {
    return (
      <div className={`${the} p-5 text-center space-y-3`}>
        <div className="text-base font-bold text-brand-navy">Chưa mở kiểm kê</div>
        <p className="text-sm text-brand-navy-soft">App chính mở version kiểm kê thì ở đây mới quét được.</p>
        {err && <div className="text-sm text-red-600">{err}</div>}
        <button type="button" onClick={() => { setErr(''); void load(); }} className="px-5 py-2.5 rounded-xl border border-brand-teal text-brand-teal font-semibold">Tải lại</button>
      </div>
    );
  }
  const daGui = boPhan === 'HD' ? kk.gui_hd_at : kk.gui_rl_at;

  return (
    <div className="space-y-3">
      <div className={`${the} p-3 space-y-2`}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-brand-navy">Kiểm kê {boPhan} · {lines.length} thùng · {kgHien(tongKg(lines))} Kg</div>
          <div className="text-xs font-bold text-white bg-brand-navy rounded-md px-2 py-1 whitespace-nowrap">Ver {kk.so_ver} · {kk.ngay.slice(8)}/{kk.ngay.slice(5, 7)}</div>
        </div>
        <div className={`text-xs border rounded-md px-3 py-2 ${daGui ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-800'}`}>
          {daGui ? '✅ Đã gửi app chính. Quét thêm hoặc sửa thì phải gửi lại.' : '📝 Đang quét, chưa gửi app chính'}
        </div>
        <div className="space-y-2">
          {khuCua(boPhan).map((k, i) => (
            <button key={k} type="button" disabled={!ds} onClick={() => doiKhu(k)}
              className="w-full min-h-[56px] px-3 rounded-lg border border-brand-navy bg-brand-navy text-white text-left text-base font-bold flex items-center justify-between gap-2 disabled:opacity-50">
              <span>{i + 1}. {KHU[k].ten}</span><span className="text-sm font-semibold whitespace-nowrap">{dem(k)} thùng ›</span>
            </button>
          ))}
        </div>
      </div>

      {!ds && <div className="text-sm text-amber-700 text-center">Đang tải danh sách máy… <button type="button" className="underline font-semibold" onClick={() => void taiDs()}>Tải lại</button></div>}

      {ds && khu && K?.nhom && (() => {
        const dsMay = ds.may[K.nhom], xong = dsMay.filter((m) => dem(khu, m) || khong.includes(`${khu}|${m}`)).length;
        return (
          <Man ten="Danh sách máy" dau={<>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => doiKhu(null)} className={nutLui}>‹ Khu vực</button>
              <div className="min-w-0 flex-1 text-right"><div className="text-base font-bold text-brand-navy leading-tight">{K.ten}</div><div className="text-xs font-semibold text-brand-navy-soft">Đã kiểm {xong}/{dsMay.length} máy</div></div>
            </div>
            <div className="flex gap-3 text-xs font-semibold text-brand-navy">
              {[['bg-emerald-600', 'Có thùng'], ['bg-red-600', 'Không có thùng'], ['bg-white border border-brand-navy/40', 'Chưa kiểm']].map(([c, t]) => <span key={t} className="flex items-center gap-1"><i className={`w-3 h-3 rounded-sm ${c}`} />{t}</span>)}
            </div></>}>
            <div className="grid grid-cols-4 gap-2">
              {dsMay.map((m) => {
                const c = dem(khu, m), k = khong.includes(`${khu}|${m}`);
                return (
                  <button key={m} type="button" onClick={() => doiMay(m)} aria-label={`${m}, ${c ? `${c} thùng` : k ? 'không có thùng' : 'chưa kiểm'}`}
                    className={`h-[58px] rounded-lg border text-[15px] font-bold leading-tight ${mau(c, k)}`}>
                    {m}<span className="block text-[11px] font-semibold">{c ? `${c} thùng` : k ? 'không có' : '–'}</span>
                  </button>
                );
              })}
            </div>
            {K.ngoai && <button type="button" onClick={() => doiMay(NGOAI)} className={`w-full h-[52px] rounded-lg border text-[15px] font-bold ${mau(dem(khu, NGOAI), false)}`}>Ngoài máy · {dem(khu, NGOAI)} thùng</button>}
          </Man>
        );
      })()}

      {ds && khu && K && cho !== null && (
        <Man ten="Quét thùng" cuon={cuon} dau={<>
          <div className="flex items-center gap-2">
            <button type="button" onClick={lui} className={nutLui}>‹ {K.nhom ? 'Danh sách máy' : 'Khu vực'}</button>
            <div className="min-w-0 flex-1 text-right"><div className={`${cho ? 'text-xl' : 'text-base'} font-bold text-brand-navy leading-tight`}>{cho || (K.nhom ? 'CT, ngoài máy' : K.ten)}</div><div className="text-xs font-semibold text-brand-navy-soft">{cungCho.length} thùng · {kgHien(tongKg(cungCho))} Kg</div></div>
          </div>
          {!n.khongPhieu ? (
            <div className="flex gap-2">
              <input value={docChiThi(n.text) ? chiThiHien(docChiThi(n.text)) : n.text} onChange={(e) => { setErr(''); setMsg(''); setN({ ...n, text: e.target.value, item: '' }); }} inputMode="numeric" placeholder="Số chỉ thị" aria-label="Số chỉ thị" className={`${inp} min-w-0`} />
              <BarcodeScanButton label="📷 Quét" onScan={quet} />
            </div>
          ) : (
            <>
              <input value={n.item} onChange={(e) => setN({ ...n, item: e.target.value })} list="cd-kk-ma" placeholder="Mã hàng" aria-label="Mã hàng" autoCapitalize="characters" className={inp} />
              <datalist id="cd-kk-ma">{[...ds.ma.values()].filter((x) => !x.longDen).map((x) => <option key={x.ma} value={x.ma} />)}</datalist>
            </>
          )}</>}>
          <div className={`${the} p-3 space-y-2`}>
            <div className={`min-h-[60px] rounded-md border px-3 py-2 ${longDen ? 'border-red-500 bg-red-50 text-red-700' : biet ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : saeji ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50 border-gray-200 text-brand-navy-soft'}`}>
              {longDen ? <div role="alert" className="text-sm font-bold">⛔ {maHang} là long đền, đã kiểm ở kho phụ liệu. Không quét ở đây.</div>
                : biet ? <><div className="text-lg font-bold leading-tight">{biet.ma}</div><div className="text-xs truncate">{cungChiThi ? `Chỉ thị này đã có ${cungChiThi} thùng · ` : ''}{biet.ten}</div></>
                : saeji ? <div className="text-sm">⚠ App không có chỉ thị {chiThiHien(saeji)}. Kiểm lại số; đúng rồi thì nhập mã hàng trên phiếu.</div>
                : <div className="text-sm">{n.editId ? '✏️ Đang sửa thùng đã lưu' : n.khongPhieu ? 'Thùng không có phiếu: nhập mã hàng ở trên.' : `Quét mã vạch trên phiếu di chuyển. ${khu === 'hd_may' ? '' : K.nhac}`}</div>}
            </div>
            {saeji && !biet && !n.khongPhieu && <input value={n.item} onChange={(e) => setN({ ...n, item: e.target.value })} placeholder="Mã hàng trên phiếu" aria-label="Mã hàng" autoCapitalize="characters" className={inp} />}

            <div ref={oKg} className="flex items-end gap-2">
              <label className={`flex-1 min-w-0 text-sm font-semibold text-brand-navy ${coHang && !longDen ? '' : 'opacity-40'}`}>Kg hàng, đã trừ bì
                <OSo le disabled={!coHang || longDen} value={n.kg} onChange={(kg) => setN({ ...n, kg })} className="block w-full h-14 px-3 border-2 border-amber-400 rounded-md text-brand-navy font-bold text-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-300" />
              </label>
              <button type="button" onClick={luu} disabled={busy || !coHang || longDen} className="w-[104px] h-14 shrink-0 rounded-xl bg-brand-teal text-white text-lg font-bold disabled:opacity-50">{busy ? '…' : n.editId ? 'Lưu sửa' : 'Lưu'}</button>
            </div>
            <div role="status" className={`min-h-[40px] text-sm font-semibold ${err ? 'text-red-600' : 'text-emerald-700'}`}>{err || (msg && `${msg}${!n.editId && coHang && !n.kg ? '. Thùng nữa cùng chỉ thị: gõ kg luôn' : ''}`)}</div>
            {!cho && <input value={n.viTri} onChange={(e) => setN({ ...n, viTri: e.target.value })} maxLength={60} placeholder="Vị trí để hàng (ví dụ: kệ A, cạnh HD-05)" aria-label="Vị trí" className={inp} />}
            <input value={n.note} onChange={(e) => setN({ ...n, note: e.target.value })} maxLength={200} placeholder="Ghi chú (nếu có)" aria-label="Ghi chú" className={inp} />
            <div className="flex items-center justify-between min-h-[44px]">
              <button type="button" onClick={() => { setErr(''); setN({ ...n, khongPhieu: !n.khongPhieu, text: '', item: '' }); }} className="min-h-[44px] text-sm text-brand-teal font-semibold underline">{n.khongPhieu ? 'Quay lại quét phiếu' : 'Thùng bị mất phiếu'}</button>
              {n.editId && <button type="button" onClick={xoaNhap} className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-semibold text-brand-navy">Huỷ sửa</button>}
            </div>
          </div>

          {cho && !cungCho.length ? (
            khong.includes(`${khu}|${cho}`)
              ? <button type="button" onClick={() => danhDau(khu, cho, false)} className="w-full min-h-[52px] rounded-xl bg-red-600 text-white text-base font-bold">Đã đánh dấu không có thùng · Bỏ dấu</button>
              : <button type="button" disabled={dangDo || busy} onClick={() => { danhDau(khu, cho, true); doiMay(null); }} className="w-full min-h-[52px] rounded-xl border-2 border-red-600 bg-white text-red-600 text-base font-bold disabled:opacity-40">Máy này không có thùng nào</button>
          ) : (
            <div className={`${the} p-3`}>
              <div className="text-sm font-bold text-brand-navy">Đã lưu ở đây</div>
              <div className="divide-y divide-brand-surface-alt">
                {cungCho.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => (
                  <div key={l.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-bold text-brand-navy">{i + 1}. {l.item_code} · <span className="text-[#ea580c]">{kgHien(l.kg)} Kg</span></div>
                      <div className="text-xs text-brand-navy-soft break-words">{[chiThiHien(l.saeji), l.vi_tri, l.note].filter(Boolean).join(' · ')}</div>
                    </div>
                    <div className="flex shrink-0">
                      <button type="button" onClick={() => sua(l)} disabled={busy} className="min-h-[44px] px-2.5 text-sm text-brand-teal font-semibold">Sửa</button>
                      <button type="button" onClick={() => xoa(l)} disabled={busy} className="min-h-[44px] px-2.5 text-sm text-red-600 font-semibold">Xoá</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Man>
      )}

      {khu === null && (err || msg) && <div role="status" className={`text-sm font-semibold text-center ${err ? 'text-red-600' : 'text-emerald-700'}`}>{err || msg}</div>}
      <button type="button" onClick={() => void gui()} disabled={busy || !ds || !lines.length || !!daGui || dangDo} className="w-full min-h-[52px] rounded-xl bg-[#ea580c] text-white text-base font-bold disabled:opacity-50">
        {daGui ? '✅ Đã gửi app chính' : `📤 Gửi kiểm kê ${boPhan}`}
      </button>
    </div>
  );
}
