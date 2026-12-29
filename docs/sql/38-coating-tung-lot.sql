-- ============================================================
-- Migration 38: COATING GỬI TỪNG LOT THEO THỜI GIAN THỰC (anh Hữu 29/12/2026)
--
-- Lưu LOT nào thì app chính tự lấy LOT đó trong khoảng 1 phút, bỏ nút Gửi cuối ngày của Coating (A/B 84 giữ nguyên).
--   main_at  = lúc app chính đã ghi dòng này. Rỗng = chưa lên (máy chủ tắt thì đợi, bật máy tự lên). Đã lên thì điện thoại chỉ xem.
--   main_loi = câu app chính từ chối dòng này (hiện trên điện thoại).
-- Chỉ thêm 2 cột + 1 chỉ mục, không xoá / đổi dữ liệu cũ. Bản app đang chạy không dùng 2 cột này nên chạy trước lúc nào cũng được.
-- ⚠ Chạy trên Supabase SQL Editor TRƯỚC khi đưa bản mới lên. Chạy lại nhiều lần không sao.
-- ============================================================
ALTER TABLE co_day_lines ADD COLUMN IF NOT EXISTS main_at  timestamptz;
ALTER TABLE co_day_lines ADD COLUMN IF NOT EXISTS main_loi text;

-- Dòng của phiếu app chính ĐÃ NHẬN (hoặc đã xoá rồi trả về) thì coi như đã lên
UPDATE co_day_lines l SET main_at = COALESCE(s.received_at, now())
  FROM co_day_slips s WHERE s.id = l.slip_id AND s.stage = '86' AND (s.status = 'received' OR s.last_error LIKE 'App chính đã xoá%') AND l.main_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_co_day_lines_chua_len ON co_day_lines (created_at) WHERE main_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_co_day_lines_lot ON co_day_lines (lot_no);

-- Kiểm sau khi chạy: liệt kê phiếu Coating còn dòng chưa lên app chính. Bình thường chỉ có hôm nay (hoặc không dòng nào).
SELECT s.work_date, s.status, s.last_error, count(*) AS so_lot, sum(l.weight_kg) AS kg
  FROM co_day_lines l JOIN co_day_slips s ON s.id = l.slip_id
 WHERE s.stage = '86' AND l.main_at IS NULL GROUP BY 1, 2, 3 ORDER BY 1;
