// BÀI KIỂM — PUT /api/stop-reasons chế độ sync (anh Hữu 12/12/2026): đổi mã máy trên KHSX app chính
// sang app tăng ca NGAY, đúng trạng thái hiện tại — sửa/gỡ CHỈ dòng KHSX tự điền, không đè tổ trưởng.
//
// Chạy ĐÚNG code route thật trên SUPABASE GIẢ (_gia_lap/), KHÔNG ghi Supabase thật, không gọi mạng.
//   npx tsx --require ./scripts/test/_gia_lap/dang-ky.cjs scripts/test/khsx_trang_thai_may_verify.ts
import { db, datLai, nhatKy } from './_gia_lap/supabase-gia.mjs';
import { datPhien } from './_gia_lap/auth-gia.mjs';
import { GET, POST, PUT } from '../../app/api/stop-reasons/route';

let pass = 0;
let fail = 0;
function ok(cond: unknown, msg: string, ...ct: unknown[]) {
  if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg, ...ct); }
}
function datGio(isoVNTime: string) {
  const ms = Date.parse(`${isoVNTime}:00Z`) - 7 * 3600 * 1000;
  Date.now = () => ms;
}
const ADMIN = { userId: 'u-admin', role: 'admin', department: null, username: 'ad', fullName: 'Admin' };
const HDL = { userId: 'u-hd', role: 'leader', department: 'HD', username: 'hd', fullName: 'Tổ trưởng HD' };
const AUTO = 'KHSX tự động';
const OFF = 'KHSX tự động (máy chạy lại)';
const D = '2026-12-12';

type R = Record<string, unknown>;
const dong = (d: string, m: string) => (db.machine_stop_reasons as R[]).find((r) => r.stop_date === d && r.machine_code === m);

async function put(body: unknown) {
  const r = await PUT(new Request('http://x/api/stop-reasons', {
    method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  }));
  return { status: r.status, json: await r.json() };
}
async function post(body: unknown) {
  const r = await POST(new Request('http://x/api/stop-reasons', {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  }));
  return { status: r.status, json: await r.json() };
}
async function get(q: string) {
  const r = await GET(new Request(`http://x/api/stop-reasons?${q}`));
  return { status: r.status, json: await r.json() };
}
const SCOPE = ['HD-01', 'HD-02', 'HD-03', 'HD-04', 'HD-05', 'HD-54'];
function nap() {
  datLai();
  for (const c of [...SCOPE, 'HD-09']) db.equipments.push({ id: c, code: c, department: 'HD', machine_type: 'HD' });
  db.equipments.push({ id: 'rl2', code: 'RL-02', department: 'RL', machine_type: 'RL' });
}
const sync = (items: unknown[], extra: R = {}) => put({ date: D, items, sync: true, scope: SCOPE, ...extra });
const nr = (m: string, t = 'Nguyên liệu') => ({ machine_code: m, reason_code: 'NR', reason_text: t });

async function main() {
  datGio(`${D}T08:00`);

  console.log('1. Không gửi sync = y như trước (app chính cũ)');
  nap();
  datPhien(ADMIN);
  let r = await put({ date: D, items: [nr('HD-01'), { machine_code: 'HD-04', reason_code: 'NP', reason_text: 'Không có kế hoạch' }] });
  ok(r.status === 200 && r.json.inserted === 2 && r.json.updated === 0 && r.json.dismissed === 0, 'chèn 2 máy', r.json);
  r = await put({ date: D, items: [{ machine_code: 'HD-01', reason_code: 'BD', reason_text: 'Hư máy' }] });
  ok(r.json.inserted === 0 && r.json.updated === 0 && dong(D, 'HD-01')?.reason_code === 'NR', 'đã có dòng → không đè (như cũ)', r.json);
  r = await put({ date: D, items: [] });
  ok(r.json.dismissed === 0 && dong(D, 'HD-04')?.dismissed === false, 'không gửi sync → không gỡ máy nào');

  console.log('2. sync: chọn mã → đổi mã → Máy chạy → dừng lại');
  nap();
  r = await sync([nr('HD-01')]);
  ok(r.json.inserted === 1 && dong(D, 'HD-01')?.created_by_name === AUTO, 'HD-01 NR chèn mới', r.json);
  r = await sync([{ machine_code: 'HD-01', reason_code: 'BD', reason_text: 'Chờ Ụ khuôn - Dự kiến 14/12' }]);
  ok(r.json.updated === 1 && dong(D, 'HD-01')?.reason_code === 'BD'
     && dong(D, 'HD-01')?.reason_text === 'Chờ Ụ khuôn - Dự kiến 14/12', 'đổi mã + chi tiết → cập nhật dòng tự điền', r.json);
  r = await sync([{ machine_code: 'HD-01', reason_code: 'BD', reason_text: 'Chờ Ụ khuôn - Dự kiến 14/12' }]);
  const ghiTruoc = nhatKy.length;
  ok(r.json.updated === 0 && r.json.inserted === 0 && r.json.dismissed === 0, 'gửi lại y nguyên → không ghi gì', r.json);
  ok(nhatKy.length === ghiTruoc, 'nhật ký Supabase giả không thêm lệnh ghi');
  r = await sync([]);
  ok(r.json.dismissed === 1 && dong(D, 'HD-01')?.dismissed === true && dong(D, 'HD-01')?.created_by_name === OFF,
     'KHSX về Máy chạy → gỡ dòng tự điền (dismissed + tên máy chạy lại)', r.json);
  datPhien(HDL);
  let g = await get(`date=${D}`);
  ok(!g.json.reasons.some((x: R) => x.machine_code === 'HD-01'), 'tổ trưởng không còn thấy HD-01');
  datPhien(ADMIN);
  g = await get(`date=${D}&all=1`);
  ok(g.json.reasons.some((x: R) => x.machine_code === 'HD-01' && x.dismissed === true), 'poller (all=1) thấy dòng đã gỡ → gỡ nhãn TV');
  r = await sync([nr('HD-01', 'NVL không đủ 2 máy')]);
  ok(r.json.updated === 1 && dong(D, 'HD-01')?.dismissed === false && dong(D, 'HD-01')?.created_by_name === AUTO
     && dong(D, 'HD-01')?.reason_text === 'NVL không đủ 2 máy', 'dừng lại → dòng sống lại, tên KHSX tự động', r.json);

  console.log('3. Không đè tổ trưởng');
  datPhien(HDL);
  const p = await post({ date: D, machine_code: 'HD-02', reason_code: 'NW', reason_text: 'thiếu người' });
  ok(p.status === 200, 'tổ trưởng ghi HD-02 NW');
  datPhien(ADMIN);
  r = await sync([nr('HD-01', 'NVL không đủ 2 máy'), { machine_code: 'HD-02', reason_code: 'BD', reason_text: 'Hư máy' }]);
  ok(dong(D, 'HD-02')?.reason_code === 'NW' && r.json.updated === 0, 'KHSX gửi HD-02 BD → giữ NW của tổ trưởng', r.json);
  r = await sync([nr('HD-01', 'NVL không đủ 2 máy')]);
  ok(dong(D, 'HD-02')?.dismissed === false && r.json.dismissed === 0, 'KHSX không còn HD-02 → không gỡ dòng tổ trưởng', r.json);
  // tổ trưởng sửa dòng tự điền → thành của tổ trưởng
  await sync([nr('HD-01', 'NVL không đủ 2 máy'), { machine_code: 'HD-03', reason_code: 'NM', reason_text: 'Khuôn' }]);
  datPhien(HDL);
  await post({ date: D, machine_code: 'HD-03', reason_code: 'NM', reason_text: 'chờ búa' });
  datPhien(ADMIN);
  r = await sync([nr('HD-01', 'NVL không đủ 2 máy')]);
  ok(dong(D, 'HD-03')?.dismissed === false && dong(D, 'HD-03')?.reason_text === 'chờ búa', 'dòng tự điền tổ trưởng đã sửa → không gỡ', r.json);
  // tổ trưởng BỎ dòng tự điền → không tái sinh
  await sync([nr('HD-01', 'NVL không đủ 2 máy'), { machine_code: 'HD-04', reason_code: 'NP', reason_text: 'Không có kế hoạch' }]);
  datPhien(HDL);
  await post({ date: D, machine_code: 'HD-04', reason_code: null });
  datPhien(ADMIN);
  r = await sync([nr('HD-01', 'NVL không đủ 2 máy'), { machine_code: 'HD-04', reason_code: 'NP', reason_text: 'Không có kế hoạch' }]);
  ok(dong(D, 'HD-04')?.dismissed === true && r.json.updated === 0, 'tổ trưởng đã bỏ HD-04 → KHSX gửi lại vẫn không tái sinh', r.json);
  r = await sync([nr('HD-01', 'NVL không đủ 2 máy')]);
  ok(dong(D, 'HD-04')?.created_by_name === AUTO, 'dòng tổ trưởng bỏ giữ nguyên tên (không bị đổi thành máy chạy lại)');

  console.log('4. Ngoài phạm vi / ngày cũ / scope rỗng');
  db.machine_stop_reasons.push({ id: 'x9', stop_date: D, machine_code: 'HD-09', department: 'HD', reason_code: 'NP',
    reason_text: null, item_code: null, created_by: null, created_by_name: AUTO, created_at: null, updated_at: 'u', dismissed: false });
  db.machine_stop_reasons.push({ id: 'xr', stop_date: D, machine_code: 'RL-02', department: 'RL', reason_code: 'NM',
    reason_text: null, item_code: null, created_by: null, created_by_name: 'Tự động từ 11/12', created_at: null, updated_at: 'u', dismissed: false });
  r = await sync([nr('HD-01', 'NVL không đủ 2 máy')]);
  ok(dong(D, 'HD-09')?.dismissed === false, 'máy ngoài scope (HD-09) → không gỡ');
  ok(dong(D, 'RL-02')?.dismissed === false, 'dòng RL tự chép → không đụng');
  r = await sync([], { scope: [] });
  ok(r.json.dismissed === 0 && dong(D, 'HD-01')?.dismissed === false, 'scope rỗng → không gỡ gì', r.json);
  const CU = '2026-12-11';
  db.machine_stop_reasons.push({ id: 'old', stop_date: CU, machine_code: 'HD-05', department: 'HD', reason_code: 'NR',
    reason_text: null, item_code: null, created_by: null, created_by_name: AUTO, created_at: null, updated_at: 'u', dismissed: false });
  r = await put({ date: CU, items: [{ machine_code: 'HD-05', reason_code: 'BD', reason_text: 'x' }], sync: true, scope: SCOPE });
  ok(r.json.updated === 0 && dong(CU, 'HD-05')?.reason_code === 'NR', 'ngày cũ → không sửa (lịch sử)', r.json);
  r = await put({ date: CU, items: [], sync: true, scope: SCOPE });
  ok(r.json.dismissed === 0 && dong(CU, 'HD-05')?.dismissed === false, 'ngày cũ → không gỡ', r.json);

  console.log('5. Chặn');
  r = await sync([{ machine_code: 'HD-05', reason_code: 'ETC', reason_text: '' }]);
  ok(!dong(D, 'HD-05') && r.json.inserted === 0, 'ETC không lý do → bỏ qua');
  datPhien(HDL);
  r = await sync([]);
  ok(r.status === 403, 'tổ trưởng gọi PUT → 403');
  datPhien(ADMIN);

  console.log(`\n${fail === 0 ? 'ĐẠT' : 'CHƯA ĐẠT'}: ${pass}/${pass + fail}`);
  if (fail) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
