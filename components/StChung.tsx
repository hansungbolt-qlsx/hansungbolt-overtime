'use client';

// Khung dùng chung của các màn Sorting trên điện thoại (Nhập sản lượng · Hàng cong).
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
      <select value={value ?? toi} onChange={(e) => onChange(e.target.value)} className={inp}>
        {value === '' && <option value="">— chưa ghi —</option>}
        {ds.map((x) => <option key={x} value={x}>{x}</option>)}
      </select></label>
  );
}
