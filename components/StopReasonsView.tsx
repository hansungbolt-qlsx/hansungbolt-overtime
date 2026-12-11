'use client';

// Máy dừng hôm nay (user chốt 19/7): tổ trưởng cuối ngày ghi lý do cho các máy
// CẢ NGÀY không sản xuất — 1 lý do / máy / ngày. App chính poll về điền TV Kết
// quả ngày (người tổng hợp TV vẫn là người chốt cuối, sửa đè được).
import { useCallback, useEffect, useState } from 'react';
import { isCarryName, itemHopLe, normItem } from '@/lib/stop-carry-shared';
import DateButton from './DateButton';

// 9 mã dừng máy (anh Hữu chốt 09/12/2026, dùng chung HD + RL) — cùng thứ tự, tên, "gồm" với
// app chính (services/tv/stop_codes.py) và bản quy định in A4. Xanh = không tổn thất, đỏ = tổn thất.
const REASONS: Array<{ code: string; en: string; vi: string; gom: string; xanh: boolean; label: string }> = [
  { code: 'NP', en: 'No Plan', vi: 'Không có kế hoạch', xanh: true,
    gom: 'Hết KHSX, tạm ngưng, chờ khách hàng / chờ duyệt chỉ thị thư' },
  { code: 'MT', en: 'Maintenance', vi: 'Bảo trì có kế hoạch', xanh: true,
    gom: 'Thay dầu, vệ sinh máy, bảo trì định kỳ, kiểm tra rò rỉ dầu, lắp đặt / cải tiến thiết bị' },
  { code: 'WD', en: 'Wait, Delay', vi: 'Họp, đào tạo', xanh: true,
    gom: 'Họp, đào tạo có kế hoạch trước' },
  { code: 'NW', en: 'No Worker', vi: 'Không có người', xanh: false,
    gom: 'Thiếu người, nghỉ phép, vắng, về sớm' },
  { code: 'NM', en: 'No Mold', vi: 'Khuôn', xanh: false,
    gom: 'Không có khuôn, chờ khuôn, chờ búa, khuôn hư, gãy bake, chờ bake' },
  { code: 'NR', en: 'No Raw material', vi: 'Nguyên liệu', xanh: false,
    gom: 'Hết NVL, NVL NG, thiếu long đền, thiếu dầu, chờ cấp liệu' },
  { code: 'ST', en: 'Setting', vi: 'Cài đặt', xanh: false,
    gom: 'Cài đặt khuôn, đổi mã, chạy mẫu, chờ test RL, chờ QC duyệt mẫu, chạy chưa ổn định' },
  { code: 'BD', en: 'Breakdown', vi: 'Hư máy', xanh: false,
    gom: 'Hư máy đột xuất, bảo trì sửa máy, hư bơm / biến tần, kẹt máy, mất điện / khí nén' },
  { code: 'ETC', en: 'Others', vi: 'Khác', xanh: false,
    gom: 'Hạn chế — chỉ khi không thuộc 8 mã trên, bắt buộc ghi rõ lý do' },
].map((r) => ({ ...r, label: `${r.vi} (${r.code === 'ETC' ? 'Etc' : r.code})` }));
// Nhãn NGẮN trên ô máy (lưới 5 cột, anh Hữu 07/11/2026) — lý do đầy đủ nằm ở bảng Đối chiếu
const SHORT: Record<string, string> = {
  NP: 'Không KH', MT: 'Bảo trì', WD: 'Họp/đào tạo', NW: 'Không người', NM: 'Khuôn',
  NR: 'Nguyên liệu', ST: 'Setting', BD: 'Hư máy', ETC: 'Khác',
};
const LABEL: Record<string, string> = Object.fromEntries(
  REASONS.map((r) => [r.code, r.label]),
);
// Ghi chú thêm cho MỌI mã (anh Hữu 10/12/2026): Etc bắt buộc; BD/NM/NR nhắc nên ghi rõ (không chặn);
// mã khác tuỳ ý. Ghi chú về app chính → bấm giờ dừng trên Báo cáo hiệu suất để xem.
const GHI_CHU_TOI_DA = 120;
const NHAC: Record<string, string> = {
  BD: 'Nên ghi rõ hư gì — vd hư bơm dầu, biến tần, kẹt máy…',
  NM: 'Nên ghi rõ — vd khuôn nào hư, chờ búa, gãy bake…',
  NR: 'Nên ghi rõ — vd hết NVL mã nào, NVL NG, thiếu long đền…',
};

type StopReason = {
  machine_code: string;
  reason_code: string;
  reason_text: string | null;
  item_code?: string | null;
  created_by_name: string | null;
  updated_at?: string;
};

// Mã hàng máy RL/SM/CT (anh Hữu 11/12/2026): app chính tự tính (mã hoàn thành gần nhất ERP) và đẩy lên;
// tổ trưởng sửa tay khi sai — bản tổ trưởng được ưu tiên khi chốt Lịch sử dừng máy. HD không có ô này.
type AutoItem = { item_code: string; src_date: string | null };
const CO_MA_HANG = new Set(['RL', 'SM', 'CT']);
const ddmm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

function fmtTimeVN(iso?: string): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

function todayISO() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

// Thứ tự máy GIỐNG file TV (user 20/7): theo số tăng dần, biến thể chữ ngay sau
// số gốc (HD-01, HD-1A, HD-02… HD-9A, HD-9B, HD-10…); mã không theo mẫu
// (vd CVK-HD) xuống cuối.
const DEPT_RANK: Record<string, number> = { HD: 0, RL: 1, SM: 2, CT: 3 };

function machineSortKey(code: string): [number, number, number, string] {
  const m = code.match(/^([A-Z]+)-(\d+)([A-Z]?)$/i);
  if (!m) return [9, 0, 9999, code];
  const rank = DEPT_RANK[m[1].toUpperCase()] ?? 8;
  return [rank, 0, parseInt(m[2], 10), m[3] || ''];
}

// Nhóm máy theo tiền tố (HD / RL / SM / CT) — tổ trưởng RL thấy 3 nhóm có tiêu đề (anh Hữu 06/11/2026)
function groupOf(code: string): string {
  const m = code.match(/^([A-Z]+)-/i);
  return m ? m[1].toUpperCase() : 'Khác';
}

function sortMachines(codes: string[]): string[] {
  return [...codes].sort((a, b) => {
    const ka = machineSortKey(a);
    const kb = machineSortKey(b);
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    if (ka[2] !== kb[2]) return (ka[2] as number) - (kb[2] as number);
    return ka[3] < kb[3] ? -1 : ka[3] > kb[3] ? 1 : 0;
  });
}

// readOnly (user 24/7): tài khoản QLSX chỉ XEM máy dừng — ghi/sửa vẫn là tổ trưởng
// department: bộ phận tổ trưởng ('RL' → lời hướng dẫn tự chép danh sách hôm trước)
export default function StopReasonsView({
  readOnly = false,
  department,
}: {
  readOnly?: boolean;
  department?: string;
}) {
  const [date, setDate] = useState(todayISO());
  const [machines, setMachines] = useState<string[]>([]);
  const [saved, setSaved] = useState<Record<string, StopReason>>({});
  const [editing, setEditing] = useState<string | null>(null); // máy đang mở panel chọn
  const [pickCode, setPickCode] = useState<string>('');
  const [noteText, setNoteText] = useState('');
  const [itemText, setItemText] = useState('');
  const [autoItems, setAutoItems] = useState<Record<string, AutoItem>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (d: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/stop-reasons?date=${d}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi tải dữ liệu');
      setMachines(sortMachines((data.machines ?? []).map((m: { code: string }) => m.code)));
      const map: Record<string, StopReason> = {};
      for (const r of data.reasons ?? []) map[r.machine_code] = r;
      setSaved(map);
      const ai: Record<string, AutoItem> = {};
      for (const a of data.auto_items ?? []) ai[a.machine_code] = { item_code: a.item_code, src_date: a.src_date };
      setAutoItems(ai);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lỗi tải dữ liệu');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(date);
  }, [date, load]);

  // Chỉ ghi/sửa HÔM NAY + HÔM QUA (user chốt 20/7) — ngày khác là lịch sử chỉ xem
  const yesterdayISO = new Date(Date.now() + 7 * 3600 * 1000 - 86400 * 1000)
    .toISOString()
    .slice(0, 10);
  const canEdit = !readOnly && (date === todayISO() || date === yesterdayISO);

  const openEdit = (machine: string) => {
    if (!canEdit) return;
    const cur = saved[machine];
    setEditing(machine);
    setPickCode(cur?.reason_code ?? '');
    setNoteText(cur?.reason_text ?? '');
    setItemText(cur?.item_code || autoItems[machine]?.item_code || '');
  };

  const submit = async (machine: string, code: string | null) => {
    setBusy(true);
    setError('');
    // Mã hàng: gửi khi KHÁC mã tự động (null = theo tự động, kể cả khi tự động đổi về sau)
    const v = normItem(itemText);
    const itemBody = code && CO_MA_HANG.has(groupOf(machine))
      ? { item_code: v && v !== autoItems[machine]?.item_code ? v : null }
      : {};
    try {
      const res = await fetch('/api/stop-reasons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          machine_code: machine,
          reason_code: code,
          reason_text: code ? noteText.trim() : undefined,
          ...itemBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không lưu được');
      setEditing(null);
      await load(date);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được');
    } finally {
      setBusy(false);
    }
  };

  const nSaved = Object.keys(saved).length;
  // Nhóm theo tiền tố, giữ thứ tự máy đã sắp
  const groups: Array<[string, string[]]> = [];
  for (const m of machines) {
    const g = groupOf(m);
    const last = groups[groups.length - 1];
    if (last && last[0] === g) last[1].push(m);
    else groups.push([g, [m]]);
  }

  return (
    <div className="bg-white rounded-2xl shadow-md p-3">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h2 className="text-base font-bold text-brand-navy">⏸ Máy dừng hôm nay</h2>
        <DateButton value={date} onChange={(v) => v && setDate(v)} compact />
      </div>
      <p className="text-xs text-slate-500 mb-2">
        Chỉ ghi máy <b>cả ngày không sản xuất</b> — chọn máy rồi chọn lý do. Đã ghi:{' '}
        <b className="text-brand-navy">{nSaved}</b> máy.
      </p>
      {!canEdit && (
        <div className="mb-3 rounded-lg bg-slate-100 border border-slate-300 text-slate-600 text-xs px-3 py-2">
          {readOnly ? (
            <>📖 Chế độ <b>chỉ xem</b> — ghi/sửa lý do máy dừng là việc của tổ trưởng.</>
          ) : (
            <>📖 Đang xem <b>lịch sử</b> — chỉ được ghi/sửa máy dừng của <b>hôm nay</b> và{' '}
            <b>hôm qua</b>.</>
          )}
        </div>
      )}

      {error && (
        <div className="mb-3 rounded-lg bg-red-50 border border-red-300 text-red-700 text-sm px-3 py-2">
          {error}
        </div>
      )}
      {loading ? (
        <p className="text-sm text-slate-400 py-6 text-center">Đang tải…</p>
      ) : (
        <div className="space-y-3">
          {groups.map(([g, list]) => (
            <div key={g}>
              {groups.length > 1 && (
                <div className="text-xs font-bold text-brand-navy mb-1.5">
                  Máy {g}{' '}
                  <span className="font-normal text-slate-500">
                    · {list.length} máy · đang dừng {list.filter((x) => saved[x]).length}
                  </span>
                </div>
              )}
        <div className="grid grid-cols-5 sm:grid-cols-6 gap-1">
          {list.map((m) => {
            const cur = saved[m];
            const isEditing = editing === m;
            return (
              <div key={m} className={isEditing ? 'col-span-5 sm:col-span-6' : ''}>
                {!isEditing ? (
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    title={cur ? `${LABEL[cur.reason_code] ?? cur.reason_code}${cur.reason_text ? ` — ${cur.reason_text}` : ''}` : 'Đang chạy'}
                    className={`w-full h-full rounded-lg border px-0.5 py-1 text-center transition active:scale-95 ${
                      cur
                        ? 'bg-red-50 border-red-400'
                        : 'bg-white border-slate-200 hover:border-brand-teal'
                    }`}
                  >
                    <div className="text-[13px] font-bold leading-tight text-brand-navy whitespace-nowrap">{m}</div>
                    {cur ? (
                      <div className="text-[10px] leading-tight text-red-600 font-semibold">
                        {isCarryName(cur.created_by_name) && <span className="text-teal-700">↻ </span>}
                        {SHORT[cur.reason_code] ?? cur.reason_code}
                        {cur.reason_text ? <span className="text-amber-600"> ✎</span> : null}
                      </div>
                    ) : (
                      <div className="text-[10px] leading-tight text-slate-400">chạy</div>
                    )}
                  </button>
                ) : (
                  <div className="rounded-xl border-2 border-brand-teal bg-brand-teal/5 p-3">
                    <div className="text-sm font-bold text-brand-navy mb-2">
                      {m} — lý do dừng cả ngày
                    </div>
                    {CO_MA_HANG.has(groupOf(m)) && (() => {
                      const auto = autoItems[m];
                      const v = normItem(itemText);
                      const sai = !!v && !itemHopLe(v);
                      const sua = !!v && v !== auto?.item_code;
                      // anh Hữu 11/12/2026: NP (không có kế hoạch) → mã này là mã SẢN XUẤT SAU CÙNG, hiện mờ
                      const sc = pickCode === 'NP';
                      return (
                        <div className={`mb-2 ${sc ? 'opacity-60' : ''}`}>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">{sc ? 'SX sau cùng' : 'Mã hàng'}</span>
                            <input
                              type="text"
                              value={itemText}
                              maxLength={40}
                              autoCapitalize="characters"
                              autoCorrect="off"
                              spellCheck={false}
                              onChange={(e) => setItemText(e.target.value.toUpperCase())}
                              placeholder="Gõ mã đang sản xuất…"
                              className={`flex-1 min-w-0 border rounded-lg px-2 py-1.5 text-sm font-mono font-bold text-brand-navy ${
                                sai ? 'border-red-400' : sua ? 'border-amber-400 bg-amber-50' : 'border-slate-300'
                              }`}
                            />
                            {auto && sua && (
                              <button
                                type="button"
                                onClick={() => setItemText(auto.item_code)}
                                title="Dùng lại mã tự động"
                                className="rounded-lg border border-slate-300 text-slate-600 text-sm font-bold px-2 py-1.5"
                              >
                                ↺
                              </button>
                            )}
                          </div>
                          <div className={`text-[11px] mt-0.5 ${sai ? 'text-red-600' : sua ? 'text-amber-700' : 'text-slate-500'}`}>
                            {sai
                              ? 'Mã chưa đúng dạng (vd 650320-F62W-SP)'
                              : sc
                                ? 'Không có kế hoạch — mã sản xuất sau cùng; hôm sau vẫn NP app tự lấy lại mã này'
                                : sua
                                ? `✎ Tổ trưởng sửa${auto ? ` — tự động: ${auto.item_code}` : ''}`
                                : auto
                                  ? `⚙ Tự động · ERP hoàn thành ${ddmm(auto.src_date)} — sai thì gõ mã đúng`
                                  : 'Chưa có mã tự động — gõ mã đang sản xuất (không bắt buộc)'}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="text-[11px] text-slate-500 mb-1">
                      <span className="text-emerald-700 font-bold">Xanh</span> = dừng có kế hoạch (không tính tổn thất) ·{' '}
                      <span className="text-red-600 font-bold">Đỏ</span> = tổn thất
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 mb-2">
                      {REASONS.map((r) => {
                        const on = pickCode === r.code;
                        const mau = r.xanh
                          ? on ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-emerald-800 border-emerald-300'
                          : on ? 'bg-red-600 text-white border-red-700' : 'bg-white text-red-800 border-red-300';
                        return (
                          <button
                            key={r.code}
                            type="button"
                            onClick={() => setPickCode(r.code)}
                            className={`rounded-lg border-2 px-2 py-1.5 text-left ${mau}`}
                          >
                            <div className="text-xs font-bold leading-tight">
                              {r.code === 'ETC' ? 'Etc' : r.code} — {r.vi}{' '}
                              <span className={`font-normal ${on ? 'text-white/80' : 'text-slate-400'}`}>({r.en})</span>
                            </div>
                            <div className={`text-[10px] leading-snug mt-0.5 ${on ? 'text-white/90' : 'text-slate-500'}`}>
                              {r.gom}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {pickCode && (
                      <div className="mb-2">
                        <div className="text-[11px] font-bold text-slate-600 mb-0.5">
                          Ghi chú thêm{' '}
                          {pickCode === 'ETC' ? (
                            <span className="text-red-600">(bắt buộc)</span>
                          ) : (
                            <span className="font-normal text-slate-400">(không bắt buộc)</span>
                          )}
                        </div>
                        <input
                          type="text"
                          value={noteText}
                          maxLength={GHI_CHU_TOI_DA}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder={pickCode === 'ETC' ? 'Ghi rõ lý do cụ thể…' : 'Ghi rõ thêm nếu cần…'}
                          className={`w-full border rounded-lg px-2 py-1.5 text-sm ${
                            pickCode === 'ETC' && !noteText.trim() ? 'border-red-400' : 'border-slate-300'
                          }`}
                        />
                        {NHAC[pickCode] && !noteText.trim() && (
                          <div className="text-[11px] text-amber-700 mt-0.5">💡 {NHAC[pickCode]}</div>
                        )}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy || !pickCode || (pickCode === 'ETC' && !noteText.trim())
                          || (CO_MA_HANG.has(groupOf(m)) && !!normItem(itemText) && !itemHopLe(normItem(itemText)))}
                        onClick={() => void submit(m, pickCode)}
                        className="flex-1 rounded-lg bg-brand-teal text-white text-sm font-bold py-1.5 disabled:opacity-40"
                      >
                        {busy ? 'Đang lưu…' : 'Lưu'}
                      </button>
                      {saved[m] && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void submit(m, null)}
                          className="rounded-lg border border-red-300 text-red-600 text-sm font-bold px-3 py-1.5"
                        >
                          Máy có chạy — bỏ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="rounded-lg border border-slate-300 text-slate-500 text-sm font-bold px-3 py-1.5"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
            </div>
          ))}
        </div>
      )}
      {/* Bảng ĐỐI CHIẾU (user 20/7): tổ trưởng rà lại 1 lượt trước khi rời tay */}
      {nSaved > 0 && (
        <div className="mt-3 rounded-xl border-2 border-brand-navy/20 overflow-hidden">
          <div className="bg-brand-navy/5 px-3 py-2 text-sm font-bold text-brand-navy">
            📋 Đối chiếu — {nSaved} máy dừng đã ghi
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-left">
                <th className="px-3 py-1.5 font-bold">Máy</th>
                <th className="px-3 py-1.5 font-bold">Lý do</th>
                <th className="px-3 py-1.5 font-bold whitespace-nowrap">Người ghi</th>
              </tr>
            </thead>
            <tbody>
              {sortMachines(Object.keys(saved)).map((mc) => {
                const r = saved[mc];
                const auto = r.created_by_name === 'KHSX tự động';
                const carried = isCarryName(r.created_by_name);
                return (
                  <tr key={mc} className="border-t border-slate-100">
                    <td className="px-3 py-1.5 font-bold text-brand-navy whitespace-nowrap">{mc}</td>
                    <td className="px-3 py-1.5">
                      {LABEL[r.reason_code] ?? r.reason_code}
                      {r.reason_text ? (
                        <span className="text-slate-500"> — {r.reason_text}</span>
                      ) : null}
                      {CO_MA_HANG.has(groupOf(mc)) && (r.item_code || autoItems[mc]) ? (
                        <div className={`text-[11px] text-slate-500 ${r.reason_code === 'NP' ? 'opacity-50' : ''}`}>
                          {r.reason_code === 'NP' ? 'SX sau cùng' : 'Mã hàng'} <b className="font-mono text-brand-navy whitespace-nowrap">{r.item_code || autoItems[mc]?.item_code}</b>
                          {r.item_code ? <span className="text-amber-700"> ✎</span> : <span className="text-slate-400"> ⚙</span>}
                        </div>
                      ) : null}
                    </td>
                    <td className={`px-3 py-1.5 whitespace-nowrap ${auto || carried ? 'italic text-teal-700' : 'text-slate-500'}`}>
                      {auto ? '⚙ KHSX tự động' : carried ? `↻ ${r.created_by_name}` : r.created_by_name}{' '}
                      {carried ? '' : fmtTimeVN(r.updated_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <details className="mt-2 text-[11px] text-slate-400">
      <summary className="cursor-pointer select-none font-semibold text-slate-500">ℹ Cách ghi máy dừng</summary>
      {department === 'RL' ? (
      <p className="mt-1">
        Máy đang dừng của <b>ngày làm việc trước</b> được <b>tự chép sang hôm nay</b> (giữ
        nguyên lý do). Máy nào <b>chạy lại</b> thì bấm máy → “Máy có chạy — bỏ”; máy mới dừng
        thì bấm máy → chọn lý do. Lý do tự cập nhật sang app chính, hôm sau đối chiếu với sản
        lượng ERP. <b>Mã hàng</b> điền sẵn theo mã máy hoàn thành gần nhất trên ERP — sai thì gõ
        mã đang sản xuất (mã tổ trưởng sửa được ưu tiên khi chốt dừng máy). Máy dừng <b>NP</b> (không
        có kế hoạch) hiện mờ <b>SX sau cùng</b> — hôm sau vẫn NP thì tự lấy lại mã này.
      </p>
      ) : (
      <p className="mt-1">
        Máy ngưng có nguyên nhân rõ trên KHSX (Hết NVL, Hết kế hoạch, Hư máy…) được{' '}
        <b>điền sẵn tự động</b> — tổ trưởng chỉ rà lại, sai thì bấm máy sửa hoặc “Máy có
        chạy — bỏ”. Lý do sẽ tự cập nhật vào Kết quả ngày trên app chính; người tổng hợp
        TV vẫn là bản chốt cuối.
      </p>
      )}
      </details>
    </div>
  );
}
