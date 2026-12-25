'use client';

import { useEffect, useMemo, useState } from 'react';
import { DCCD_GJ_ALL, DCCD_GJ_BY_DEPT } from '@/lib/departments';
import PrintJobButton from './PrintJobButton';
import { dateLabel } from '@/lib/date-label';

/** Giờ đồng bộ "08:48" (khác ngày thì "08:48 06/11") — giờ máy người dùng (VN). */
function gioDongBo(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  const gio = `${p(d.getHours())}:${p(d.getMinutes())}`;
  const now = new Date();
  return d.toDateString() === now.toDateString() ? gio : `${gio} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}

type SheetData = {
  rows: (string | null)[][];
  merges: { r: number; c: number; rs: number; cs: number }[];
  nCols: number;
  machineCol: number;
  itemCol: number;
  cttCol: number;
  statusCol: number;
};

type KhsxData = {
  fileId: string;
  planDate: string;
  fileName: string;
  uploadedAt: string;
  tong: SheetData | null;
  homnay: SheetData | null;
};

type SubTab = 'homnay' | 'tong';

// Trạng thái hiện chữ đỏ (đồng bộ danh sách _RED_STATUS app chính)
const RED_STATUS = ['hết nvl', 'hư máy', 'máy hư', 'hết kế hoạch', 'chờ sales'];

function isRedStatus(v: string | null): boolean {
  if (!v) return false;
  const s = v.toLowerCase();
  return RED_STATUS.some((k) => s.includes(k));
}

// Bảng KHSX render từ dữ liệu sheet: header xanh, ô Máy cam gộp, số âm (…) đỏ,
// dòng đầu mỗi nhóm máy = đang chạy (đậm + nền xám nhạt).
function SheetTable({
  sheet,
  onItemClick,
}: {
  sheet: SheetData;
  onItemClick?: (info: { saeji: string; item: string; machine: string }) => void;
}) {
  // Ô bị merge che → skip; ô gốc merge → rowSpan/colSpan
  const { covered, mergeAt } = useMemo(() => {
    const covered = new Set<string>();
    const mergeAt = new Map<string, { rs: number; cs: number }>();
    for (const m of sheet.merges) {
      mergeAt.set(`${m.r}:${m.c}`, { rs: m.rs, cs: m.cs });
      for (let r = m.r; r < m.r + m.rs; r++) {
        for (let c = m.c; c < m.c + m.cs; c++) {
          if (r !== m.r || c !== m.c) covered.add(`${r}:${c}`);
        }
      }
    }
    return { covered, mergeAt };
  }, [sheet]);

  // Dòng đầu nhóm máy (anchor merge cột Máy có giá trị) + máy dừng (status đỏ)
  const machineAnchors = useMemo(() => {
    const anchors = new Map<number, { span: number; stopped: boolean }>();
    if (sheet.machineCol < 0) return anchors;
    for (let r = 1; r < sheet.rows.length; r++) {
      const key = `${r}:${sheet.machineCol}`;
      const mc = sheet.rows[r]?.[sheet.machineCol];
      if (covered.has(key) || mc == null) continue;
      const span = mergeAt.get(key)?.rs ?? 1;
      const st = sheet.statusCol >= 0 ? sheet.rows[r]?.[sheet.statusCol] : null;
      anchors.set(r, { span, stopped: isRedStatus(st ?? null) });
    }
    return anchors;
  }, [sheet, covered, mergeAt]);

  return (
    <div className="overflow-x-auto rounded-lg border border-brand-surface-alt bg-white">
      <table className="border-collapse text-[11px] leading-tight whitespace-nowrap">
        <tbody>
          {sheet.rows.map((row, r) => {
            const anchor = machineAnchors.get(r);
            const isRun = anchor != null && !anchor.stopped && row[sheet.itemCol] != null;
            return (
              <tr key={r} className={r === 0 ? 'bg-[#dce8fa] font-bold text-[#063882]' : ''}>
                {row.map((v, c) => {
                  const key = `${r}:${c}`;
                  if (covered.has(key)) return null;
                  const m = mergeAt.get(key);
                  const isMachine = c === sheet.machineCol && r > 0;
                  const neg = v != null && v.startsWith('(') && v.endsWith(')');
                  const redSt = c === sheet.statusCol && isRedStatus(v);
                  const clickable =
                    onItemClick != null && c === sheet.itemCol && r > 0 && v != null;
                  let cls =
                    'border border-slate-300 px-1.5 py-0.5 text-center tabular-nums align-middle';
                  if (isMachine) {
                    cls += ' bg-[#fee2bf] font-extrabold';
                    cls += anchor?.stopped ? ' text-rose-600' : ' text-[#063882]';
                  } else if (r > 0 && isRun) {
                    cls += ' bg-[#eef1f5] font-semibold';
                  }
                  if (neg || redSt) cls += ' text-red-600 font-semibold';
                  if (clickable)
                    cls +=
                      ' text-[#063882] underline decoration-dotted underline-offset-2 cursor-pointer hover:bg-sky-100 font-semibold';
                  return (
                    <td
                      key={c}
                      rowSpan={m?.rs}
                      colSpan={m?.cs}
                      className={cls}
                      onClick={
                        clickable
                          ? () => {
                              // Máy = ô anchor của nhóm chứa dòng này
                              let machine = '';
                              for (const [ar, info] of machineAnchors) {
                                if (r >= ar && r < ar + info.span) {
                                  machine = sheet.rows[ar]?.[sheet.machineCol] ?? '';
                                  break;
                                }
                              }
                              onItemClick({
                                saeji: (row[sheet.cttCol] ?? '').replace(/\D/g, ''),
                                item: v ?? '',
                                machine,
                              });
                            }
                          : undefined
                      }
                    >
                      {v ?? ' '}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Công đoạn in được phiếu DCCD lẻ theo bộ phận — bảng DÙNG CHUNG với API print-jobs
// (lib/departments.ts): HD 10 · RL 30/45/60 · CO 86 (Coating, anh Hữu 05/10/2026).
const DCCD_GJ: Record<string, [string, string][]> = DCCD_GJ_BY_DEPT;

type Lot = {
  saeji: string;
  disp: string;
  code: string;
  name: string;
  date: string;
  qty: number;
  // Công đoạn in được theo quy trình của chỉ thị trên ERP (anh Hữu 17/11/2026) — danh sách cũ chưa có thì undefined
  gj?: string[];
};

// Hiển thị số chỉ thị dạng 3-3 như trên KHSX ('202607023' → '607-023')
function fmtSaeji(l: Lot): string {
  return l.saeji.length === 9 ? `${l.saeji.slice(3, 6)}-${l.saeji.slice(6)}` : l.disp;
}

// Card In phiếu DCCD (user chỉnh 13/7 chiều): nhập MÃ HÀNG → gợi ý số chỉ thị
// đang mở (catalog agent đẩy từ app chính mỗi 10') như mục In phiếu lẻ app
// chính; chọn chỉ thị → chọn công đoạn theo bộ phận → In. Gõ thẳng số chỉ thị
// (6-9 số) vẫn nhận.
// export: bộ phận CO dùng riêng thẻ này làm tab 'In phiếu DCCD' (anh Hữu 05/10/2026)
// onlyCodes (CO, anh Hữu 05/10/2026): chỉ hiện chỉ thị đang mở của các mã này, hiện sẵn danh sách khi chưa gõ, gõ 1 ký tự là lọc
// onlyCodes dạng { công đoạn: mã[] } (06/10/2026): CĐ 86 → 15 mã Coating, CĐ 84 → mã A/B (ERP)
// 07/10/2026 (anh Hữu): BỎ ô chọn công đoạn — gộp chung danh sách, công đoạn tự suy ra từ mã của chỉ thị
// (ERP: 0 mã có cả 84 và 86); gõ thẳng số chỉ thị chỉ nhận khi chỉ thị nằm trong danh sách này
export function DccdCard({ options, onlyCodes }: { options: [string, string][]; onlyCodes?: string[] | Record<string, string[]> }) {
  const [q, setQ] = useState('');
  const [catalog, setCatalog] = useState<Lot[] | null>(null);
  const [catAt, setCatAt] = useState<string | null>(null);
  const [sel, setSel] = useState<Lot | null>(null);
  const [gj, setGj] = useState(options[0][0]);
  const [copies, setCopies] = useState('1');

  // Lazy tải catalog khi bắt đầu gõ (1 lần, ~50KB)
  const byGj = !!onlyCodes && !Array.isArray(onlyCodes);
  const gjMap = new Map<string, string>();   // mã hàng (HOA) → công đoạn
  if (byGj) {
    for (const [g, codes] of Object.entries(onlyCodes as Record<string, string[]>)) {
      for (const c of codes) gjMap.set(c.toUpperCase(), g);
    }
  }
  const codeList = byGj ? [...gjMap.keys()] : (onlyCodes as string[] | undefined) ?? [];
  const only = byGj || codeList.length > 0 ? new Set(codeList.map((c) => c.toUpperCase())) : null;
  const groupName = !byGj ? 'Coating' : options.length > 1 ? 'Coating hoặc A/B' : options[0][0] === '84' ? 'A/B' : 'Coating';
  const gjLabel = (g: string | null | undefined) => options.find(([v]) => v === g)?.[1] ?? '';
  useEffect(() => {
    if ((!q && !only) || catalog !== null) return;
    let cancelled = false;
    fetch('/api/dccd-lots')
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setCatalog(Array.isArray(d.lots) ? d.lots : []);
        setCatAt(d.at ?? null);
      })
      .catch(() => { if (!cancelled) setCatalog([]); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, catalog]);

  const qn = q.trim().toUpperCase();
  const qDigits = qn.replace(/[^0-9]/g, '');
  const pool = catalog && only ? catalog.filter((l) => only.has(l.code.toUpperCase())) : catalog;
  const minLen = only ? 0 : 3;
  const matches =
    !sel && qn.length >= minLen && pool
      ? pool.filter((l) => l.code.toUpperCase().includes(qn)).slice(0, only ? 100 : 8)
      : [];
  // Gõ thẳng số chỉ thị (chỉ số/dấu gạch) → in trực tiếp, nhưng CHỈ khi không
  // khớp mã hàng nào — mã hàng nào cũng mở đầu bằng 6 chữ số (bug 13/7: gõ tới
  // số thứ 6 của mã hàng bị hiểu nhầm là số chỉ thị làm tắt gợi ý)
  const directSaeji =
    matches.length === 0 &&
    /^[\d-]+$/.test(qn) &&
    qDigits.length >= 6 &&
    qDigits.length <= 9
      ? qDigits
      : null;

  // Bộ phận CO: số chỉ thị gõ thẳng phải nằm trong danh sách Coating/A/B đang mở
  const fullSaeji = (d: string) => (d.length === 6 ? '202' + d : d.length === 7 ? '20' + d : d);
  const directLot = byGj && directSaeji && pool
    ? pool.find((l) => l.saeji.replace(/\D/g, '') === fullSaeji(directSaeji)) ?? null
    : null;
  const pickedLot = sel ?? directLot;
  // Bộ phận khác CO (anh Hữu 17/11/2026): ô Công đoạn CHỈ hiện công đoạn có trong quy trình của chỉ thị
  // (vụ 609-031 chỉ có S/R mà vẫn chọn được R/L, C/T → phiếu in ra không có tiêu chuẩn).
  // Danh sách chưa có thông tin công đoạn / số chỉ thị gõ thẳng không có trong danh sách → hiện đủ, app chính chặn khi in.
  const typedLot = !byGj && directSaeji && catalog
    ? catalog.find((l) => l.saeji.replace(/\D/g, '') === fullSaeji(directSaeji)) ?? null
    : null;
  const routeGj = !byGj ? (sel ?? typedLot)?.gj : undefined;
  const shownOptions = Array.isArray(routeGj) ? options.filter(([v]) => routeGj.includes(v)) : options;
  const noStage = !byGj && Array.isArray(routeGj) && shownOptions.length === 0;
  const effGj = byGj
    ? (pickedLot ? gjMap.get(pickedLot.code.toUpperCase()) ?? null : null)
    : shownOptions.some(([v]) => v === gj) ? gj : shownOptions[0]?.[0] ?? null;

  const target = byGj
    ? pickedLot && effGj
      ? { saeji: pickedLot.saeji.replace(/\D/g, ''), label: `${fmtSaeji(pickedLot)} — ${pickedLot.code}` }
      : null
    : sel
      ? { saeji: sel.saeji.replace(/\D/g, ''), label: `${fmtSaeji(sel)} — ${sel.code}` }
      : directSaeji
        ? { saeji: directSaeji, label: `chỉ thị ${qn}` }
        : null;

  return (
    <div className="bg-white rounded-lg border border-brand-surface-alt p-3 mb-3">
      <div className="text-sm font-bold text-brand-navy mb-1.5">🖨 In phiếu DCCD</div>
      <div className="flex flex-wrap items-end gap-2">
        {/* CO (byGj): ô gõ chiếm trọn 1 dòng, các ô còn lại xuống dòng dưới — vừa màn điện thoại (anh Hữu 22/10/2026).
            Bỏ nhãn trên ô gõ — chữ mẫu trong ô đã đủ hướng dẫn (anh Hữu 07/11/2026). */}
        <div className="basis-full min-w-0">
          <input
            aria-label="Mã hàng hoặc số chỉ thị"
            type="text"
            value={sel ? `${sel.code} · ${fmtSaeji(sel)}` : q}
            onChange={(e) => { setSel(null); setQ(e.target.value); }}
            onFocus={() => { if (sel) { setSel(null); setQ(''); } }}
            placeholder={byGj ? 'Gõ mã hàng hoặc số chỉ thị' : only ? `Gõ vài ký tự mã hàng ${groupName}, hoặc chọn bên dưới` : 'vd 050200-FS2W hoặc 606-169'}
            className="w-full px-2 py-1.5 border border-gray-300 rounded-md text-sm font-mono text-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-teal"
          />
        </div>
        {byGj ? (
          <div className="flex-1 min-w-[9rem]">
            <label className="block text-[11px] text-brand-navy-soft mb-0.5">Công đoạn</label>
            <div className="px-2 py-1.5 border border-gray-200 bg-slate-50 rounded-md text-sm text-brand-navy truncate">
              {effGj ? gjLabel(effGj) : <span className="text-brand-navy-soft">tự theo mã hàng</span>}
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-[11px] text-brand-navy-soft mb-0.5">Công đoạn</label>
            {noStage ? (
              <div className="px-2 py-1.5 border border-red-200 bg-red-50 rounded-md text-sm text-red-600">không có</div>
            ) : (
              <select
                value={effGj ?? ''}
                onChange={(e) => setGj(e.target.value)}
                className="px-2 py-1.5 border border-gray-300 rounded-md text-sm text-brand-navy"
              >
                {shownOptions.map(([v, label]) => (
                  <option key={v} value={v}>{label}</option>
                ))}
              </select>
            )}
          </div>
        )}
        <div>
          <label className="block text-[11px] text-brand-navy-soft mb-0.5">Số bản</label>
          <select
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
            className="px-2 py-1.5 border border-gray-300 rounded-md text-sm text-brand-navy"
          >
            {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        {noStage ? (
          <span className="basis-full text-[11px] text-red-600">
            Chỉ thị này không có công đoạn của bộ phận mình — không in được ở đây
          </span>
        ) : target && effGj ? (
          <PrintJobButton
            type="dccd"
            refId={`${target.saeji}|${effGj}|${copies}`}
            label="In phiếu"
          />
        ) : (
          <span className="text-[11px] text-brand-navy-soft pb-1.5">
            ← gõ mã hàng rồi chọn chỉ thị
          </span>
        )}
      </div>

      {/* Gợi ý chỉ thị theo mã hàng */}
      {!sel && qn.length >= minLen && (
        <div className="mt-2">
          {catalog === null && (
            <p className="text-[11px] text-brand-navy-soft">Đang tải danh sách chỉ thị...</p>
          )}
          {catalog !== null && matches.length === 0 && !directSaeji && (
            <p className="text-[11px] text-brand-navy-soft">
              {only && !qn ? `Các mã ${groupName} hiện không có chỉ thị đang mở` : <>Không có chỉ thị đang mở khớp &quot;{qn}&quot;</>}
              {catAt ? ` (danh sách lúc ${catAt.slice(11, 16)})` : ''}
            </p>
          )}
          {catalog !== null && matches.length === 0 && directSaeji && (!byGj || directLot) && (
            <p className="text-[11px] text-brand-navy-soft">
              Sẽ in thẳng chỉ thị <b className="font-mono">{qn}</b>
              {directLot ? <> — {directLot.code}</> : null} — bấm In phiếu
            </p>
          )}
          {catalog !== null && matches.length === 0 && directSaeji && byGj && !directLot && (
            <p className="text-[11px] text-red-600">
              Chỉ thị <b className="font-mono">{qn}</b> không thuộc mã Coating hoặc A/B đang mở — không in được ở đây
            </p>
          )}
          {matches.length > 0 && (
            <div className="border border-brand-surface-alt rounded-lg divide-y divide-slate-100 overflow-hidden">
              {matches.map((l) => (
                // Gợi ý GỌN (user 13/7): chỉ mã hàng + số chỉ thị
                <button
                  key={`${l.saeji}-${l.code}`}
                  type="button"
                  onClick={() => setSel(l)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-sky-50 transition"
                >
                  {/* Bỏ cột công đoạn ở giữa (anh Hữu 22/10/2026) — công đoạn hiện ở ô "Công đoạn" khi chọn */}
                  <span className="font-mono text-sm text-brand-navy flex-1 min-w-0 truncate">{l.code}</span>
                  <span className="font-mono font-bold text-[#063882] text-sm whitespace-nowrap shrink-0">{fmtSaeji(l)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function PlanView({
  department,
  isLeader,
  isAdmin = false,
  isQlsx = false,
}: {
  department: string;
  isLeader: boolean;
  isAdmin?: boolean;
  isQlsx?: boolean;   // user 24/7: nhân viên QLSX — in KHSX + DCCD đủ 4 CĐ như admin
}) {
  const [data, setData] = useState<KhsxData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<SubTab>('homnay');
  const [dccd, setDccd] = useState<{ saeji: string; item: string; machine: string } | null>(
    null,
  );
  const [dccdMc, setDccdMc] = useState('');   // máy đã chọn khi chỉ thị nhiều máy

  useEffect(() => {
    let cancelled = false;
    fetch('/api/khsx')
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (ok) setData(d);
        else setErr(d.error || 'Không tải được KHSX');
      })
      .catch(() => { if (!cancelled) setErr('Mạng lỗi — thử lại sau'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // Click mã hàng in phiếu DCCD nhanh: HD leader + admin + qlsx (user 24/7)
  const canDccd = isAdmin || isQlsx || (isLeader && department === 'HD');
  // In nguyên trang KHSX: HD leader + admin + qlsx (user 13/7 — RL chỉ xem)
  const canPrintKhsx = isAdmin || isQlsx || (isLeader && department === 'HD');
  // In DCCD: theo công đoạn của bộ phận (HD→10; RL→30/45/60); admin + qlsx đủ 4
  const dccdOptions = isAdmin || isQlsx
    ? DCCD_GJ_ALL
    : isLeader
      ? (DCCD_GJ[department] ?? [])
      : [];

  const sheet = data ? (tab === 'homnay' ? data.homnay : data.tong) : null;

  return (
    <section className="bg-white rounded-xl shadow-sm border border-brand-surface-alt overflow-hidden">
      <div className="px-3 py-2.5 border-b border-brand-surface-alt flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-brand-navy">Kế hoạch sản xuất</h2>
          {data && (
            <p className="text-xs text-brand-navy-soft mt-0.5">
              Ngày {dateLabel(data.planDate)} — đồng bộ từ app chính lúc {gioDongBo(data.uploadedAt)}
            </p>
          )}
        </div>
        {data && sheet && canPrintKhsx && (
          <PrintJobButton
            type={tab === 'homnay' ? 'khsx_homnay' : 'khsx_tong'}
            refId={data.fileId}
            label={tab === 'homnay' ? 'In KHSX hôm nay' : 'In KHSX tổng'}
          />
        )}
      </div>

      <div className="flex gap-2 px-4 pt-3">
        {(
          [
            ['homnay', 'KHSX hôm nay'],
            ['tong', 'KHSX tổng'],
          ] as [SubTab, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex-1 py-2 rounded-t-xl text-sm font-bold transition ${
              tab === k
                ? 'bg-[#063882] text-white shadow'
                : 'bg-[#dce8fa] text-[#063882] hover:bg-[#c4d8f5]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="p-3 bg-[#f0f5ff] min-h-[120px]">
        {dccdOptions.length > 0 && <DccdCard options={dccdOptions} />}
        {loading && <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải...</p>}
        {err && <p className="text-sm text-red-600 text-center py-6">{err}</p>}
        {!loading && !err && sheet == null && (
          <p className="text-sm text-brand-navy-soft text-center py-6">
            File hiện tại chưa có sheet này.
          </p>
        )}
        {sheet && (
          <>
            {/* Anh Hữu 18/09/2026: bấm Item code in DCCD ở CẢ 2 tab (trước chỉ tab hôm
                nay). Tab tổng có dòng dự bị chưa gán máy → mc rỗng, app chính tự lấy
                máy theo KHSX mới nhất — y hệt thẻ "In phiếu DCCD" gõ mã hàng. */}
            {canDccd && (
              <p className="text-[11px] text-brand-navy-soft mb-2">
                💡 Bấm vào <span className="underline decoration-dotted">Item code</span> để in
                phiếu DCCD công đoạn 10 của chỉ thị đó.
              </p>
            )}
            <SheetTable
              sheet={sheet}
              onItemClick={
                canDccd
                  ? (info) => { setDccdMc(''); setDccd(info); }
                  : undefined
              }
            />
          </>
        )}
      </div>

      {/* Modal in phiếu DCCD — chỉ thị nhiều máy phải chọn 1 máy (user 13/7:
          mỗi phiếu 1 máy, MC = đúng máy đã chọn) */}
      {dccd && (() => {
        const mcTokens = dccd.machine.split(/[,\s]+/).filter(Boolean);
        const multi = mcTokens.length > 1;
        const mcOk = !multi || dccdMc !== '';
        const refId = `${dccd.saeji}|10|1${multi && dccdMc ? `|${dccdMc}` : ''}`;
        return (
          <div
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => setDccd(null)}
          >
            <div
              className="bg-white rounded-xl shadow-xl p-5 w-full max-w-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-bold text-brand-navy text-base mb-3">
                🖨 In phiếu DCCD — công đoạn 10
              </h3>
              <div className="text-sm text-brand-navy space-y-1.5 mb-4">
                <div><span className="text-brand-navy-soft">Item code:</span>{' '}
                  <b className="font-mono">{dccd.item}</b></div>
                <div><span className="text-brand-navy-soft">Số chỉ thị:</span>{' '}
                  <b className="font-mono">{dccd.saeji}</b></div>
                {!multi && (
                  <div><span className="text-brand-navy-soft">Máy:</span>{' '}
                    <b>{dccd.machine || '—'}</b></div>
                )}
                {multi && (
                  <div className="border-2 border-amber-300 bg-amber-50 rounded-lg p-2">
                    <div className="text-[12px] font-bold text-amber-800 mb-1">
                      ⚠ Chỉ thị chạy {mcTokens.length} máy — chọn máy cần in:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mcTokens.map((tk) => (
                        <label
                          key={tk}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-2 text-sm font-bold cursor-pointer ${
                            dccdMc === tk
                              ? 'border-[#063882] bg-[#dce8fa] text-[#063882]'
                              : 'border-amber-400 bg-white text-brand-navy'
                          }`}
                        >
                          <input
                            type="radio"
                            name="dccd-mc"
                            checked={dccdMc === tk}
                            onChange={() => setDccdMc(tk)}
                            className="w-4 h-4 accent-[#063882]"
                          />
                          HD-{tk}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-[11px] text-brand-navy-soft">
                  Máy in văn phòng · khay giấy do app chính tự chọn theo quy định
                </p>
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setDccd(null)}
                  className="text-sm px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-brand-navy font-semibold"
                >
                  Đóng
                </button>
                {mcOk ? (
                  <PrintJobButton type="dccd" refId={refId} label="In phiếu DCCD" />
                ) : (
                  <span className="text-[11px] text-amber-700 font-semibold">
                    ← chọn máy trước khi in
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
