-- ============================================================
-- Migration 42: TÁCH KIỂM KÊ HD / RL + QUÉT TEM Ở KIỂM KÊ LINE — anh Hữu yêu cầu 30/12/2026
--
-- 1. cd_kk có thêm bộ phận: HD và RL mỗi bên 1 version riêng, mở được cùng lúc. NULL = version ghép HD + RL cũ (giữ nguyên để xem lại).
-- 2. line_kk_lines có thêm số cuộn / số LOT đã quét.
--
-- Chỉ thêm 2 cột và thay 1 khoá "mỗi lúc 1 version mở". Không đổi dòng dữ liệu nào. Chạy lại nhiều lần vẫn an toàn.
-- Chạy trên Supabase SQL Editor TRƯỚC khi đưa bản mới lên; bản đang chạy vẫn dùng bình thường.
-- ============================================================

ALTER TABLE cd_kk ADD COLUMN IF NOT EXISTS bo_phan text CHECK (bo_phan IN ('HD', 'RL'));
CREATE UNIQUE INDEX IF NOT EXISTS uq_cd_kk_dang_mo_bp ON cd_kk (COALESCE(bo_phan, '')) WHERE status = 'mo';
DROP INDEX IF EXISTS uq_cd_kk_dang_mo;

ALTER TABLE line_kk_lines ADD COLUMN IF NOT EXISTS ma_quet text;

-- Kiểm sau khi chạy (phải ra 2 dòng):
SELECT table_name, column_name FROM information_schema.columns
WHERE (table_name = 'cd_kk' AND column_name = 'bo_phan') OR (table_name = 'line_kk_lines' AND column_name = 'ma_quet') ORDER BY 1;
