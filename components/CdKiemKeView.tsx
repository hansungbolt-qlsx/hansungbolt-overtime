'use client';

// KIỂM KÊ HD, KIỂM KÊ RL: 2 version độc lập (anh Hữu chốt 29/12, tách riêng 30/12/2026) — chọn khu → danh sách máy → quét của 1 máy. Khu nào cũng vậy: lưu xong 1 thùng thì tự về danh sách,
// dưới danh sách có bảng các thùng đã quét để tổ trưởng dò lại. Máy xanh = có thùng, đỏ = tổ trưởng bấm "không có thùng nào", trắng = chưa kiểm.
// MÀN KHÔNG ĐƯỢC NHẢY (anh Hữu 29/12/2026, sau khi quét thử): mỗi bước là 1 lớp phủ kín chồng lên nhau, không cuộn trang; quay lại thì danh sách máy
// đứng yên chỗ cũ; khung mã hàng và dòng thông báo chừa chỗ sẵn nên nút Lưu không xô; mọi ô cần gõ nằm trên bàn phím.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import BarcodeScanButton from './BarcodeScanButton';
import KkLichSu from './KkLichSu';
import { OSo } from './StChung';
import { datDangNhapDo, kiemPhien } from '@/lib/dang-nhap-do';
import { KG_HOI_LAI, KHU, KHU_FORM, chiThiHien, decodeCdDs, decodeKhsx, docChiThi, khuCua, ngoaiKhsx, type BoPhan, type CdDs, type CdKhsx, type CdKk, type CdLine, type Khu } from '@/lib/cd-kk';

const API = '/api/cd-kk';
const NGOAI = '';                                   // chỗ "ngoài máy"
type Nhap = { editId: string | null; text: string; item: string; kg: string; viTri: string; note: string; uid: string };
/** uid = khoá của thùng đang nhập: mạng yếu bấm Lưu lại vẫn chỉ 1 dòng. */
const trong = (): Nhap => ({ editId: null, text: '', item: '', kg: '', viTri: '', note: '', uid: crypto.randomUUID() });
const kgHien = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
/** Giờ quét theo giờ Việt Nam. */
const gio = (s: string) => new Date(s).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
/** KHSX tải lại khi chọn máy, cách lần trước ít nhất chừng này: đủ mới mà không gọi máy chủ liên tục. */
const KHSX_CU = 10 * 60_000;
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
  const [may, setMay] = useState<string | null>(null);                   // null = đang ở danh sách; '' = ngoài máy
  const [khong, setKhong] = useState<string[]>([]);                      // 'khu|máy' đã đánh dấu không có thùng, nhớ trên điện thoại này
  const [n, setN] = useState<Nhap>(trong);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const oKg = useRef<HTMLDivElement>(null);
  const cuon = useRef<HTMLDivElement>(null);
  const K = khu ? KHU[khu] : null;
  const cho = K ? may : null;
  const [viTriCu, setViTriCu] = useState('');                     // khu ngoài máy: thùng sau thường để cùng chỗ, khỏi gõ lại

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

  // KHSX của từng máy HD: chỉ khu "Trên máy HD" dùng, để cảnh báo mã không thuộc máy. Không tải được thì vẫn quét bình thường.
  const [khsxVe, setKhsxVe] = useState<{ id: number; k: CdKhsx | null } | null>(null);      // null = chưa tải được · k null = app chính không có KHSX cho ver này
  const khsxLuc = useRef({ id: 0, luc: 0 });
  const khsx = khsxVe && khsxVe.id === kkId ? khsxVe.k : undefined;
  useEffect(() => {
    if (!kkId || khu !== 'hd_may' || (khsxLuc.current.id === kkId && Date.now() - khsxLuc.current.luc < KHSX_CU)) return;
    khsxLuc.current = { id: kkId, luc: Date.now() };
    void (async () => {
      try {
        const r = await fetch(`${API}/catalog?khsx=1`, { cache: 'no-store' });
        if (!r.ok && r.status !== 404) throw new Error();
        setKhsxVe({ id: kkId, k: r.ok ? decodeKhsx(await r.json(), kkId) : null });
      } catch { khsxLuc.current = { id: 0, luc: 0 }; }          // chọn máy tiếp theo thì thử lại
    })();
  }, [kkId, khu, may]);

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

  const saeji = docChiThi(n.text);
  const biet = saeji ? ds?.ct.get(saeji) : undefined;
  const maHang = (biet ? biet.ma : n.item).trim().toUpperCase();
  const tt = biet ?? ds?.ma.get(maHang);
  const longDen = !!tt?.longDen;
  const ngoaiKh = khu === 'hd_may' && cho && khsx && saeji && maHang && !longDen ? ngoaiKhsx(khsx, cho, maHang) : null;
  const coHang = !!saeji;                           // thùng nào cũng phải có phiếu; mất phiếu thì bổ sung phiếu (anh Hữu 29/12/2026)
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
  function doiKhu(k: Khu | null) { if (!roi()) return; setKhu(k); setMay(null); setViTriCu(''); xoaNhap(); }
  function doiMay(m: string | null) { if (!roi()) return; setMay(m); xoaNhap(); if (m === NGOAI) setN({ ...trong(), viTri: viTriCu }); }
  function quet(text: string) {
    setMsg(''); setErr('');
    const s = docChiThi(text);
    if (!s) { setErr('Không phải mã vạch phiếu di chuyển. Quét mã vạch trên phiếu, không quét tem cuộn NVL hay tem LOT'); return; }
    setN((c) => ({ ...c, text: s, item: '' }));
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
    if (!saeji) return setErr('Quét phiếu hoặc gõ đủ số chỉ thị');
    if (!maHang) return setErr('Chưa nhập mã hàng');
    if (longDen) return setErr('Long đền đã kiểm ở kho phụ liệu, không lưu ở đây');
    if (n.kg.trim() === '' || !Number.isFinite(kg) || kg <= 0) return setErr('Nhập trọng lượng lớn hơn 0');
    const cuSua = n.editId ? lines.find((l) => l.id === n.editId) : undefined;
    if (kg > KG_HOI_LAI && !confirm(`${kgHien(kg)} Kg cho 1 thùng, trên ${KG_HOI_LAI} Kg. Đúng số này?`)) return;
    if (khu === 'ct' && tt?.coCT === false && !n.editId && !confirm(`Mã ${maHang} không qua CT, thùng này để Minh đếm. Vẫn lưu ở khu CT?`)) return;
    // mã không nằm trong KHSX của máy (anh Hữu 30/12/2026): báo tổ trưởng, vẫn cho lưu vì KHSX có khi cập nhật sau thực tế. Sửa mà không đổi chỉ thị, mã thì không hỏi lại
    if (ngoaiKh && khsx && !(cuSua && cuSua.saeji === saeji && cuSua.item_code.toUpperCase() === maHang)
      && !confirm(`⚠ MÃ KHÔNG CÓ TRONG KHSX CỦA ${cho}\n\nMã quét: ${maHang}\nKHSX của ${cho}: ${ngoaiKh.cuaMay.join(', ') || 'không xếp mã nào'}\n${ngoaiKh.noi}.\n(KHSX lúc ${khsx.luc})\n\nOK = hàng đúng ở ${cho}, KHSX chưa cập nhật, vẫn lưu.\nHuỷ = kiểm lại máy hoặc phiếu.`)) {
      setMsg(''); return setErr(`Chưa lưu. Kiểm lại máy ${cho} và phiếu, đúng rồi thì bấm Lưu`);
    }
    // nghi quét trùng = cùng chỗ + cùng chỉ thị + cùng kg (anh Hữu 29/12/2026): hỏi, không chặn. Bấm Lưu lại do mạng yếu (cùng uid) và sửa mà không đổi kg, chỉ thị thì không hỏi
    const cu = cuSua;
    const kgLuu = Math.round(kg * 1000) / 1000;
    const trung = cu && cu.kg === kgLuu && cu.saeji === saeji ? undefined : cungCho.find((l) => l.id !== n.editId && l.id !== n.uid && l.saeji === saeji && l.kg === kgLuu);
    if (trung && !confirm(`⚠ CÓ THỂ QUÉT TRÙNG\n\n${cho || 'Ngoài máy'} đã có thùng ${kgHien(kg)} Kg của chỉ thị ${chiThiHien(saeji)}, quét lúc ${gio(trung.created_at)}.\n\nOK = đây là thùng khác, lưu thêm.\nHuỷ = quét trùng, không lưu.`)) {
      setMsg(''); return setErr('Chưa lưu. Quét trùng thì quay lại danh sách; gõ nhầm kg thì sửa rồi Lưu');
    }
    const line = { khu, may: cho || null, saeji, item_code: maHang, kg, vi_tri: n.viTri, note: n.note };
    void lam(async () => {
      if (n.editId) await goi(`${API}/lines/${n.editId}`, 'PATCH', { line });
      else {
        const j = await goi(`${API}/lines`, 'POST', { id: n.uid, kk_id: kk.id, line });
        const l: CdLine = { ...j.line, kg: Number(j.line.kg) };
        setLines((c) => [...c.filter((x) => x.id !== l.id), l]);           // máy xanh ngay, không chờ tải lại
      }
      // lưu xong → tự về danh sách, khu nào cũng vậy (anh Hữu 29/12/2026). Ở lại màn quét thì dễ bấm Lưu 2 lần thành 2 thùng
      if (cho) danhDau(khu, cho, false); else if (!n.editId) setViTriCu(n.viTri);
      setMay(null); setN(trong());
      return `✓ ${cho || 'Ngoài máy'}: ${n.editId ? 'đã sửa' : 'đã lưu'} ${maHang} · ${kgHien(kg)} Kg`;
    });
  }
  function sua(l: CdLine) {
    if (!roi()) return;
    setErr(''); setMsg(''); setKhu(l.khu); setMay(l.may ?? NGOAI);
    setN({ editId: l.id, text: l.saeji ?? '', item: l.item_code, kg: String(l.kg), viTri: l.vi_tri ?? '', note: l.note ?? '', uid: '' });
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

  /** Các thùng đã quét, xếp như trên bản in: theo thứ tự máy, rồi ngoài máy, rồi lúc quét. */
  function bang(k: Khu) {
    const tt = (m: string | null) => { const i = m && KHU[k].nhom ? ds!.may[KHU[k].nhom!].indexOf(m) : -1; return i < 0 ? 999 : i; };
    const co = lines.filter((l) => l.khu === k).sort((a, b) => tt(a.may) - tt(b.may) || a.created_at.localeCompare(b.created_at));
    return (
      <section key={k} aria-label={`Đã quét: ${KHU[k].ten}`} className={`${the} overflow-hidden`}>
        <div className="px-3 py-2 bg-slate-200 flex justify-between gap-2 text-sm font-bold text-brand-navy"><span>{KHU[k].ten}</span><span className="whitespace-nowrap">{co.length} thùng · {kgHien(tongKg(co))} Kg</span></div>
        {!co.length && <div className="px-3 py-3 text-sm text-brand-navy-soft">Chưa quét thùng nào</div>}
        <div className="divide-y divide-gray-200">
          {co.map((l, i) => (
            <div key={l.id} className="pl-3 py-1.5 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-sm font-bold text-brand-navy"><span>{i + 1}. {l.may ?? 'Ngoài máy'}</span><span className="text-[#ea580c] whitespace-nowrap">{kgHien(l.kg)} Kg</span></div>
                <div className="text-sm font-semibold text-brand-navy break-words">{l.item_code}</div>
                <div className="text-xs text-brand-navy-soft break-words">{[`Chỉ thị ${chiThiHien(l.saeji)}`, gio(l.created_at), l.vi_tri, l.note].filter(Boolean).join(' · ')}</div>
              </div>
              <button type="button" onClick={() => sua(l)} disabled={busy} aria-label={`Sửa ${l.may ?? 'ngoài máy'} ${l.item_code} ${kgHien(l.kg)} Kg`} className="min-h-[44px] px-3 shrink-0 text-sm text-brand-teal font-semibold">Sửa</button>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const lichSu = (
    <KkLichSu<CdKk, CdLine> api={API} vat="thùng" tieuDe={`Kiểm kê ${boPhan}`} tong={(d) => `${kgHien(tongKg(d))} Kg`}
      gui={(v) => (boPhan === 'HD' ? { at: v.gui_hd_at, by: v.gui_hd_by } : { at: v.gui_rl_at, by: v.gui_rl_by })}
      nhom={(d) => khuCua(boPhan).map((k) => {
        const co = d.filter((l) => l.khu === k).sort((a, b) => (a.may ?? '~').localeCompare(b.may ?? '~') || a.created_at.localeCompare(b.created_at));
        return { ten: KHU[k].ten, tong: `${kgHien(tongKg(co))} Kg`, dong: co.map((l) => ({ id: l.id, ten: `${l.may ?? 'Ngoài máy'} · ${l.item_code}`, luong: `${kgHien(l.kg)} Kg`,
          phu: [`Chỉ thị ${chiThiHien(l.saeji)}`, gio(l.created_at), l.created_by_name, l.vi_tri, l.note].filter(Boolean).join(' · ') })) };
      })} />
  );

  if (kk === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!kk) {
    return (
      <div className={`${the} p-5 text-center space-y-3`}>
        <div className="text-base font-bold text-brand-navy">Chưa mở kiểm kê {boPhan}</div>
        <p className="text-sm text-brand-navy-soft">App chính mở version kiểm kê {boPhan} thì ở đây mới quét được.</p>
        {err && <div className="text-sm text-red-600">{err}</div>}
        <button type="button" onClick={() => { setErr(''); void load(); }} className="px-5 py-2.5 rounded-xl border border-brand-teal text-brand-teal font-semibold">Tải lại</button>
        {lichSu}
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
        {KHU_FORM.filter((f) => KHU[f.khu[0]].bp === boPhan).map((f) => (
        <div key={f.ten} className="space-y-2">
          <div className="pt-1 text-sm font-bold text-brand-navy">{f.ten}</div>
          {f.khu.map((k) => (
            <button key={k} type="button" disabled={!ds} onClick={() => doiKhu(k)}
              className="w-full min-h-[56px] px-3 rounded-lg border border-brand-navy bg-brand-navy text-white text-left text-base font-bold flex items-center justify-between gap-2 disabled:opacity-50">
              <span>{k === 'ct' ? 'Máy CT và ngoài máy' : KHU[k].ten}</span><span className="text-sm font-semibold whitespace-nowrap">{dem(k)} thùng ›</span>
            </button>
          ))}
        </div>
        ))}
      </div>

      {!ds && <div className="text-sm text-amber-700 text-center">Đang tải danh sách máy… <button type="button" className="underline font-semibold" onClick={() => void taiDs()}>Tải lại</button></div>}

      {ds && khu && K && (() => {
        const dsMay = K.nhom ? ds.may[K.nhom] : [], xong = dsMay.filter((m) => dem(khu, m) || khong.includes(`${khu}|${m}`)).length;
        return (
          <Man ten="Danh sách máy" dau={<>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => doiKhu(null)} className={nutLui}>‹ Khu vực</button>
              <div className="min-w-0 flex-1 text-right"><div className="text-base font-bold text-brand-navy leading-tight">{K.ten}</div><div className="text-xs font-semibold text-brand-navy-soft">{K.nhom ? `Đã kiểm ${xong}/${dsMay.length} máy` : `${dem(khu)} thùng`}</div></div>
            </div>
            <div role="status" className={`h-5 truncate text-sm font-bold ${err ? 'text-red-600' : msg ? 'text-emerald-700' : 'text-brand-navy-soft'}`}>{err || msg || (K.nhom ? 'Chọn máy để quét' : 'Bấm Quét thùng')}</div>
            {K.nhom && <div className="flex gap-3 text-xs font-semibold text-brand-navy">
              {[['bg-emerald-600', 'Có thùng'], ['bg-red-600', 'Không có thùng'], ['bg-white border border-brand-navy/40', 'Chưa kiểm']].map(([c, t]) => <span key={t} className="flex items-center gap-1"><i className={`w-3 h-3 rounded-sm ${c}`} />{t}</span>)}
            </div>}</>}>
            {K.nhom && <div className="grid grid-cols-4 gap-2">
              {dsMay.map((m) => {
                const c = dem(khu, m), k = khong.includes(`${khu}|${m}`);
                return (
                  <button key={m} type="button" onClick={() => doiMay(m)} aria-label={`${m}, ${c ? `${c} thùng` : k ? 'không có thùng' : 'chưa kiểm'}`}
                    className={`h-[58px] rounded-lg border text-[15px] font-bold leading-tight ${mau(c, k)}`}>
                    {m}<span className="block text-[11px] font-semibold">{c ? `${c} thùng` : k ? 'không có' : '–'}</span>
                  </button>
                );
              })}
            </div>}
            {!K.nhom && <button type="button" onClick={() => doiMay(NGOAI)} className="w-full h-[60px] rounded-lg bg-brand-navy text-white text-base font-bold">＋ Quét thùng</button>}
            {K.nhom && K.ngoai && <button type="button" onClick={() => doiMay(NGOAI)} className={`w-full h-[52px] rounded-lg border text-[15px] font-bold ${mau(dem(khu, NGOAI), false)}`}>Ngoài máy · {dem(khu, NGOAI)} thùng</button>}
            {bang(khu)}
          </Man>
        );
      })()}

      {ds && khu && K && cho !== null && (
        <Man ten="Quét thùng" cuon={cuon} dau={<>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => doiMay(null)} className={nutLui}>‹ {K.nhom ? 'Danh sách máy' : 'Danh sách'}</button>
            <div className="min-w-0 flex-1 text-right"><div className={`${cho ? 'text-xl' : 'text-base'} font-bold text-brand-navy leading-tight`}>{cho || (K.nhom ? 'CT, ngoài máy' : K.ten)}</div><div className="text-xs font-semibold text-brand-navy-soft">{cungCho.length} thùng · {kgHien(tongKg(cungCho))} Kg</div></div>
          </div>
          <div className="flex gap-2">
            <input value={docChiThi(n.text) ? chiThiHien(docChiThi(n.text)) : n.text} onChange={(e) => { setErr(''); setMsg(''); setN({ ...n, text: e.target.value, item: '' }); }} inputMode="numeric" placeholder="Số chỉ thị" aria-label="Số chỉ thị" className={`${inp} min-w-0`} />
            <BarcodeScanButton label="📷 Quét" onScan={quet} />
          </div>
          </>}>
          <div className={`${the} p-3 space-y-2`}>
            <div className={`min-h-[60px] rounded-md border px-3 py-2 ${longDen || ngoaiKh ? 'border-red-500 bg-red-50 text-red-700' : biet ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : saeji ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50 border-gray-200 text-brand-navy-soft'}`}>
              {longDen ? <div role="alert" className="text-sm font-bold">⛔ {maHang} là long đền, đã kiểm ở kho phụ liệu. Không quét ở đây.</div>
                : biet ? <><div className="text-lg font-bold leading-tight">{biet.ma}</div>{ngoaiKh ? <div role="alert" className="text-xs font-bold">⚠ Không có trong KHSX của {cho}. {ngoaiKh.noi}</div> : <div className="text-xs truncate">{cungChiThi ? `Chỉ thị này đã có ${cungChiThi} thùng · ` : ''}{biet.ten}</div>}</>
                : saeji ? <div className="text-sm">⚠ App không có chỉ thị {chiThiHien(saeji)}. Kiểm lại số; đúng rồi thì nhập mã hàng trên phiếu.</div>
                : <div className="text-sm">{n.editId ? '✏️ Đang sửa thùng đã lưu' : `Quét mã vạch trên phiếu di chuyển. ${khu !== 'hd_may' ? K.nhac : khsx ? `So với KHSX lúc ${khsx.luc}.` : khsx === null ? 'Không có KHSX để so.' : 'Chưa tải được KHSX để so.'}`}</div>}
            </div>
            {saeji && !biet && <input value={n.item} onChange={(e) => setN({ ...n, item: e.target.value })} placeholder="Mã hàng trên phiếu" aria-label="Mã hàng" autoCapitalize="characters" className={inp} />}

            <div ref={oKg} className="flex items-end gap-2">
              <label className={`flex-1 min-w-0 text-sm font-semibold text-brand-navy ${coHang && !longDen ? '' : 'opacity-40'}`}>Kg hàng, đã trừ bì
                <OSo le disabled={!coHang || longDen} value={n.kg} onChange={(kg) => setN({ ...n, kg })} className="block w-full h-14 px-3 border-2 border-amber-400 rounded-md text-brand-navy font-bold text-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-300" />
              </label>
              <button type="button" onClick={luu} disabled={busy || !coHang || longDen} className="w-[104px] h-14 shrink-0 rounded-xl bg-brand-teal text-white text-lg font-bold disabled:opacity-50">{busy ? '…' : n.editId ? 'Lưu sửa' : 'Lưu'}</button>
            </div>
            <div role="status" className={`min-h-[40px] text-sm font-semibold ${err ? 'text-red-600' : 'text-emerald-700'}`}>{err || msg}</div>
            {!cho && <input value={n.viTri} onChange={(e) => setN({ ...n, viTri: e.target.value })} maxLength={60} placeholder="Vị trí để hàng (ví dụ: kệ A, cạnh HD-05)" aria-label="Vị trí" className={inp} />}
            <input value={n.note} onChange={(e) => setN({ ...n, note: e.target.value })} maxLength={200} placeholder="Ghi chú (nếu có)" aria-label="Ghi chú" className={inp} />
            {n.editId && <button type="button" onClick={xoaNhap} className="w-full min-h-[44px] rounded-lg border border-gray-300 text-sm font-semibold text-brand-navy">Huỷ sửa</button>}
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
      {ds && <>
        <div className="flex items-center justify-between gap-2 pt-1"><div className="text-base font-bold text-brand-navy">Danh sách đã quét</div><button type="button" disabled={busy} onClick={() => { setErr(''); void load(); }} className={nutLui}>Tải lại</button></div>
        {khuCua(boPhan).map(bang)}
      </>}
      {lichSu}
    </div>
  );
}
