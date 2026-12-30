-- ============================================================
-- Migration 41: KIỂM KÊ LINE (nguyên liệu + phụ liệu washer) trên điện thoại — anh Hữu chốt 30/12/2026
--
-- App chính (NVL → Kiểm kê, Phụ liệu → Kiểm kê) mở ver kiểm kê Line → tài khoản qlsx và anh Cường nhập từng cuộn / từng thùng
-- → bấm Gửi → app chính chốt. Nguyên liệu và phụ liệu là 2 ver riêng, mở được cùng lúc; mỗi kho mỗi lúc chỉ 1 ver mở.
-- Dữ liệu lâu dài nằm ở app chính; đây chỉ là hộp thư.
--
-- Chỉ THÊM 2 bảng mới, không đụng bảng nào đang có. Chạy lại nhiều lần vẫn an toàn.
-- ⚠ Chạy trên Supabase SQL Editor TRƯỚC khi đưa bản mới lên.
-- ============================================================

CREATE TABLE IF NOT EXISTS line_kk (
  id           int PRIMARY KEY,                     -- id ver bên app chính (chung 1 dãy cho cả 2 kho)
  kho          text NOT NULL CHECK (kho IN ('nvl', 'aux')),
  so_ver       int  NOT NULL,
  ngay         date NOT NULL,
  status       text NOT NULL DEFAULT 'mo' CHECK (status IN ('mo', 'dong')),
  sent_at      timestamptz,                         -- đã bấm Gửi; thêm / sửa / xoá dòng → về NULL, phải Gửi lại
  sent_by_name text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_line_kk_dang_mo ON line_kk (kho) WHERE status = 'mo';

-- 1 dòng = 1 cuộn (nguyên liệu, kg) hoặc 1 thùng / 1 chỗ (washer, EA; nhập kg thì giữ cả kg và trọng lượng 1 EA đã dùng để đổi)
CREATE TABLE IF NOT EXISTS line_kk_lines (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kk_id           int  NOT NULL REFERENCES line_kk(id) ON DELETE CASCADE,
  khu             text NOT NULL CHECK (khu IN ('hd_may', 'nvl_cho', 'sm_may', 'w_ngoai', 'w_du')),
  may             text,                             -- 'HD-05', 'SM-01'; NULL = không nằm ở máy nào
  item_code       text NOT NULL,
  kg              numeric CHECK (kg > 0),
  ea              bigint  CHECK (ea > 0),
  tl_1ea          numeric,                          -- gam / 1 EA lúc đổi; NULL = đếm thẳng EA hoặc nguyên liệu
  vi_tri          text,
  note            text,
  created_by_name text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (kg IS NOT NULL OR ea IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_line_kk_lines_kk ON line_kk_lines (kk_id);

ALTER TABLE line_kk ENABLE ROW LEVEL SECURITY;       -- như các bảng khác: chỉ khoá máy chủ đọc/ghi
ALTER TABLE line_kk_lines ENABLE ROW LEVEL SECURITY;

-- Kiểm sau khi chạy (phải ra 2 dòng):
SELECT table_name FROM information_schema.tables WHERE table_name IN ('line_kk', 'line_kk_lines') ORDER BY 1;
