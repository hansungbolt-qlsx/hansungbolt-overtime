-- ============================================================
-- Migration 40: KIỂM KÊ CÔNG ĐOẠN HD + RL trên điện thoại — anh Hữu chốt 29/12/2026
--
-- App chính (Công đoạn → Kiểm kê) mở version → tổ trưởng HD, RL quét phiếu di chuyển, nhập kg từng thùng
-- → mỗi bên bấm Gửi riêng → app chính chốt + in Excel. Mỗi lúc chỉ 1 version mở.
-- Dữ liệu lâu dài nằm ở app chính; đây chỉ là hộp thư.
--
-- Chỉ THÊM 2 bảng mới, không đụng bảng nào đang có. Chạy lại nhiều lần vẫn an toàn.
-- ⚠ Chạy trên Supabase SQL Editor TRƯỚC khi đưa bản mới lên.
-- ============================================================

CREATE TABLE IF NOT EXISTS cd_kk (
  id         int PRIMARY KEY,                       -- id version bên app chính
  so_ver     int  NOT NULL,
  ngay       date NOT NULL,
  status     text NOT NULL DEFAULT 'mo' CHECK (status IN ('mo', 'dong')),
  gui_hd_at  timestamptz,                           -- HD đã bấm Gửi; HD sửa / quét thêm → về NULL, phải Gửi lại
  gui_hd_by  text,
  gui_rl_at  timestamptz,
  gui_rl_by  text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cd_kk_dang_mo ON cd_kk (status) WHERE status = 'mo';

-- 1 dòng = 1 thùng. KHÔNG có khoá trùng theo chỉ thị: nhiều thùng cùng 1 chỉ thị là bình thường
CREATE TABLE IF NOT EXISTS cd_kk_lines (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kk_id           int  NOT NULL REFERENCES cd_kk(id) ON DELETE CASCADE,
  bo_phan         text NOT NULL CHECK (bo_phan IN ('HD', 'RL')),
  khu             text NOT NULL CHECK (khu IN ('hd_may', 'hd_ngoai', 'rl_may', 'rl_ngoai', 'ct')),
  may             text,                             -- 'HD-05'; NULL = không nằm ở máy nào
  saeji           text,                             -- số chỉ thị 9 số '202612100'; NULL = thùng không có phiếu
  item_code       text NOT NULL,
  kg              numeric NOT NULL CHECK (kg > 0),
  vi_tri          text,
  note            text,
  created_by_name text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cd_kk_lines_kk ON cd_kk_lines (kk_id, bo_phan);

ALTER TABLE cd_kk ENABLE ROW LEVEL SECURITY;         -- như các bảng khác: chỉ khoá máy chủ đọc/ghi
ALTER TABLE cd_kk_lines ENABLE ROW LEVEL SECURITY;

-- Kiểm sau khi chạy (phải ra 2 dòng):
SELECT table_name FROM information_schema.tables WHERE table_name IN ('cd_kk', 'cd_kk_lines') ORDER BY 1;
