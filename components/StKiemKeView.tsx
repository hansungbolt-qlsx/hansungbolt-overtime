'use client';

// KIỂM KÊ HÀNG CHỜ SORTING + PACKING + COATING (anh Hữu chốt 25/12/2026) — đi từng thùng, quét tem, sửa kg nếu lựa dở, Lưu.
// Version do app chính mở / chốt; ở đây chỉ quét. Mỗi LOT chỉ nhận 1 lần quét; LOT nằm ở 2 thùng → sửa dòng đã quét thành tổng kg (anh Hữu 28/12/2026).
import { useCallback, useEffect, useMemo, useState } from 'react';
import BarcodeScanButton from './BarcodeScanButton';
import KkLichSu from './KkLichSu';
import { OSo } from './StChung';
import { normalizeLot } from '@/lib/co-day';
import { datDangNhapDo, kiemPhien } from '@/lib/dang-nhap-do';
import { decodeStLots, lotHien, type StKk, type StDs, type StLine } from '@/lib/st-kk';

type Nhap = { editId: string | null; lotText: string; matTem: boolean; item: string; kg: string; note: string; uid: string };
/** uid = khoá của thùng đang nhập: mạng yếu bấm Lưu lại vẫn chỉ 1 dòng. */
const trong = (): Nhap => ({ editId: null, lotText: '', matTem: false, item: '', kg: '', note: '', uid: crypto.randomUUID() });
const kgHien = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const gio = (s: string) => new Date(s).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
const tongKg = (d: StLine[]) => `${kgHien(d.reduce((s, l) => s + l.kg, 0))} Kg`;
const so = (s: string) => Number(s.trim().replace(',', '.'));

const BEN = { st: { ten: 'Sorting', api: '/api/st-kk' }, pk: { ten: 'Packing', api: '/api/pk-kk' }, co: { ten: 'Coating', api: '/api/co-kk' } } as const;

export default function StKiemKeView({ ben = 'st', guiDuoc = true }: { ben?: keyof typeof BEN; guiDuoc?: boolean }) {
  const { ten, api } = BEN[ben];
  const [kk, setKk] = useState<StKk | null | undefined>(undefined);      // undefined = đang tải
  const [lines, setLines] = useState<StLine[]>([]);
  const [cat, setCat] = useState<StDs | null>(null);
  const [saiCho, setSaiCho] = useState<Map<string, string>>(new Map());      // LOT đang ở công đoạn khác → vì sao (kkSaiCho)
  const [n, setN] = useState<Nhap>(trong);
  const [khu, setKhu] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [xem, setXem] = useState<'da' | 'chua'>('da');

  const load = useCallback(async () => {
    try {
      const r = kiemPhien(await fetch(api, { cache: 'no-store' }));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setKk(j.kk); setLines((j.lines ?? []).map((l: StLine) => ({ ...l, kg: Number(l.kg) })));
    } catch (e) { setKk((k) => k ?? null); setErr((e as Error).message || 'Không tải được, thử lại'); }
  }, [api]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const kkId = kk?.id;
  const taiDs = useCallback(async () => {
    try {
      const r = await fetch(`${api}/catalog`, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const d = decodeStLots(await r.json());
      if (d.kkId !== kkId) throw new Error();
      setCat(d); setErr('');
    } catch { setErr('Chưa tải được danh sách LOT'); }
  }, [kkId, api]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (kkId) void taiDs(); }, [kkId, taiDs]);

  const taiSaiCho = useCallback(async () => {
    try {
      const r = await fetch(`${api}/sai-cho`, { cache: 'no-store' });
      if (r.ok) setSaiCho(new Map((await r.json()).lots));
    } catch { /* mất mạng: giữ danh sách cũ */ }
  }, [api]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (kkId) void taiSaiCho(); }, [kkId, taiSaiCho]);

  const key = n.matTem ? '' : normalizeLot(n.lotText);
  const du = key.length === 10;
  const lot = du ? cat?.lots.get(key) : undefined;
  // mã không có công đoạn Sorting → không nhận, báo ngay khi quét. Dòng đã lưu trước đó vẫn sửa / xoá được
  const maQuet = (n.matTem ? n.item : lot?.item ?? (du ? n.item : '')).trim().toUpperCase();
  const camMa = !n.editId && !!cat?.khongLua.has(maQuet);
  // LOT đang ở công đoạn khác → không nhận. LOT lựa / Coating một phần vẫn có trong danh sách chờ (lot.cho) nên vẫn quét được
  const vi = !camMa && !n.editId && du && !lot?.cho ? saiCho.get(key) : undefined;
  const cam = camMa || !!vi;
  const dangO = vi === 'pk' ? 'Packing' : vi === 'st' ? 'Sorting' : 'Coating';
  const trung = du && !n.editId ? lines.filter((l) => l.lot_no === key) : [];
  const hoiTrung = !cam && trung.length > 0;
  const dangDo = !n.editId && !!(n.lotText || n.matTem);
  useEffect(() => { datDangNhapDo('st-kiem-ke', dangDo || !!n.editId); return () => datDangNhapDo('st-kiem-ke', false); }, [dangDo, n.editId]);

  function nhapLot(text: string) {
    const k = normalizeLot(text);
    const l = k.length === 10 ? cat?.lots.get(k) : undefined;
    if (saiCho.has(k)) void taiSaiCho();          // LOT có thể vừa đổi công đoạn → hỏi lại máy chủ
    const daCo = lines.some((x) => x.lot_no === k);
    setMsg(''); setErr('');
    setN({ ...trong(), lotText: text, kg: l && l.kg > 0 && !daCo ? String(l.kg) : '' });
  }

  async function goi(url: string, method: string, body?: unknown) {
    const r = kiemPhien(await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Chưa lưu được, thử lại');
    return j;
  }
  async function lam(viec: () => Promise<string>) {
    setBusy(true); setErr(''); setMsg('');
    try { setMsg(await viec()); } catch (e) { setErr((e as Error).message); }
    await load(); setBusy(false);
  }

  function luu() {
    if (!kk) return;
    const kg = so(n.kg);
    if (cam) return setErr(vi ? `LOT ${lotHien(key)} đang chờ ${dangO}, không lưu ở đây` : `Mã ${maQuet} không có công đoạn Sorting, không lưu ở đây`);
    if (!n.matTem && !du) return setErr('Số LOT phải đủ 10 số');
    if ((n.matTem || (!n.editId && cat && !lot)) && !n.item.trim()) return setErr('Chưa nhập mã hàng');
    if (ben === 'co' && !n.editId && cat && !lot && !cat.codes.some((c) => c.toUpperCase() === maQuet)) return setErr(`Mã ${maQuet} không có công đoạn Coating, không lưu ở đây`);
    if (!Number.isFinite(kg) || kg <= 0) return setErr('Trọng lượng phải lớn hơn 0');
    const tong = kg + trung.reduce((s, l) => s + l.kg, 0);
    if (lot && lot.kg > 0 && tong > lot.kg + 0.001 && !confirm(`Tổng ${kgHien(tong)} Kg lớn hơn kg của LOT (${kgHien(lot.kg)} Kg). Vẫn lưu?`)) return;
    const line = { lot_no: n.matTem ? null : key, item_code: n.matTem ? n.item : lot?.item ?? (n.item || null), kg, khu_vuc: khu, note: n.note };
    void lam(async () => {
      if (n.editId) await goi(`${api}/lines/${n.editId}`, 'PATCH', { line });
      else await goi(`${api}/lines`, 'POST', { id: n.uid, kk_id: kk.id, line });
      setN(trong());
      return `✓ ${n.editId ? 'Đã sửa' : 'Đã lưu'} ${n.matTem ? n.item.toUpperCase() : lotHien(key)} · ${kgHien(kg)} Kg`;
    });
  }
  function sua(l: StLine) {
    setErr(''); setMsg('');
    setN({ editId: l.id, lotText: l.lot_no ?? '', matTem: !l.lot_no, item: l.item_code ?? '', kg: String(l.kg), note: l.note ?? '', uid: '' });
    setKhu(l.khu_vuc ?? '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function xoa(l: StLine) {
    if (!confirm(`Xoá dòng ${lotHien(l.lot_no)} · ${l.item_code ?? ''} · ${kgHien(l.kg)} Kg?`)) return;
    void lam(async () => { await goi(`${api}/lines/${l.id}`, 'DELETE'); if (n.editId === l.id) setN(trong()); return 'Đã xoá dòng'; });
  }

  const daQuet = useMemo(() => new Set(lines.map((l) => l.lot_no).filter(Boolean)), [lines]);
  const canKiem = useMemo(() => [...(cat?.lots.values() ?? [])].filter((l) => l.cho), [cat]);
  const chua = useMemo(() => canKiem.filter((l) => !daQuet.has(l.lot)).sort((a, b) => a.item.localeCompare(b.item) || a.lot.localeCompare(b.lot)), [canKiem, daQuet]);

  function gui() {
    if (!kk || !confirm(`Gửi kiểm kê Ver ${kk.so_ver}: ${lines.length} thùng?${chua.length ? `\n\nCòn ${chua.length} LOT trong danh sách chờ CHƯA quét. Khi chốt, các LOT này sẽ rời hàng chờ.` : ''}`)) return;
    void lam(async () => { const j = await goi(api, 'POST', { kk_id: kk.id }); return `✓ Đã gửi ${j.n} thùng sang app chính`; });
  }

  const inp = 'w-full h-12 px-3 border border-gray-300 rounded-md text-base text-brand-navy bg-white focus:outline-none focus:ring-2 focus:ring-brand-teal';
  const the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';

  const lichSu = (
    <KkLichSu<StKk, StLine> api={api} vat="thùng" tieuDe={`Kiểm kê hàng chờ ${ten}`} tong={tongKg} gui={(v) => ({ at: v.sent_at, by: v.sent_by_name })}
      nhom={(d) => [{ ten: 'Đã quét', tong: tongKg(d), dong: d.map((l) => ({ id: l.id, ten: `${lotHien(l.lot_no)}${l.thung > 1 ? ` · thùng ${l.thung}` : ''}`, luong: `${kgHien(l.kg)} Kg`,
        phu: [l.item_code, gio(l.created_at), l.created_by_name, l.khu_vuc, l.note].filter(Boolean).join(' · ') })) }]} />
  );

  if (kk === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!kk) {
    return (
      <div className={`${the} p-5 text-center space-y-3`}>
        <div className="text-base font-bold text-brand-navy">Chưa mở kiểm kê</div>
        <p className="text-sm text-brand-navy-soft">App chính mở version kiểm kê thì ở đây mới quét được.</p>
        {err && <div className="text-sm text-red-600">{err}</div>}
        {msg && <div className="text-sm text-emerald-700">{msg}</div>}
        <button type="button" onClick={() => { setErr(''); void load(); }} className="px-5 py-2.5 rounded-xl border border-brand-teal text-brand-teal font-semibold">Tải lại</button>
        {lichSu}
      </div>
    );
  }
  const khoaKg = cam || !n.editId && !(n.matTem || (du && !hoiTrung));

  return (
    <div className="space-y-3">
      <div className={`${the} p-3 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-brand-navy">Kiểm kê hàng chờ {ten}</div>
          <div className="text-sm font-bold text-white bg-brand-navy rounded-md px-2 py-1 whitespace-nowrap">Ver {kk.so_ver} · {kk.ngay.split('-').reverse().join('/')}</div>
        </div>
        <div className={`text-xs border rounded-md px-3 py-2 ${kk.sent_at ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-amber-50 border-amber-300 text-amber-800'}`}>
          {kk.sent_at ? '✅ Đã gửi app chính, chờ chốt. Quét thêm hoặc sửa thì phải gửi lại.' : '📝 Đang quét, chưa gửi app chính'}
        </div>

        <div className="text-xs font-semibold text-brand-navy">{n.editId ? '✏️ Sửa dòng' : '➕ Quét thùng'}</div>
        {!n.matTem ? (
          <div className="flex gap-2">
            <input value={n.lotText} disabled={!!n.editId} onChange={(e) => nhapLot(e.target.value)} inputMode="numeric" placeholder="Quét tem hoặc gõ 10 số LOT" className={`${inp} min-w-0 disabled:bg-gray-100`} />
            {!n.editId && <BarcodeScanButton label="📷 Quét" onScan={nhapLot} />}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-amber-700">Thùng mất tem: nhập mã hàng. App chính sẽ cấp số LOT mới khi chốt.</div>
            <input value={n.item} onChange={(e) => setN({ ...n, item: e.target.value })} list="st-kk-ma" placeholder="Mã hàng" autoCapitalize="characters" className={inp} />
            <datalist id="st-kk-ma">{(cat?.codes ?? []).map((c) => <option key={c} value={c} />)}</datalist>
          </div>
        )}
        {!n.editId && (
          <button type="button" onClick={() => { setErr(''); setMsg(''); setN(n.matTem ? trong() : { ...trong(), matTem: true }); }} className="text-xs text-brand-teal font-semibold underline">
            {n.matTem ? 'Quay lại quét tem' : 'Thùng không có tem'}
          </button>
        )}
        {!cat && <div className="text-xs text-amber-700">Đang tải danh sách LOT… <button type="button" className="underline font-semibold" onClick={() => void taiDs()}>Tải lại</button></div>}

        {cam && (
          <div role="alert" className="rounded-md border-2 border-red-500 bg-red-50 px-3 py-3 space-y-2 text-red-700">
            {vi ? (<>
              <div className="text-base font-bold">⛔ Không nhận: LOT {lotHien(key)} đang chờ {dangO}</div>
              <div className="text-sm">{[maQuet, { co1: 'đã lựa xong lần 1, chưa Coating', co0: 'chưa Coating', st: 'đã Coating', pk: ben === 'st' ? 'đã lựa xong' : 'đã Coating' }[vi]].filter(Boolean).join(' · ')}. {
                vi === 'pk' && ben === 'st' ? 'Nếu còn hàng chưa lựa: sửa phiếu Sorting, bỏ tích Hoàn thành, rồi quét lại ở đây.'
                : vi !== 'pk' && vi !== 'st' ? 'Nếu thùng này đã Coating: báo tổ Coating quét LOT trên app tăng ca, rồi quét lại ở đây.'
                : 'Nếu còn hàng chưa Coating: báo QLSX kiểm lại số kg phiếu Coating.'}</div>
            </>) : (<>
              <div className="text-base font-bold">⛔ Không nhận: mã {maQuet} không có công đoạn Sorting</div>
              <div className="text-sm">{du ? `LOT ${lotHien(key)} chưa được lưu. ` : ''}Thùng chờ đóng gói thì quét ở kiểm kê Packing.</div>
            </>)}
            <button type="button" onClick={() => setN(trong())} className="w-full min-h-[44px] rounded-lg border border-red-400 bg-white text-sm font-bold">Bỏ qua, quét thùng khác</button>
          </div>
        )}
        {du && cat && !(cam && lot) && (lot ? (
          <div className={`text-sm rounded-md border px-3 py-2 ${lot.cho ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
            <div className="font-bold">{lotHien(key)} · {lot.item}</div>
            <div className="text-xs">{lot.name} · {kgHien(lot.kg)} Kg</div>
            <div className="text-xs font-semibold mt-0.5">{lot.cho ? '✓ Có trong danh sách chờ' : lot.ben_st ? '⚠ App đang để ở hàng chờ Sorting, vẫn lưu để chuyển sang Packing' : '⚠ Không có trong danh sách chờ, vẫn lưu để bổ sung'}</div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-sm rounded-md border bg-amber-50 border-amber-300 text-amber-900 px-3 py-2">⚠ App không có LOT {lotHien(key)}. Kiểm lại số trên tem; đúng rồi thì nhập kg và lưu.</div>
            <input value={n.item} onChange={(e) => setN({ ...n, item: e.target.value })} placeholder="Mã hàng ghi trên tem" autoCapitalize="characters" className={inp} />
          </div>
        ))}

        {hoiTrung && (
          <div role="alert" className="rounded-md border-2 border-red-500 bg-red-50 px-3 py-3 space-y-2 text-red-700">
            <div className="text-base font-bold">⛔ Quét trùng: LOT {lotHien(key)} đã quét {trung.map((l) => `${kgHien(l.kg)} Kg`).join(' + ')}</div>
            <div className="text-sm">Không lưu thêm. LOT nằm ở 2 thùng thì sửa dòng đã quét thành tổng kg của các thùng.</div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setN(trong())} className="min-h-[44px] rounded-lg border border-red-400 bg-white text-sm font-bold">Bỏ qua, quét thùng khác</button>
              <button type="button" onClick={() => sua(trung[0])} className="min-h-[44px] rounded-lg bg-brand-navy text-white text-sm font-bold">Sửa kg dòng đã quét</button>
            </div>
          </div>
        )}

          <div className="grid grid-cols-2 gap-2">
            <label className={`text-xs text-brand-navy ${khoaKg ? 'opacity-40' : ''}`}>Kg thực tế
              <OSo le disabled={khoaKg} value={n.kg} onChange={(kg) => setN({ ...n, kg })} className="w-full h-12 px-3 border-2 border-amber-400 rounded-md text-brand-navy font-bold text-base bg-white focus:outline-none focus:ring-2 focus:ring-amber-300" />
            </label>
            <label className="text-xs text-brand-navy">Khu vực (nếu có)
              <input value={khu} onChange={(e) => setKhu(e.target.value)} maxLength={60} className={inp} />
            </label>
          </div>
          <input disabled={khoaKg} value={n.note} onChange={(e) => setN({ ...n, note: e.target.value })} maxLength={200} placeholder="Ghi chú" className={`${inp} ${khoaKg ? 'opacity-40' : ''}`} />
        {err && <div className="text-sm font-semibold text-red-600">{err}</div>}
        {msg && <div className="text-sm font-semibold text-emerald-700">{msg}</div>}
        <div className="flex gap-2">
          <button type="button" onClick={luu} disabled={busy || khoaKg} className="flex-1 min-h-[48px] rounded-xl bg-brand-teal text-white font-bold disabled:opacity-50">{n.editId ? 'Lưu sửa' : 'Lưu thùng này'}</button>
          {(n.editId || n.matTem) && <button type="button" onClick={() => setN(trong())} className="px-4 rounded-xl border border-gray-300 text-brand-navy">Huỷ</button>}
        </div>
      </div>

      <div className={the}>
        <div className="grid grid-cols-2 gap-1.5 p-2 border-b border-brand-surface-alt">
          {([['da', `Đã quét ${lines.length} thùng`], ['chua', `Chưa quét ${cat ? chua.length : '…'} LOT`]] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => setXem(k)} aria-pressed={xem === k}
              className={`min-h-[44px] rounded-lg text-sm font-bold border ${xem === k ? 'bg-brand-navy text-white border-brand-navy' : 'bg-white text-brand-navy border-brand-navy/30'}`}>{t}</button>
          ))}
        </div>
        <div className="divide-y divide-brand-surface-alt">
          {xem === 'da' && [...lines].reverse().map((l) => (
            <div key={l.id} className="px-4 py-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-brand-navy">{lotHien(l.lot_no)}{l.thung > 1 && ` · thùng ${l.thung}`}</div>
                <div className="font-bold text-[#ea580c] whitespace-nowrap">{kgHien(l.kg)} Kg</div>
              </div>
              <div className="text-xs text-brand-navy-soft">{[l.item_code, l.khu_vuc, l.note].filter(Boolean).join(' · ')}{l.lot_no && cat && !cat.lots.get(l.lot_no)?.cho && <span className="text-amber-700 font-semibold"> · ngoài danh sách chờ</span>}</div>
              <div className="flex gap-6 mt-1">
                <button type="button" onClick={() => sua(l)} disabled={busy} className="py-1 text-xs text-brand-teal font-semibold">Sửa</button>
                <button type="button" onClick={() => xoa(l)} disabled={busy} className="py-1 text-xs text-red-600 font-semibold">Xoá</button>
              </div>
            </div>
          ))}
          {xem === 'da' && !lines.length && <p className="p-5 text-sm text-brand-navy-soft text-center">Chưa quét thùng nào.</p>}
          {xem === 'chua' && chua.length > 0 && <p className="px-4 py-2.5 text-xs text-amber-800 bg-amber-50">LOT chưa quét sẽ rời hàng chờ khi app chính chốt. Thùng còn thật thì quét để giữ lại.</p>}
          {xem === 'chua' && chua.map((l) => (
            <div key={l.lot} className="px-4 py-2 text-sm flex items-center justify-between gap-2">
              <div><b className="text-brand-navy">{lotHien(l.lot)}</b> <span className="text-xs text-brand-navy-soft">{l.item}</span></div>
              <div className="whitespace-nowrap text-brand-navy">{kgHien(l.kg)} Kg</div>
            </div>
          ))}
          {xem === 'chua' && cat && !chua.length && <p className="p-5 text-sm text-emerald-700 text-center">Đã quét đủ danh sách chờ.</p>}
        </div>
        {lines.length > 0 && (
          <div className="p-4 border-t border-brand-surface-alt">
            {!guiDuoc ? <p className="text-sm text-brand-navy-soft text-center">{kk.sent_at ? '✅ Tổ trưởng đã gửi app chính' : 'Quét xong thì báo tổ trưởng xem lại và gửi app chính.'}</p> :
            <button type="button" onClick={gui} disabled={busy || !cat || !!kk.sent_at || dangDo || !!n.editId} className="w-full min-h-[48px] rounded-xl bg-[#ea580c] text-white font-bold disabled:opacity-50">
              {kk.sent_at ? '✅ Đã gửi app chính' : '📤 Gửi kiểm kê sang app chính'}
            </button>}
          </div>
        )}
      </div>
      {lichSu}
    </div>
  );
}
