// BÀI KIỂM — MÃ HÀNG MÁY DỪNG RL/SM/CT (anh Hữu chốt 11/12/2026).
//
// Chạy ĐÚNG code thật: route /api/stop-reasons (GET/POST) + /api/stop-items (PUT) + lib/stop-carry —
// trên SUPABASE GIẢ trong bộ nhớ (_gia_lap/), KHÔNG ghi Supabase thật, không gọi mạng.
//   npx tsx --require ./scripts/test/_gia_lap/dang-ky.cjs scripts/test/ma_hang_may_dung_verify.ts
import { readFileSync } from 'node:fs';
import { db, datLai } from './_gia_lap/supabase-gia.mjs';
import { datPhien } from './_gia_lap/auth-gia.mjs';
import { GET, POST } from '../../app/api/stop-reasons/route';
import { PUT as PUT_ITEMS } from '../../app/api/stop-items/route';
import { itemHopLe, normItem } from '../../lib/stop-carry-shared';

let pass = 0;
let fail = 0;
function ok(cond: unknown, msg: string, ...ct: unknown[]) {
  if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg, ...ct); }
}
const goc = Date.now;
function datGio(isoVNTime: string) {
  const ms = Date.parse(`${isoVNTime}:00Z`) - 7 * 3600 * 1000;
  Date.now = () => ms;
}
const ADMIN = { userId: 'u-admin', role: 'admin', department: null, username: 'ad', fullName: 'Admin' };
const RL = { userId: 'u-rl', role: 'leader', department: 'RL', username: 'rl', fullName: 'Tổ trưởng RL' };
const HDL = { userId: 'u-hd', role: 'leader', department: 'HD', username: 'hd', fullName: 'Tổ trưởng HD' };
const QL = { userId: 'u-ql', role: 'qlsx', department: null, username: 'ql', fullName: 'QLSX' };

type R = Record<string, unknown>;
const rows = () => db.machine_stop_reasons as R[];
const dong = (d: string, m: string) => rows().find((r) => r.stop_date === d && r.machine_code === m);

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
async function putItems(body: unknown) {
  const r = await PUT_ITEMS(new Request('http://x/api/stop-items', {
    method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  }));
  return { status: r.status, json: await r.json() };
}
function nap() {
  datLai();
  db.equipments.push(
    { id: 'e1', code: 'RL-02', department: 'RL', machine_type: 'RL' },
    { id: 'e2', code: 'SM-02', department: 'RL', machine_type: 'SM' },
    { id: 'e3', code: 'CT-01', department: 'RL', machine_type: 'CT' },
    { id: 'e7', code: 'HD-01', department: 'HD', machine_type: 'HD' },
  );
}

async function main() {
  // ── 1. hàm dạng mã ──
  console.log('1. Dạng mã hàng');
  ok(normItem(' 650320-f62w-sp ') === '650320-F62W-SP', 'bỏ khoảng trắng + chữ HOA');
  ok(itemHopLe('650320-F62W-SP') && itemHopLe('#80160-CD5H') && itemHopLe('050125-AM1Z-H'), 'mã ERP thật hợp lệ');
  ok(!itemHopLe('AB') && !itemHopLe('-123') && !itemHopLe('650320_F62W') && !itemHopLe('PHỤ KIỆN'), 'mã bậy bị chặn');

  // ── 2. PUT /api/stop-items (app chính đẩy mã tự động) ──
  console.log('2. Đẩy mã tự động');
  nap(); datGio('2026-12-11T09:00');
  datPhien(RL);
  ok((await putItems({ date: '2026-12-11', items: [] })).status === 403, 'tổ trưởng không ghi được');
  datPhien(ADMIN);
  db.machine_auto_items.push({ item_date: '2026-11-20', machine_code: 'RL-02', item_code: 'CU', src_date: null, updated_at: 'x' });
  let r = await putItems({ date: '2026-12-11', items: [
    { machine_code: 'RL-02', item_code: '071245-f14w-a', src_date: '2026-12-08' },
    { machine_code: 'SM-02', item_code: '650320-F62W-SP', src_date: '2026-12-08' },
    { machine_code: 'CT-01', item_code: '', src_date: null },
  ] });
  ok(r.status === 200 && r.json.n === 2, 'ghi 2 máy (bỏ dòng mã trống)', r);
  ok((db.machine_auto_items as R[]).find((x) => x.machine_code === 'RL-02')?.item_code === '071245-F14W-A', 'mã chữ HOA');
  ok(!(db.machine_auto_items as R[]).some((x) => x.item_date === '2026-11-20'), 'tự xoá ngày cũ > 10 ngày');
  r = await putItems({ date: '2026-12-11', items: [{ machine_code: 'RL-02', item_code: '071245-F14W-A', src_date: '2026-12-08' }] });
  ok((db.machine_auto_items as R[]).filter((x) => x.item_date === '2026-12-11').length === 1, 'đẩy lại = thay toàn bộ ngày');
  // rà soát 11/12: kiểm đầu vào + ghi trước rồi mới xoá
  r = await putItems({ date: '2026-12-11', items: { x: 1 } });
  ok(r.status === 400, 'items không phải danh sách → 400 (không 500)', r.status);
  r = await putItems({ date: '2026-12-11', items: [
    { machine_code: 'HD-01', item_code: '071245-F14W-A' }, { machine_code: 'RL-02', item_code: 'AB' },
    { machine_code: 'RL-02; drop', item_code: '071245-F14W-A' }, null ] });
  ok(r.status === 200 && r.json.n === 0, 'bỏ máy HD / mã sai dạng / máy bậy / phần tử null', r.json);
  ok((db.machine_auto_items as R[]).filter((x) => x.item_date === '2026-12-11').length === 1, 'danh sách rỗng sau lọc → KHÔNG xoá mã đang có');
  r = await putItems({ date: '2026-12-11', items: [{ machine_code: 'RL-02', item_code: '080130-ZM6R-D', src_date: '2026-12-10' }] });
  ok((db.machine_auto_items as R[]).filter((x) => x.item_date === '2026-12-11').length === 1
    && (db.machine_auto_items as R[]).find((x) => x.item_date === '2026-12-11')?.item_code === '080130-ZM6R-D', 'cập nhật mã cùng máy (upsert, không trùng dòng)');
  await putItems({ date: '2026-12-11', items: [
    { machine_code: 'RL-02', item_code: '071245-F14W-A', src_date: '2026-12-08' },
    { machine_code: 'SM-02', item_code: '650320-F62W-SP', src_date: '2026-12-08' },
  ] });

  // ── 3. GET trả mã tự động cho đúng người ──
  console.log('3. GET');
  datPhien(RL);
  let g = await get('date=2026-12-11');
  ok(g.json.auto_items?.length === 2 && g.json.auto_items[0].src_date === '2026-12-08', 'tổ trưởng RL thấy mã tự động');
  datPhien(HDL);
  g = await get('date=2026-12-11');
  ok(Array.isArray(g.json.auto_items) && g.json.auto_items.length === 0, 'tổ trưởng HD không đọc (đỡ lưu lượng)');
  datPhien(QL);
  ok((await get('date=2026-12-11')).json.auto_items.length === 2, 'QLSX xem được');
  datPhien(ADMIN);
  ok((await get('date=2026-12-11&all=1')).json.auto_items.length === 0, 'poller app chính (all=1) không đọc');

  // ── 4. POST lưu mã tổ trưởng ──
  console.log('4. POST');
  datPhien(RL);
  r = await post({ date: '2026-12-11', machine_code: 'RL-02', reason_code: 'NP', item_code: ' 050125-am1z-h ' });
  ok(r.status === 200 && dong('2026-12-11', 'RL-02')?.item_code === '050125-AM1Z-H', 'lưu mã sửa tay (chuẩn hoá)', r);
  r = await post({ date: '2026-12-11', machine_code: 'RL-02', reason_code: 'NP', reason_text: 'x' });
  ok(dong('2026-12-11', 'RL-02')?.item_code === '050125-AM1Z-H', 'không gửi trường item_code → giữ mã đã lưu');
  r = await post({ date: '2026-12-11', machine_code: 'RL-02', reason_code: 'NP', item_code: null });
  ok(dong('2026-12-11', 'RL-02')?.item_code === null, 'item_code null → theo mã tự động');
  r = await post({ date: '2026-12-11', machine_code: 'SM-02', reason_code: 'BD', item_code: 'AB' });
  ok(r.status === 400 && !dong('2026-12-11', 'SM-02'), 'mã sai dạng → 400, không ghi', r);
  datPhien(HDL);
  r = await post({ date: '2026-12-11', machine_code: 'HD-01', reason_code: 'NP', item_code: '650320-F62W-SP' });
  ok(r.status === 200 && dong('2026-12-11', 'HD-01')?.item_code == null, 'máy HD: bỏ qua mã hàng', dong('2026-12-11', 'HD-01'));

  // ── 5. Tự chép + đi theo ngày nguồn mang mã ──
  console.log('5. Tự chép');
  nap(); datGio('2026-12-10T15:40');
  datPhien(RL);
  await post({ date: '2026-12-10', machine_code: 'CT-01', reason_code: 'NM', item_code: '080315-JM6R-DH' });
  await post({ date: '2026-12-10', machine_code: 'SM-02', reason_code: 'NP' });
  datGio('2026-12-11T08:00');
  g = await get('date=2026-12-11');
  ok(dong('2026-12-11', 'CT-01')?.item_code === '080315-JM6R-DH', 'hôm sau tự chép mang mã tổ trưởng');
  ok(dong('2026-12-11', 'SM-02')?.item_code === null, 'máy không sửa mã → vẫn theo tự động');
  await post({ date: '2026-12-10', machine_code: 'CT-01', reason_code: 'NM', item_code: '080290-FM6R-D' });
  ok(dong('2026-12-11', 'CT-01')?.item_code === '080290-FM6R-D', 'sửa mã ngày nguồn → dòng tự chép hôm nay đi theo');
  await post({ date: '2026-12-10', machine_code: 'CT-01', reason_code: 'BD' });
  ok(dong('2026-12-11', 'CT-01')?.item_code === '080290-FM6R-D', 'sửa lý do (không gửi mã) → không xoá mã dòng tự chép');

  // ── 5b. NP nhiều ngày liền: mã SX sau cùng tự lấy lại mỗi ngày (anh Hữu 11/12/2026) ──
  console.log('5b. NP nhiều ngày');
  nap(); datGio('2026-12-10T15:40');
  datPhien(RL);
  await post({ date: '2026-12-10', machine_code: 'RL-02', reason_code: 'NP', item_code: '050125-AM1Z-H' });
  datGio('2026-12-11T08:00');
  await get('date=2026-12-11');
  ok(dong('2026-12-11', 'RL-02')?.reason_code === 'NP' && dong('2026-12-11', 'RL-02')?.item_code === '050125-AM1Z-H',
    'hôm sau vẫn NP → tự lấy lại mã ngày cũ', dong('2026-12-11', 'RL-02'));
  datGio('2026-12-12T08:00');
  await get('date=2026-12-12');
  ok(dong('2026-12-12', 'RL-02')?.reason_code === 'NP' && dong('2026-12-12', 'RL-02')?.item_code === '050125-AM1Z-H',
    'ngày thứ 3 vẫn NP → vẫn mã đó', dong('2026-12-12', 'RL-02'));

  // ── 6. Giao diện (đọc nguồn) ──
  console.log('6. Giao diện');
  const src = readFileSync('components/StopReasonsView.tsx', 'utf8');
  ok(src.includes("const CO_MA_HANG = new Set(['RL', 'SM', 'CT']);"), 'chỉ RL/SM/CT có ô Mã hàng');
  ok(src.includes("setItemText(cur?.item_code || autoItems[machine]?.item_code || '')"), 'mở máy: mã tổ trưởng > mã tự động');
  ok(src.includes('item_code: v && v !== autoItems[machine]?.item_code ? v : null'), 'trùng mã tự động → lưu null');
  ok(src.includes('Dùng lại mã tự động'), 'nút ↺ về mã tự động');

  Date.now = goc;
  console.log(`\nKẾT QUẢ: ${pass} đạt · ${fail} lỗi`);
  process.exit(fail ? 1 : 0);
}
void main();
