// Cờ "đang nhập dở" (anh Hữu 04/11/2026) — để TaiBanMoi KHÔNG tự tải lại trang khi tổ trưởng
// đang nhập phiếu chưa gửi/lưu (tải lại là mất sạch). Mỗi màn có dữ liệu chưa lưu tự bật/tắt cờ của mình.
const dangDo = new Set<string>();

export function datDangNhapDo(ten: string, bat: boolean): void {
  if (bat) dangDo.add(ten);
  else dangDo.delete(ten);
}

/** Chuyển mục / tab khi màn Sorting, kiểm kê đang nhập dở → hỏi lại (26/12/2026). true = được chuyển. */
export function choRoiSorting(): boolean {
  return ![...dangDo].some((t) => t.startsWith('st-') || t.startsWith('cd-')) || window.confirm('Đang nhập dở, chưa lưu. Chuyển mục sẽ mất phần đang nhập. Vẫn chuyển?');
}

/** Phiên hết hạn: middleware chuyển API sang /login → báo đúng việc phải làm, không để "thử lại" mãi. */
export function kiemPhien(r: Response): Response {
  if (r.redirected || r.status === 405) throw new Error('Hết phiên đăng nhập. Tải lại trang để đăng nhập, phần đang nhập chưa được lưu');
  return r;
}

export function coDangNhapDo(): boolean {
  return dangDo.size > 0;
}
