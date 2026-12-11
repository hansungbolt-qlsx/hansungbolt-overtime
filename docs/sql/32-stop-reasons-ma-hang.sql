-- ============================================================
-- Migration 32: Mã hàng máy dừng RL/SM/CT (anh Hữu chốt 11/12/2026)
--
-- Tổ trưởng RL thấy mã hàng app chính TỰ TÍNH (mã máy hoàn thành gần nhất trên ERP,
-- luật "máy RL ngoài nhóm đăng ký") và SỬA TAY được khi sai. Bản tổ trưởng > bản tự động
-- khi app chính chốt Lịch sử dừng máy.
--
-- 1. machine_stop_reasons.item_code — mã tổ trưởng sửa tay (NULL = theo mã tự động).
-- 2. machine_auto_items — mã tự động app chính đẩy lên (PUT /api/stop-items, admin),
--    chỉ giữ ~10 ngày gần nhất (route tự xoá ngày cũ).
--
-- Thuần additive: thêm 1 cột cho phép NULL + 1 bảng mới — không sửa/xoá dòng nào.
-- THỨ TỰ: chạy file này TRƯỚC khi đẩy app tăng ca bản có ô Mã hàng. Chạy lại vô hại.
-- ============================================================
ALTER TABLE machine_stop_reasons
  ADD COLUMN IF NOT EXISTS item_code text;

CREATE TABLE IF NOT EXISTS machine_auto_items (
  item_date    date NOT NULL,
  machine_code text NOT NULL,          -- 'RL-02' / 'SM-03' / 'CT-01' — trùng equipments.code
  item_code    text NOT NULL,
  src_date     date,                   -- ngày hoàn thành trên ERP của mã đó
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_date, machine_code)
);

-- Chỉ server (service role) đọc/ghi — giống các bảng khác của app
ALTER TABLE machine_auto_items ENABLE ROW LEVEL SECURITY;

-- Kiểm sau khi chạy (phải ra 2 dòng):
-- SELECT table_name, column_name FROM information_schema.columns
--  WHERE (table_name = 'machine_stop_reasons' AND column_name = 'item_code')
--     OR (table_name = 'machine_auto_items' AND column_name = 'src_date');

-- LÙI LẠI:
-- DROP TABLE IF EXISTS machine_auto_items;
-- ALTER TABLE machine_stop_reasons DROP COLUMN IF EXISTS item_code;
