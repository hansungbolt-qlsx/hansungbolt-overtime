'use client';

// Khung dùng chung của các màn Sorting trên điện thoại (Nhập sản lượng · Hàng cong).
import { useLayoutEffect, useRef, useState } from 'react';
import { toTitleCase } from '@/lib/format';
import { gioDung, goGio, soEa } from '@/lib/st-nhap';
import type { OpSt } from './useStNhap';

const the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';

export function ChuaCoDanhSach({ err, load }: { err: string; load: () => Promise<void> }) {
  return (
    <div className={`${the} p-5 text-center space-y-3`}>
      <div className="text-base font-bold text-brand-navy">Chưa có danh sách LOT</div>
      <p className="text-sm text-brand-navy-soft">App chính gửi danh sách LOT sang thì ở đây mới nhập được.</p>
      {err && <div className="text-sm text-red-600">{err}</div>}
      <button type="button" onClick={() => void load()} className="px-5 py-2.5 rounded-xl border border-brand-teal text-brand-teal font-semibold">Tải lại</button>
    </div>
  );
}

export function MatNhip({ nhip, bayGio }: { nhip: string | null | undefined; bayGio: number }) {
  if (nhip && bayGio - Date.parse(nhip) <= 15 * 60_000) return null;
  return (
    <div className="text-xs border rounded-md px-3 py-2 bg-amber-50 border-amber-300 text-amber-800">App chính đang tắt hoặc mất mạng{nhip ? ` từ ${new Date(nhip).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : ''}. Vẫn nhập và lưu được, app chính chạy lại sẽ tự nhận.</div>
  );
}

type Khung<T extends OpSt> = { ops: T[]; moTa: (c: T) => string; bo: (c: OpSt) => void; busy: boolean };

export function KhungTuChoi<T extends OpSt>({ ops, moTa, suaLai, bo, busy }: Khung<T> & { suaLai: (c: T) => void }) {
  if (!ops.length) return null;
  return (
    <div className="rounded-xl border-2 border-red-400 bg-red-50 p-3 space-y-2">
      <div className="text-sm font-bold text-red-700">App chính từ chối {ops.length} phiếu, cần sửa lại</div>
      {ops.map((c) => (
        <div key={c.id} className="bg-white rounded-lg border border-red-200 px-3 py-2 text-sm">
          <div className="font-bold text-brand-navy">{moTa(c)}</div>
          <div className="text-red-700">{c.loi}</div>
          <div className="flex gap-6 mt-1">
            {c.viec !== 'xoa' && <button type="button" onClick={() => suaLai(c)} disabled={busy} className="py-1 text-sm text-brand-teal font-semibold">Sửa lại</button>}
            <button type="button" onClick={() => bo(c)} disabled={busy} className="py-1 text-sm text-red-600 font-semibold">Bỏ</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function KhungCho<T extends OpSt>({ ops, moTa, bo, busy }: Khung<T>) {
  if (!ops.length) return null;
  return (
    <div className={`${the} p-3 space-y-1.5`}>
      <div className="text-sm font-bold text-amber-800">⏳ Đang chờ app chính nhận ({ops.length})</div>
      {ops.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-2 text-sm border-t border-brand-surface-alt pt-1.5">
          <div className="min-w-0 text-brand-navy">{moTa(c)}</div>
          {c.status === 'cho' && <button type="button" onClick={() => bo(c)} disabled={busy} className="py-1 px-2 text-xs text-red-600 font-semibold">Huỷ</button>}
        </div>
      ))}
    </div>
  );
}

/** Người vận hành: mặc định chủ tài khoản, đổi được sang người cùng bộ phận (mượn điện thoại). value null = chủ tài khoản. */
export function ChonNguoi({ value, onChange, toi, nguoi, className, inp }: { value: string | null; onChange: (v: string) => void; toi: string; nguoi: string[]; className: string; inp: string }) {
  const ds = [...new Set([toi, ...nguoi, value ?? ''].map((x) => x.trim()).filter(Boolean))];
  return (
    <label className={className}>Người vận hành
      <select value={value ?? toi} onChange={(e) => onChange(e.target.value)} className={`${inp} truncate`}>
        {value === '' && <option value="">— chưa ghi —</option>}
        {ds.map((x) => <option key={x} value={x}>{toTitleCase(x)}</option>)}
      </select></label>
  );
}

const moBoChon = (e: React.MouseEvent<HTMLInputElement>) => { if (window.matchMedia?.('(pointer: fine)').matches) try { e.currentTarget.showPicker(); } catch { /* trình duyệt cũ */ } };

/** macDinh = giờ sẽ lấy nếu để trống (hiện sẵn trong ô, chữ xanh). */
/** Ô giờ: gõ thẳng (1530 → 15:30) hoặc chạm hình đồng hồ để chọn như cũ (anh Hữu 28/12/2026). Gõ dở / sai thì viền đỏ, kiemGio chặn lưu. */
function OGio({ nhan, value, onChange, lab, macDinh = '' }: { nhan: string; value: string; onChange: (e: { target: { value: string } }) => void; lab: string; macDinh?: string }) {
  const [dang, setDang] = useState(false);
  const sai = !dang && value !== '' && !gioDung(value);
  return (
    <label className={lab}>{nhan}
      <span className={`flex h-12 border rounded-md bg-white overflow-hidden focus-within:ring-2 focus-within:ring-brand-teal ${sai ? 'border-red-500' : 'border-gray-300'}`}>
        <input inputMode="numeric" autoComplete="off" placeholder={macDinh || '--:--'} value={value} onChange={(e) => onChange({ target: { value: goGio(e.target.value) } })}
          onFocus={() => setDang(true)} onClick={(e) => e.currentTarget.select()} onBlur={() => setDang(false)}
          className={`flex-1 w-0 min-w-0 text-center text-base tabular-nums ${macDinh ? 'placeholder:text-brand-teal placeholder:opacity-100' : 'placeholder:text-gray-400'} focus:outline-none ${sai ? 'text-red-600' : 'text-brand-navy'}`} />
        <span className="relative w-11 shrink-0 flex items-center justify-center border-l border-gray-300 bg-slate-50 text-brand-teal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          <input type="time" aria-label={`${nhan}: chọn giờ`} value={gioDung(value) ? value : ''} onChange={onChange} onClick={moBoChon}
            className="absolute inset-0 w-full h-full min-w-0 opacity-0 cursor-pointer" />
        </span>
      </span></label>
  );
}

/** Ô số có dấu phẩy hàng nghìn (44,897). value gửi ra luôn là số trơn, không có phẩy.
 *  EA: thêm phẩy ngay khi gõ. Kg (le): đang gõ giữ nguyên vì bàn phím iPhone tiếng Việt dùng phẩy làm dấu thập phân; rời ô mới hiện phẩy. */
export function OSo({ value, onChange, le, className, disabled }: { value: string; onChange: (v: string) => void; le?: boolean; className: string; disabled?: boolean }) {
  const o = useRef<HTMLInputElement>(null), tro = useRef<number | null>(null), [dang, setDang] = useState(false);
  const n = le ? Number(value.trim().replace(',', '.')) : soEa(value);
  const hien = value.trim() === '' || !Number.isFinite(n) || (le && dang) ? value : n.toLocaleString('en-US', { maximumFractionDigits: le ? 3 : 0 });
  useLayoutEffect(() => { if (dang) o.current?.select(); }, [dang]);      // vào ô là chọn hết số cũ
  useLayoutEffect(() => {                          // phẩy thêm / bớt thì con trỏ vẫn đứng sau đúng chữ số vừa gõ
    if (tro.current === null || !o.current) return;
    let i = 0, k = tro.current;
    for (; i < hien.length && k > 0; i++) if (/\d/.test(hien[i])) k--;
    o.current.setSelectionRange(i, i); tro.current = null;
  });
  return (
    <input ref={o} inputMode={le ? 'decimal' : 'numeric'} autoComplete="off" disabled={disabled} value={hien} className={className} onFocus={() => setDang(true)} onBlur={() => setDang(false)}
      onChange={(e) => {
        const s = e.target.value;
        if (le) return onChange(s.includes(',') && s.includes('.') ? s.replace(/,/g, '') : s);
        const so = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
        tro.current = Math.min(s.slice(0, e.target.selectionStart ?? s.length).replace(/\D/g, '').length, so.length);
        onChange(so);
      }} />
  );
}

/** Ô ngày / giờ gọn (anh Hữu 26/12/2026): iPhone tự vẽ ô date/time theo kiểu riêng (chữ dài xuống dòng, ô giờ trống co lại) nên tự hiện
 *  26.12.2026 / 08:30, ô thật trong suốt phủ kín để chạm vào là mở lịch / giờ. Máy có chuột phải gọi showPicker (như DateButton). */
export function ONgayGio({ nhan, kieu, value, onChange, max, lab, noiBat, macDinh }: { nhan: string; kieu: 'date' | 'time'; value: string; onChange: (e: { target: { value: string } }) => void; max?: string; lab: string; noiBat?: boolean; macDinh?: string }) {
  if (kieu === 'time') return <OGio nhan={nhan} value={value} onChange={onChange} lab={lab} macDinh={macDinh} />;
  return (
    <label className={lab}><span className={noiBat ? 'font-bold text-blue-700' : ''}>{nhan}</span>
      <span className={`relative flex items-center justify-center h-12 border border-gray-300 rounded-md bg-white text-base tabular-nums ${noiBat ? 'font-bold text-blue-700' : 'text-brand-navy'} focus-within:ring-2 focus-within:ring-brand-teal`}>
        {value ? value.split('-').reverse().join('.') : <span className="text-gray-400">chọn ngày</span>}
        <input type="date" value={value} max={max} onChange={onChange}
          onClick={moBoChon}
          className="absolute inset-0 w-full h-full min-w-0 opacity-0 cursor-pointer" />
      </span></label>
  );
}

/** Số người: gõ thẳng số, hoặc bấm mũi tên lên / xuống. Ít nhất 1. */
export function OSoNguoi({ value, onChange, lab }: { value: string; onChange: (v: string) => void; lab: string }) {
  const n = Math.max(1, Math.trunc(Number(value)) || 1);
  const nut = 'flex-1 w-12 flex items-center justify-center bg-slate-50 text-brand-navy active:bg-brand-teal active:text-white disabled:text-gray-300';
  return (
    <div className={lab}>
      <label htmlFor="so-nguoi">Số người</label>
      <div className="flex h-12 border border-gray-300 rounded-md bg-white overflow-hidden focus-within:ring-2 focus-within:ring-brand-teal">
        <input id="so-nguoi" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 2))} onFocus={(e) => e.target.select()} onBlur={() => onChange(String(n))}
          className="flex-1 w-0 min-w-0 text-center text-base text-brand-navy focus:outline-none" />
        <div className="flex flex-col border-l border-gray-300 divide-y divide-gray-300">
          <button type="button" aria-label="Thêm 1 người" onClick={() => onChange(String(Math.min(99, n + 1)))} className={nut}><Mui len /></button>
          <button type="button" aria-label="Bớt 1 người" disabled={n <= 1} onClick={() => onChange(String(n - 1))} className={nut}><Mui /></button>
        </div>
      </div>
    </div>
  );
}
const Mui = ({ len = false }: { len?: boolean }) => (
  <svg viewBox="0 0 20 20" fill="currentColor" className={`w-5 h-5 ${len ? 'rotate-180' : ''}`} aria-hidden="true"><path d="M5 7.5 10 13l5-5.5z" /></svg>
);
