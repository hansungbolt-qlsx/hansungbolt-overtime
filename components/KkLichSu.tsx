'use client';

// CÁC VER KIỂM KÊ TRƯỚC (anh Hữu 30/12/2026) — nhân viên xem lại ver app chính đã đóng / chốt. Chỉ xem: ở đây không có nút sửa, xoá, gửi.
// Dùng chung cho 3 màn kiểm kê; mỗi màn đưa cách chia nhóm và ghi dòng của mình qua `nhom`.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { kiemPhien } from '@/lib/dang-nhap-do';

export type DongXem = { id: string; ten: string; luong: string; phu: string };
export type NhomXem = { ten: string; tong: string; dong: DongXem[] };
type Ver = { id: number; so_ver: number; ngay: string; updated_at: string; n: number; ghi_chu?: string | null };
type Props<V, L> = {
  api: string; vat: string; tieuDe: string;
  /** Ver này ai gửi, lúc nào (HD-RL: phần của bộ phận đang xem). */
  gui: (v: V) => { at: string | null; by: string | null };
  nhom: (lines: L[]) => NhomXem[]; tong: (lines: L[]) => string;
  /** Gọi khi mở, để màn cha tải thêm thứ cần (tên mã). */
  khiMo?: () => void;
};

const luc = (s: string) => {
  const d = new Date(s), z = { timeZone: 'Asia/Ho_Chi_Minh' } as const;
  return `${d.toLocaleTimeString('en-GB', { ...z, hour: '2-digit', minute: '2-digit' })} ${d.toLocaleDateString('en-GB', { ...z, day: '2-digit', month: '2-digit' })}`;
};
const ngay = (s: string) => s.split('-').reverse().join('/');
const nutLui = 'min-h-[44px] px-3 shrink-0 rounded-lg border border-brand-navy/30 bg-white text-sm font-bold text-brand-navy whitespace-nowrap';

/** Ghi chú admin ghi ở app chính: chính thức = xanh, test = vàng. */
function GhiChu({ v }: { v?: string | null }) {
  if (!v) return null;
  const t = v.toLowerCase();
  const mau = /test|thử|diễn tập/.test(t) ? 'bg-yellow-100 border-yellow-400 text-yellow-900' : t.includes('chính thức') ? 'bg-emerald-100 border-emerald-400 text-emerald-900' : 'bg-slate-100 border-slate-300 text-brand-navy';
  return <span className={`inline-block max-w-full rounded border px-2 py-0.5 text-xs font-bold break-words ${mau}`}>{v}</span>;
}

export default function KkLichSu<V, L>({ api, vat, tieuDe, gui, nhom, tong, khiMo }: Props<V, L>) {
  const [mo, setMo] = useState(false);
  const [vers, setVers] = useState<(Ver & V)[] | null>(null);
  const [ver, setVer] = useState<(Ver & V) | null>(null);
  const [lines, setLines] = useState<L[] | null>(null);
  const [tim, setTim] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!mo) return;
    const cu = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = cu; };
  }, [mo]);

  async function lay(xem: string) {
    const r = kiemPhien(await fetch(`${api}${api.includes('?') ? '&' : '?'}xem=${xem}`, { cache: 'no-store' }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Không tải được, thử lại');
    return j;
  }
  const baoLoi = (e: unknown) => setErr((e as Error).message === 'Failed to fetch' ? 'Mất mạng, thử lại' : (e as Error).message);
  async function taiDs() {
    setErr(''); setVers(null);
    try { setVers((await lay('ds')).vers); } catch (e) { baoLoi(e); }
  }
  async function xemVer(v: Ver & V) {
    setErr(''); setTim(''); setLines(null); setVer(v);
    try {
      const j = await lay(String(v.id));
      const so = (x: unknown) => (x === null || x === undefined ? null : Number(x));
      setLines(j.lines.map((l: { kg?: unknown; ea?: unknown }) => ({ ...l, kg: so(l.kg), ea: so(l.ea) })));
    } catch (e) { baoLoi(e); }
  }

  const g = ver && gui(ver), chu = tim.trim().toLowerCase();
  const ds = lines ? nhom(lines).map((x) => ({ ...x, co: x.dong.map((d, i) => ({ d, i })).filter(({ d }) => !chu || `${d.ten} ${d.phu}`.toLowerCase().replace(/-/g, '').includes(chu.replace(/-/g, ''))) })) : [];
  const thay = ds.reduce((s, x) => s + x.co.length, 0);

  return (
    <>
      <button type="button" onClick={() => { setMo(true); setVer(null); khiMo?.(); void taiDs(); }} className="w-full min-h-[48px] rounded-xl border border-brand-navy/30 bg-white text-sm font-bold text-brand-navy">🕘 Xem các ver trước</button>
      {mo && createPortal(
        <div role="dialog" aria-label="Các ver trước" className="fixed inset-0 z-50 bg-slate-100 flex flex-col">
          <div className="shrink-0 bg-white border-b border-gray-300"><div className="max-w-md mx-auto px-3 py-2 space-y-2">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => { setErr(''); if (ver) { setVer(null); if (!vers) void taiDs(); } else setMo(false); }} className={nutLui}>‹ {ver ? 'Các ver' : 'Đóng'}</button>
              <div className="min-w-0 flex-1 text-right">
                <div className="text-base font-bold text-brand-navy leading-tight">{ver ? `Ver ${ver.so_ver} · ${ngay(ver.ngay)}` : 'Các ver trước'}</div>
                {ver && <GhiChu v={ver.ghi_chu} />}
                <div className="text-xs font-semibold text-brand-navy-soft">{ver ? (lines ? `${lines.length} ${vat} · ${tong(lines)}` : '…') : tieuDe}</div>
              </div>
            </div>
            {ver && <>
              <div className="text-xs font-semibold border rounded-md px-3 py-2 bg-slate-100 border-slate-300 text-brand-navy">🔒 App chính đã đóng ver này lúc {luc(ver.updated_at)}. Chỉ xem, không sửa được.{g?.at ? ` ${g.by ?? ''} gửi lúc ${luc(g.at)}.` : ' Chưa bấm Gửi.'}</div>
              {!!lines?.length && <input value={tim} onChange={(e) => setTim(e.target.value)} autoComplete="off" placeholder="Tìm mã, số trên phiếu, máy" aria-label="Tìm trong ver" className="w-full h-11 px-3 border border-gray-300 rounded-md text-base text-brand-navy bg-white focus:outline-none focus:ring-2 focus:ring-brand-teal" />}
            </>}
          </div></div>
          <div key={ver?.id ?? 0} className="flex-1 min-h-0 overflow-y-auto overscroll-contain"><div className="max-w-md mx-auto p-3 pb-10 space-y-2">
            {err ? (
              <div className="py-6 text-center space-y-3"><div role="alert" className="text-sm font-semibold text-red-600">{err}</div><button type="button" onClick={() => void (ver ? xemVer(ver) : taiDs())} className={nutLui}>Tải lại</button></div>
            ) : !(ver ? lines : vers) ? <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>
            : !ver ? <>
              {vers!.map((v) => (
                <button key={v.id} type="button" onClick={() => void xemVer(v)} className="w-full min-h-[60px] px-3 py-2 rounded-xl border border-brand-surface-alt bg-white shadow-sm text-left flex items-center justify-between gap-2">
                  <span className="min-w-0"><span className="block text-base font-bold text-brand-navy">Ver {v.so_ver} · {ngay(v.ngay)}</span><GhiChu v={v.ghi_chu} /><span className="block text-xs text-brand-navy-soft">🔒 Đóng lúc {luc(v.updated_at)}{gui(v).at ? '' : ' · chưa bấm Gửi'}</span></span>
                  <span className="shrink-0 text-sm font-bold text-brand-navy">{v.n} {vat} ›</span>
                </button>
              ))}
              {!vers!.length && <p className="text-sm text-brand-navy-soft text-center py-6">Chưa có ver nào đã đóng.</p>}
            </> : <>
              {!lines!.length && <p className="text-sm text-brand-navy-soft text-center py-6">Ver này không có {vat} nào.</p>}
              {!!lines!.length && !thay && <p className="text-sm text-brand-navy-soft text-center py-6">Không có dòng nào khớp.</p>}
              {ds.filter((x) => x.co.length).map((x) => (
                <section key={x.ten} aria-label={x.ten} className="bg-white rounded-xl shadow-sm border border-brand-surface-alt overflow-hidden">
                  <div className="px-3 py-2 bg-slate-200 flex justify-between gap-2 text-sm font-bold text-brand-navy"><span>{x.ten}</span><span className="whitespace-nowrap">{chu ? `${x.co.length}/${x.dong.length} ${vat}` : `${x.dong.length} ${vat} · ${x.tong}`}</span></div>
                  <div className="divide-y divide-gray-200">
                    {x.co.map(({ d, i }) => (
                      <div key={d.id} className="px-3 py-2">
                        <div className="flex justify-between gap-2 text-sm font-bold text-brand-navy"><span className="min-w-0 break-words">{i + 1}. {d.ten}</span><span className="text-[#ea580c] whitespace-nowrap">{d.luong}</span></div>
                        <div className="text-xs text-brand-navy-soft break-words">{d.phu}</div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </>}
          </div></div>
        </div>, document.body)}
    </>
  );
}
