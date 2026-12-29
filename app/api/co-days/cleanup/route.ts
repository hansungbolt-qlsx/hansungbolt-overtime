import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';

// Vercel cron — xoá phiếu Sản lượng CO quá 30 ngày (anh Hữu 05/10/2026: app tăng ca chỉ giữ 30 ngày,
// app chính lưu vĩnh viễn). CHỈ xoá phiếu đã về app chính ('received'); phiếu chưa về giữ lại để không mất.
export async function GET(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const cutoff = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  // Coating: còn LOT chưa lên app chính thì giữ cả phiếu (29/12/2026)
  const chua = await supabaseAdmin.from('co_day_lines').select('slip_id, co_day_slips!inner(stage)').eq('co_day_slips.stage', '86').is('main_at', null).limit(1000);
  if (chua.error) return NextResponse.json({ error: chua.error.message }, { status: 500 });
  const giu = new Set((chua.data ?? []).map((l) => l.slip_id));
  const cu = await supabaseAdmin.from('co_day_slips').select('id, stage, status').lt('work_date', cutoff);
  if (cu.error) return NextResponse.json({ error: cu.error.message }, { status: 500 });
  const xoa = (cu.data ?? []).filter((s) => (s.stage === '86' ? !giu.has(s.id) : s.status === 'received')).map((s) => s.id);
  const { data, error } = xoa.length ? await supabaseAdmin.from('co_day_slips').delete().in('id', xoa).select('id') : { data: [], error: null };
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, cutoff, deleted: data?.length ?? 0 });
}
