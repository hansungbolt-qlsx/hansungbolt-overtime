-- ============================================================
-- Migration 37: KIỂM KÊ HÀNG CHỜ COATING trên điện thoại — anh Hữu chốt 28/12/2026
--
-- App chính mở version kiểm kê (lưu cứng danh sách chờ) → đẩy sang đây → điện thoại quét tem từng thùng
-- → bấm Gửi → app chính so sánh rồi Chốt. Muốn kiểm lại = app chính mở version mới. Mỗi lúc chỉ 1 version mở.
-- Dữ liệu lâu dài nằm ở app chính; đây chỉ là hộp thư.
--
-- Chỉ THÊM 2 bảng mới, không đụng bảng nào đang có. Chạy lại nhiều lần vẫn an toàn.
-- ⚠ Chạy trên Supabase SQL Editor TRƯỚC khi đưa bản mới lên.
-- ============================================================

CREATE TABLE IF NOT EXISTS co_kk (
  id           int PRIMARY KEY,                       -- id version bên app chính
  so_ver       int  NOT NULL,
  ngay         date NOT NULL,
  status       text NOT NULL DEFAULT 'mo' CHECK (status IN ('mo', 'dong')),
  sent_at      timestamptz,                           -- đã bấm Gửi; sửa / quét thêm → về NULL, phải Gửi lại
  sent_by_name text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_co_kk_dang_mo ON co_kk (status) WHERE status = 'mo';

-- 1 dòng = 1 thùng đã quét (1 LOT tách 2 thùng → 2 dòng, thung = 1, 2)
CREATE TABLE IF NOT EXISTS co_kk_lines (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kk_id           int  NOT NULL REFERENCES co_kk(id) ON DELETE CASCADE,
  lot_no          text,                               -- '2612080064'; NULL = thùng mất tem
  item_code       text,
  kg              numeric NOT NULL CHECK (kg > 0),
  thung           int  NOT NULL DEFAULT 1,
  khu_vuc         text,
  note            text,
  created_by_name text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_co_kk_lines_thung ON co_kk_lines (kk_id, lot_no, thung) WHERE lot_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_co_kk_lines_kk ON co_kk_lines (kk_id);

ALTER TABLE co_kk ENABLE ROW LEVEL SECURITY;           -- như các bảng khác: chỉ khoá máy chủ đọc/ghi
ALTER TABLE co_kk_lines ENABLE ROW LEVEL SECURITY;

-- Kiểm sau khi chạy (phải ra 2 dòng):
SELECT table_name FROM information_schema.tables WHERE table_name IN ('co_kk', 'co_kk_lines') ORDER BY 1;
