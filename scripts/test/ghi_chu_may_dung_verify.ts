// BÀI KIỂM — GHI CHÚ LÝ DO DỪNG MÁY cho MỌI mã (anh Hữu 10/12/2026), HD + RL + CO dùng chung route.
//
// Chạy ĐÚNG code thật: route POST /api/stop-reasons — trên SUPABASE GIẢ trong bộ nhớ (_gia_lap/),
// KHÔNG ghi Supabase thật, không gọi mạng.
//   npx tsx --require ./scripts/test/_gia_lap/dang-ky.cjs scripts/test/ghi_chu_may_dung_verify.ts
import { readFileSync } from 'node:fs';
import { db, datLai } from './_gia_lap/supabase-gia.mjs';
import { datPhien } from './_gia_lap/auth-gia.mjs';
import { POST } from '../../app/api/stop-reasons/route';

let pass = 0;
let fail = 0;
function ok(cond: unknown, msg: string, ...ct: unknown[]) {
  if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg, ...ct); }
}

const goc = Date.now;
const ms = Date.parse('2026-12-10T08:00:00Z') - 7 * 3600 * 1000;
Date.now = () => ms;
const HDL = { userId: 'u-hd', role: 'leader', department: 'HD', username: 'hd', fullName: 'Tổ trưởng HD' };

async function post(body: unknown) {
  const r = await POST(new Request('http://x/api/stop-reasons', {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  }));
  return { status: r.status, json: await r.json() };
}
const dong = (m: string) => (db.machine_stop_reasons as Array<{ machine_code: string; reason_code: string; reason_text: string | null }>)
  .find((r) => r.machine_code === m && (r as { stop_date?: string }).stop_date === '2026-12-10');

async function main() {
  datLai();
  db.equipments.push(
    { id: 'e1', code: 'HD-01', department: 'HD', machine_type: 'HD' },
    { id: 'e2', code: 'HD-02', department: 'HD', machine_type: 'HD' },
  );
  datPhien(HDL);
  const D = '2026-12-10';

  console.log('1. Route lưu ghi chú mọi mã');
  let r = await post({ date: D, machine_code: 'HD-01', reason_code: 'BD', reason_text: '  hư bơm dầu  ' });
  ok(r.status === 200 && dong('HD-01')?.reason_text === 'hư bơm dầu', 'BD + ghi chú → lưu (đã trim)', r, dong('HD-01'));
  r = await post({ date: D, machine_code: 'HD-02', reason_code: 'NP', reason_text: '' });
  ok(r.status === 200 && dong('HD-02')?.reason_text === null, 'NP không ghi chú → null', dong('HD-02'));
  r = await post({ date: D, machine_code: 'HD-02', reason_code: 'ETC', reason_text: '' });
  ok(r.status === 400 && dong('HD-02')?.reason_code === 'NP', 'ETC không ghi chú → từ chối, không đổi', r);
  r = await post({ date: D, machine_code: 'HD-02', reason_code: 'ETC', reason_text: 'x'.repeat(300) });
  ok(r.status === 200 && dong('HD-02')?.reason_text?.length === 120, 'ghi chú cắt 120 ký tự', dong('HD-02')?.reason_text?.length);
  r = await post({ date: D, machine_code: 'HD-01', reason_code: 'NM', reason_text: 'hư bơm dầu' });
  ok(r.status === 200 && dong('HD-01')?.reason_code === 'NM' && dong('HD-01')?.reason_text === 'hư bơm dầu',
    'đổi mã giữ ghi chú gửi kèm');

  console.log('2. Giao diện gửi ghi chú mọi mã (đọc mã nguồn)');
  const src = readFileSync('components/StopReasonsView.tsx', 'utf8');
  ok(!src.includes('etcText'), 'bỏ biến chỉ-Etc');
  ok(src.includes("reason_text: code ? noteText.trim() : undefined"), 'gửi ghi chú cho mọi mã');
  ok(src.includes("setNoteText(cur?.reason_text ?? '')"), 'mở máy → điền sẵn ghi chú cũ');
  ok(src.includes('maxLength={GHI_CHU_TOI_DA}') && src.includes('const GHI_CHU_TOI_DA = 120;'), 'ô nhập tối đa 120');
  // 11/12/2026: thêm điều kiện mã hàng RL sai dạng (ô Mã hàng) — ghi chú vẫn chỉ Etc bắt buộc
  ok(/disabled=\{busy \|\| !pickCode \|\| \(pickCode === 'ETC' && !noteText\.trim\(\)\)\s*\|\| \(CO_MA_HANG/.test(src), 'chỉ Etc chặn Lưu khi trống');
  ok(['BD', 'NM', 'NR'].every((c) => new RegExp(`\\b${c}: '`).test(src)), 'nhắc BD/NM/NR');

  Date.now = goc;
  console.log(`\nKẾT QUẢ: ${pass} đạt · ${fail} lỗi`);
  if (fail) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
