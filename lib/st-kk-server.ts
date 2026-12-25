// Hàm phía server dùng chung cho /api/st-kk/* (kiểm kê hàng chờ Sorting, 25/12/2026).
import { supabaseAdmin } from '@/lib/supabase';
import type { StKk } from '@/lib/st-kk';

export const KK_COLS = 'id, so_ver, ngay, status, sent_at, sent_by_name';
export const LINE_COLS = 'id, lot_no, item_code, kg, thung, khu_vuc, note, created_by_name, created_at';
export const DA_DONG = 'Version kiểm kê này đã đóng ở app chính';

export async function kkDangMo(): Promise<{ kk: StKk | null; error?: string }> {
  const { data, error } = await supabaseAdmin.from('st_kk').select(KK_COLS).eq('status', 'mo').maybeSingle();
  return error ? { kk: null, error: error.message } : { kk: (data as StKk | null) ?? null };
}

/** Mọi dòng của 1 version (đọc từng trang 1.000 dòng — giới hạn của Supabase). */
export async function dongCua(kkId: number): Promise<{ lines: unknown[]; error?: string }> {
  const out: unknown[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await supabaseAdmin.from('st_kk_lines').select(LINE_COLS).eq('kk_id', kkId)
      .order('created_at').order('id').range(i, i + 999);
    if (error) return { lines: [], error: error.message };
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return { lines: out };
  }
}

/** Sắp thay đổi dòng: version phải còn mở; đã Gửi thì về "chưa gửi" để app chính không chốt số cũ. */
export async function moDeSua(kkId: number): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from('st_kk')
    .update({ sent_at: null, sent_by_name: null, updated_at: new Date().toISOString() })
    .eq('id', kkId).eq('status', 'mo').select('id');
  if (error) return error.message;
  return data && data.length ? null : DA_DONG;
}
