-- ============================================================
-- Migration 43: GHI CHÚ CHO MỖI VER KIỂM KÊ (chính thức / test) — anh Hữu yêu cầu 30/12/2026
--
-- Thêm 1 cột ghi_chu vào 5 bảng ver kiểm kê: Sorting, Packing, Coating, HD + RL, Line.
-- Chỉ thêm cột trống. Không đổi dòng dữ liệu nào, không ảnh hưởng ver đang mở. Chạy lại nhiều lần vẫn an toàn.
-- Chạy trên Supabase SQL Editor TRƯỚC khi đưa bản mới lên; bản đang chạy vẫn dùng bình thường.
-- ============================================================

ALTER TABLE st_kk   ADD COLUMN IF NOT EXISTS ghi_chu text;
ALTER TABLE pk_kk   ADD COLUMN IF NOT EXISTS ghi_chu text;
ALTER TABLE co_kk   ADD COLUMN IF NOT EXISTS ghi_chu text;
ALTER TABLE cd_kk   ADD COLUMN IF NOT EXISTS ghi_chu text;
ALTER TABLE line_kk ADD COLUMN IF NOT EXISTS ghi_chu text;

-- Kiểm sau khi chạy (phải ra 5 dòng):
SELECT table_name, column_name FROM information_schema.columns
WHERE column_name = 'ghi_chu' AND table_name IN ('st_kk', 'pk_kk', 'co_kk', 'cd_kk', 'line_kk') ORDER BY 1;
