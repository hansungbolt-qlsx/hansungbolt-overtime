// NHẬP LIỆU GIA CÔNG 70/80 — phần agent (anh Hữu chốt 14/10/2026). Tách module để KIỂM ĐƯỢC chỗ nối 2 app
// (bài kiểm: print-agent/thu-gia-cong.mjs — Supabase giả + app chính trên bản sao DB).
//
// Điện thoại (qlsx) → bảng gc_slips → agent đẩy sang APP CHÍNH /api/ot/gc-phieu (huu duyệt, Đẩy ERP) → trạng thái
// agent ghi ngược về gc_slips. Danh sách chỉ thị chờ đặt + thùng chờ về: 1 file plan-files/gc-guong.json CHỈ KHI ĐỔI.
// Mục tiêu anh chốt: mọi chỉ số gói Free < 50 % ⇒ nhận phiếu qua Realtime (agent.js), ghi ngược THẲNG Supabase
// (không qua Vercel) và chỉ khi đổi, trạng thái duyệt đọc app chính trên máy này (không tốn gói Free).
import { createHash } from 'crypto';

export function taoGcSync({ sb, mainGet, mainPost, upload, docYeuCau = async () => null, gioLam = () => true,
  log = console.log, logLoi = console.error }) {
  let fpGuong = '';
  let ycDaXuLy = null;       // mã yêu cầu "Đồng bộ ERP" (điện thoại) đã làm — mỗi mã làm đúng 1 lần
  const daBao = new Map();   // uid → 'trạng thái|version' đã ghi về Supabase

  // ep (nút "Đồng bộ ERP"): đẩy kể cả khi không đổi, kèm yc = mã yêu cầu ⇒ điện thoại biết yêu cầu của mình đã xong.
  async function dayGuong({ ep = false, yc = null, ycLoi = null } = {}) {
    if (!ep && !gioLam()) return false;
    const d = await mainGet('/api/ot/gc-guong');
    // thung_cho (12/11/2026): thùng 70 đã về chưa xuất 80 — màn Đặt CĐ 80 chọn nhanh (app chính cũ chưa có → [])
    const thung = d.thung_cho || [];
    const fp = createHash('sha1').update(JSON.stringify([d.ncc, d.cho_dat, d.cho_ve, thung])).digest('hex');
    if (!ep && fp === fpGuong) return false;
    await upload('plan-files', 'gc-guong.json',
      JSON.stringify({ at: new Date().toISOString(), ...(yc ? { yc, yc_loi: ycLoi } : {}),
        ncc: d.ncc, cho_dat: d.cho_dat, cho_ve: d.cho_ve, thung_cho: thung }));
    fpGuong = fp;
    log(`Gia công: gương ${d.cho_dat.length} chỉ thị chờ đặt · ${d.cho_ve.length} thùng chờ về · ${thung.length} thùng 70 chờ xuất 80 · ${d.ncc.length} NCC`);
    return true;
  }

  async function dayPhieu() {
    const rows = await sb('gc_slips?status=eq.pending&synced_at=is.null'
      + '&select=uid,loai,cong_doan,ncc,lines,note,created_by_name,sent_at&order=sent_at.asc&limit=20');
    let n = 0;
    for (const s of rows) {
      const payload = { uid: s.uid, loai: s.loai, cong_doan: s.cong_doan, ncc: s.ncc, nguoi_gui: s.created_by_name,
        gui_luc: s.sent_at, ghi_chu: s.note, dong: s.lines };
      const { status, json: j } = await mainPost('/api/ot/gc-phieu', payload);
      const q = `gc_slips?uid=eq.${encodeURIComponent(s.uid)}&status=eq.pending`;   // người dùng đã sửa lại → không đè
      const now = new Date().toISOString();
      if (status === 200 && j.ok) {
        await sb(q, { method: 'PATCH', body: { synced_at: now, last_error: null, main_version: j.version ?? null } });
        log(`Gia công: phiếu ${s.uid} → app chính #${j.id}`);
        n++;
      } else if (status === 422) {             // lỗi nghiệp vụ: trả về điện thoại để sửa, không thử lại
        const ly = `App chính không nhận: ${j.detail || 'dữ liệu không hợp lệ'}`.slice(0, 480);
        await sb(q, { method: 'PATCH', body: { status: 'rejected', reject_reason: ly, last_error: ly, synced_at: now } });
        logLoi(`Gia công: phiếu ${s.uid} bị app chính từ chối: ${ly}`);
      } else {
        logLoi(`Gia công: đẩy ${s.uid} lỗi HTTP ${status} — giữ trong hàng chờ`);
      }
    }
    return n;
  }

  async function keoTrangThai() {
    const d = await mainGet('/api/ot/gc-phieu-trang-thai?ngay=14');
    const MAP = { approved: 'approved', pushing: 'approved', pushed: 'pushed', rejected: 'rejected' };
    let n = 0;
    for (const p of d.phieu || []) {
      const st = MAP[p.trang_thai];
      if (!st) continue;                         // pending: điện thoại đã là 'pending'
      const mark = `${st}|${p.version}|${p.erp_tt ?? ''}|${p.erp_bao ?? ''}`;   // ERP đã xoá (phương án ③) cũng là "đổi"
      if (daBao.get(p.uid) === mark) continue;
      await sb(`gc_slips?uid=eq.${encodeURIComponent(p.uid)}&status=in.(pending,approved,pushed)`, {
        method: 'PATCH', body: { status: st, reject_reason: p.ly_do_tra ?? null, approved_by: p.duyet_boi ?? null,
          approved_at: p.duyet_luc ?? null, erp_ref: p.erp_ref ?? null, main_version: p.version ?? null,
          last_error: st === 'pushed' ? (p.erp_bao ?? null) : undefined } });
      daBao.set(p.uid, mark);
      n++;
    }
    return n;
  }

  // Nút "Đồng bộ ERP" trên điện thoại (10/12/2026): điện thoại ghi plan-files/gc-guong-yeu-cau.json {yc, luc} qua Vercel →
  // agent thấy mã mới → app chính đọc ERP ngay (đủ đơn trọng + NCC 80) → đẩy gương kèm yc. Yêu cầu cũ > 10 phút bỏ qua
  // (agent tắt lâu rồi bật lại không đọc ERP vô cớ). Lần đầu chạy chỉ ghi nhận mã đang có nếu đã cũ.
  async function xuLyYeuCau() {
    const y = await docYeuCau();
    if (!y || !y.yc || y.yc === ycDaXuLy) return false;
    ycDaXuLy = y.yc;
    if (!(Date.now() - Date.parse(y.luc || 0) < 10 * 60_000)) return false;
    let loi = null;
    try {
      const { status, json: j } = await mainPost('/api/ot/gc-guong/dong-bo', {});
      if (status !== 200 || !j.ok) loi = `App chính đồng bộ lỗi: ${j.loi || j.detail || 'HTTP ' + status}`;
    } catch (e) { loi = `Không gọi được app chính: ${e.message}`; }
    await dayGuong({ ep: true, yc: y.yc, ycLoi: loi });
    (loi ? logLoi : log)(`Gia công: yêu cầu đồng bộ ERP ${y.yc} từ điện thoại — ${loi || 'xong'}`);
    return true;
  }

  return { dayGuong, dayPhieu, keoTrangThai, xuLyYeuCau };
}
