-- ============================================================
-- Migration 36: Bộ phận SORTING + PACKING (mã `ST`) — anh Hữu 28/12/2026
--
-- - Chỉ nới CHECK cột department của bảng users để nhận thêm 'ST'.
-- - Không đụng employees / equipments / overtime_registrations: tổ này chưa đăng ký tăng ca trên app.
-- - Không thêm, không sửa dòng dữ liệu nào. Chạy lại nhiều lần không sao.
--
-- ⚠ Chạy trên Supabase SQL Editor TRƯỚC khi tạo tài khoản 'ST' đầu tiên.
-- ============================================================
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_department_check;
ALTER TABLE users ADD CONSTRAINT users_department_check
  CHECK (department IS NULL OR department IN ('HD', 'RL', 'QLSX', 'CO', 'ST'));

-- Kiểm sau khi chạy (phải thấy 'ST' trong dòng kết quả):
SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'users_department_check';
