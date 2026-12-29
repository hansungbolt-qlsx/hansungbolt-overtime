-- 39: cho phép tệp 'co_cu' (sổ LOT đã Coating app chính gửi sang, để hỏi khi nhập trùng quá 30 ngày). Không đổi dữ liệu.
ALTER TABLE st_nhap_tep DROP CONSTRAINT IF EXISTS st_nhap_tep_ten_check;
ALTER TABLE st_nhap_tep ADD CONSTRAINT st_nhap_tep_ten_check CHECK (ten IN ('lot', 'dong', 'nhip', 'co_cu'));
-- Kiểm: phải ra 1 dòng có chữ 'co_cu'
SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'st_nhap_tep_ten_check';
