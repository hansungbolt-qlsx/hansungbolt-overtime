-- ============================================================
-- Migration 31: machine_stop_reasons — 9 mã dừng máy (anh Hữu chốt 09/12/2026)
--
-- Thêm 'WD' (Wait, Delay — họp, đào tạo có kế hoạch) và 'BD' (Breakdown — hư máy)
-- vào danh sách mã được phép. CHỈ NỚI ràng buộc: không sửa / xoá dòng nào,
-- dữ liệu cũ (7 mã) vẫn hợp lệ. Dùng chung HD + RL.
--
-- THỨ TỰ: chạy file này TRƯỚC khi đẩy app tăng ca bản 9 nút.
-- ============================================================
ALTER TABLE machine_stop_reasons
  DROP CONSTRAINT IF EXISTS machine_stop_reasons_reason_code_check;
ALTER TABLE machine_stop_reasons
  ADD CONSTRAINT machine_stop_reasons_reason_code_check
  CHECK (reason_code IN ('NP', 'MT', 'WD', 'NW', 'NM', 'NR', 'ST', 'BD', 'ETC'));

-- Kiểm sau khi chạy (phải ra 1 dòng có đủ 9 mã):
-- SELECT pg_get_constraintdef(oid) FROM pg_constraint
--  WHERE conname = 'machine_stop_reasons_reason_code_check';

-- LÙI LẠI (chỉ chạy được khi CHƯA có dòng WD/BD nào):
-- ALTER TABLE machine_stop_reasons DROP CONSTRAINT IF EXISTS machine_stop_reasons_reason_code_check;
-- ALTER TABLE machine_stop_reasons ADD CONSTRAINT machine_stop_reasons_reason_code_check
--   CHECK (reason_code IN ('NW', 'NM', 'NP', 'NR', 'MT', 'ST', 'ETC'));
