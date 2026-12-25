-- ============================================================
-- Migration 34: NHẬP SẢN LƯỢNG SORTING trên điện thoại — anh Hữu chốt 25/12/2026
--
-- Điện thoại lưu lệnh nhập / sửa / xoá phiếu vào đây → app chính lấy mỗi phút, ghi phiếu, trả số phiếu hoặc lý do từ chối.
-- Phiếu thật chỉ nằm ở app chính; đây chỉ là hộp thư, lệnh xong quá 14 ngày tự dọn.
--
-- Chỉ THÊM 2 bảng mới, không đụng bảng nào đang có. Chạy lại nhiều lần vẫn an toàn.
-- ⚠ Chạy trên Supabase SQL Editor TRƯỚC khi đưa bản mới lên.
-- ============================================================

CREATE TABLE IF NOT EXISTS st_nhap_ops (
  id              uuid PRIMARY KEY,                    -- điện thoại tự sinh: bấm Lưu 2 lần vẫn chỉ 1 lệnh
  viec            text NOT NULL CHECK (viec IN ('them', 'sua', 'xoa')),
  entry_id        int,                                 -- phiếu bên app chính (sửa / xoá)
  base_ver        int,                                 -- bản phiếu lúc bấm Sửa; app chính đã sửa bản khác → từ chối
  data            jsonb NOT NULL,
  status          text NOT NULL DEFAULT 'cho' CHECK (status IN ('cho', 'dang', 'xong', 'loi', 'bo')),
  loi             text,                                -- app chính từ chối vì sao
  entry_no        text,                                -- số phiếu app chính cấp
  created_by_name text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  done_at         timestamptz
);
CREATE INDEX IF NOT EXISTS idx_st_nhap_ops_status ON st_nhap_ops (status, created_at);

-- Bản của 2 tệp danh sách (tệp nằm ở Storage) + nhịp gần nhất của app chính
CREATE TABLE IF NOT EXISTS st_nhap_tep (
  ten        text PRIMARY KEY CHECK (ten IN ('lot', 'dong', 'nhip')),
  ver        text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE st_nhap_ops ENABLE ROW LEVEL SECURITY;      -- như các bảng khác: chỉ khoá máy chủ đọc/ghi
ALTER TABLE st_nhap_tep ENABLE ROW LEVEL SECURITY;

-- Kiểm sau khi chạy (phải ra 2 dòng):
SELECT table_name FROM information_schema.tables WHERE table_name IN ('st_nhap_ops', 'st_nhap_tep') ORDER BY 1;
