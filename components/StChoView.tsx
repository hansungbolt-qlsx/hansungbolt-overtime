'use client';

// HÀNG CHỜ SORTING / PACKING (anh Hữu 26/12/2026) / COATING (28/12/2026) trên điện thoại — chỉ để xem, đúng số với các trang cùng tên ở app chính.
// Gom theo mã hàng, chạm vào mã thì hiện từng LOT. LOT cũ nhất đứng trước. Sorting tính từ tệp lot + dong, Packing app chính tính sẵn (dong.pk).
import { useMemo, useState } from 'react';
import { ChuaCoDanhSach, MatNhip } from './StChung';
import { useStNhap } from './useStNhap';
import { useCoCho } from './useCoCho';
import { lotHien } from '@/lib/st-kk';
import { choPacking, choSorting, gomCho, type LotCho } from '@/lib/st-nhap';

const nf = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const ngayVn = (s: string) => s.split('-').reverse().join('/');
const the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';

const TEN = { st: 'Sorting', pk: 'Packing', co: 'Coating' } as const;
type Ben = keyof typeof TEN;

export default function StChoView({ ben }: { ben: Ben }) {
  return ben === 'co' ? <ChoCoating /> : <ChoStPk ben={ben} />;
}

function ChoStPk({ ben }: { ben: 'st' | 'pk' }) {
  const { dl, nhip, bayGio, err, load } = useStNhap();
  const lots = useMemo(() => (dl ? (ben === 'pk' ? choPacking(dl) : choSorting(dl)) : null), [dl, ben]);
  return <BangCho ben={ben} coDl={!!dl} lots={lots} nhip={nhip} bayGio={bayGio} err={err} load={load} />;
}

function ChoCoating() {
  return <BangCho ben="co" {...useCoCho()} />;
}

type Bang = { ben: Ben; coDl: boolean; lots: LotCho[] | null; nhip: string | null | undefined; bayGio: number; err: string; load: () => Promise<void> };
function BangCho({ ben, coDl, lots, nhip, bayGio, err, load }: Bang) {
  const [tim, setTim] = useState('');
  const [mo, setMo] = useState<string | null>(null);
  const nhomMa = useMemo(() => gomCho(lots ?? [], tim), [lots, tim]);

  if (nhip === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!coDl) return <ChuaCoDanhSach err={err} load={load} />;
  if (!lots) return (
    <div className={`${the} p-5 text-center space-y-3`}>
      <div className="text-base font-bold text-brand-navy">Chưa có danh sách hàng chờ {TEN[ben]}</div>
      <p className="text-sm text-brand-navy-soft">App chính chưa đọc được {ben === 'co' ? 'phiếu xi mạ' : 'tem đóng gói'} ERP, thử lại sau.</p>
      <button type="button" onClick={() => void load()} className="px-5 py-2.5 rounded-xl border border-brand-teal text-brand-teal font-semibold">Tải lại</button>
    </div>
  );
  const soLot = nhomMa.reduce((n, g) => n + g.lots.length, 0), kg = nhomMa.reduce((n, g) => n + g.kg, 0);
  return (
    <div className="space-y-3">
      <MatNhip nhip={nhip} bayGio={bayGio} />
      {err && <div className="text-sm font-semibold text-red-600">{err}</div>}
      <div className={`${the} p-3 space-y-2`}>
        <div className="text-sm font-bold text-brand-navy">Hàng chờ {TEN[ben]}</div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {([['Mã hàng', nf(nhomMa.length)], ['Số LOT', nf(soLot)], ['Còn chờ (Kg)', nf(kg)]] as const).map(([a, b]) => (
            <div key={a} className="rounded-lg bg-slate-50 py-2"><div className="text-xs text-brand-navy-soft">{a}</div><div className="text-lg font-bold text-brand-navy">{b}</div></div>
          ))}
        </div>
        <input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm mã hàng, tên, LOT, chỉ thị" autoComplete="off"
          className="w-full min-h-[44px] px-3 rounded-lg border border-gray-300 text-base text-brand-navy" />
      </div>
      <div className={`${the} overflow-hidden`}>
        {!nhomMa.length && <p className="p-5 text-sm text-center text-brand-navy-soft">{tim ? 'Không tìm thấy.' : 'Không có hàng chờ.'}</p>}
        {nhomMa.map((g) => {
          const hien = mo === g.khoa || nhomMa.length === 1;
          return (
            <div key={g.khoa} className="border-b border-brand-surface-alt last:border-b-0">
              <button type="button" aria-expanded={hien} onClick={() => setMo(mo === g.khoa ? null : g.khoa)} className={`w-full px-3 py-2.5 flex items-start justify-between gap-2 text-left ${hien ? 'bg-slate-50' : ''}`}>
                <span className="min-w-0">
                  <span className="block font-bold text-brand-navy break-all">{g.ma}{ben === 'st' && g.lan > 1 && <span className="ml-1.5 px-1.5 rounded bg-orange-100 text-orange-700 text-xs">lần {g.lan}</span>}</span>
                  <span className="block text-xs text-brand-navy-soft">{[g.ten, g.nhom && `nhóm ${g.nhom}`].filter(Boolean).join(' · ')}</span>
                  <span className="block text-xs text-brand-navy-soft">Cũ nhất {ngayVn(g.lots[0].ngay)}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold text-brand-navy">{nf(g.kg)} Kg</span>
                  <span className="block text-xs text-brand-navy-soft">{g.lots.length} LOT {hien ? '▴' : '▾'}</span>
                </span>
              </button>
              {hien && g.lots.map((x) => (
                <div key={x.lot} className="px-3 py-2 border-t border-brand-surface-alt flex items-start justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-blue-700">{lotHien(x.lot)}</div>
                    <div className="text-xs text-blue-700">{[`${ben === 'pk' ? 'từ' : 'về'} ${ngayVn(x.ngay)}`, x.nguon, x.saeji && `chỉ thị ${x.saeji}`].filter(Boolean).join(' · ')}</div>
                    {x.daLam && <div className="text-xs font-semibold text-orange-700">{x.daLam}</div>}
                  </div>
                  <div className="shrink-0 text-right"><div className="font-bold text-blue-700">{nf(x.kg, 1)} Kg</div><div className="text-xs text-blue-700">{nf(x.ea)} EA</div></div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
