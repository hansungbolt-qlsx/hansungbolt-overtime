import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getSession } from '@/lib/auth-server';
import { isISODate } from '@/lib/co-day';

export const runtime = 'nodejs';

// COATING TỪNG LOT (anh Hữu 29/12/2026) — CHỈ app chính (admin) gọi. Dòng chưa lên được trả trong nhịp mỗi phút /api/st-nhap { viec: 'lay' }.
//   GET ?tu=YYYY-MM-DD   mọi dòng Coating từ ngày đó, để app chính đối chiếu mỗi ngày 1 lần
//   PUT { nhan: [{ id, ver, ok, loi }], doi: [{ viec: 'sua' | 'xoa', id, … }], gui_lai: [id] } → { mat: [id] }
//     nhan    = dòng app chính đã ghi (ok) hoặc từ chối. ver = updated_at lúc app chính đọc: điện thoại sửa chen vào thì không đánh dấu, phút sau đi lại
//     mat     = dòng app chính vừa ghi mà điện thoại đã xoá mất → app chính bỏ theo
//     doi     = app chính sửa / xoá dòng đã lên → chép theo
//     gui_lai = dòng ghi là đã lên mà app chính không có → cho đi lại
type Nhan = { id: string; ver: string; ok: boolean; loi: string | null };
type Doi = { viec: string; id: string; machine?: string; weight_kg?: number; employee_name?: string | null; note?: string | null };
const loi = (m: string, s = 500) => NextResponse.json({ error: m }, { status: s });

async function lanLuot<T>(ds: T[], f: (x: T) => Promise<void>) {
  for (let i = 0; i < ds.length; i += 20) await Promise.all(ds.slice(i, i + 20).map(f));
}

export async function GET(req: Request) {
  if ((await getSession())?.role !== 'admin') return loi('Chỉ app chính được đọc', 403);
  const tu = new URL(req.url).searchParams.get('tu');
  if (!isISODate(tu)) return loi('Sai tu (YYYY-MM-DD)', 400);
  const s = await supabaseAdmin.from('co_day_slips').select('id, work_date').eq('stage', '86').gte('work_date', tu);
  if (s.error) return loi(s.error.message);
  const ngay = new Map((s.data ?? []).map((x) => [x.id, x.work_date as string]));
  const dong: unknown[] = [];
  const ids = [...ngay.keys()];
  for (let i = 0; i < ids.length; i += 10) {         // Supabase trả tối đa 1.000 dòng mỗi lượt
    const l = await supabaseAdmin.from('co_day_lines').select('id, slip_id, seq_no, machine, lot_no, weight_kg, main_at, created_at, updated_at').in('slip_id', ids.slice(i, i + 10)).limit(1000);
    if (l.error) return loi(l.error.message);
    if (l.data.length >= 1000) return loi('Quá nhiều dòng trong 10 ngày, không đối chiếu được');
    for (const r of l.data) dong.push({ ...r, work_date: ngay.get(r.slip_id) });
  }
  return NextResponse.json({ dong });
}

export async function PUT(req: Request) {
  if ((await getSession())?.role !== 'admin') return loi('Chỉ app chính được ghi', 403);
  const b = (await req.json().catch(() => null)) as { nhan?: Nhan[]; doi?: Doi[]; gui_lai?: string[] } | null;
  if (!b) return loi('Thiếu dữ liệu', 400);
  const now = new Date().toISOString();
  const mat: string[] = [], hong: string[] = [], phieu = new Set<string>();
  const ghi = (e: { message: string } | null) => { if (e) hong.push(e.message); return !e; };

  await lanLuot(b.nhan ?? [], async (n) => {
    const u = await supabaseAdmin.from('co_day_lines').update(n.ok ? { main_at: now, main_loi: null } : { main_loi: (n.loi ?? 'Lỗi không rõ').slice(0, 300) })
      .eq('id', n.id).eq('updated_at', n.ver).is('main_at', null).select('slip_id');
    if (!ghi(u.error)) return;
    if (u.data!.length) { phieu.add(u.data![0].slip_id); return; }
    if (!n.ok) return;
    const c = await supabaseAdmin.from('co_day_lines').select('id').eq('id', n.id).maybeSingle();
    if (ghi(c.error) && !c.data) mat.push(n.id);
  });

  const doi = b.doi ?? [];
  let nv: { id: string; full_name: string }[] = [];
  if (doi.some((d) => d.viec === 'sua')) {
    const e = await supabaseAdmin.from('employees').select('id, full_name').eq('department', 'CO');
    if (e.error) return loi(e.error.message);
    nv = e.data ?? [];
  }
  await lanLuot(doi, async (d) => {
    if (d.viec === 'xoa') { ghi((await supabaseAdmin.from('co_day_lines').delete().eq('id', d.id)).error); return; }
    if (d.viec !== 'sua') return;
    const ten = (d.employee_name ?? '').trim();
    const u = await supabaseAdmin.from('co_day_lines').update({
      machine: d.machine, weight_kg: d.weight_kg, note: d.note || null, employee_name: ten || null,
      employee_id: nv.find((e) => e.full_name.trim().toUpperCase() === ten.toUpperCase())?.id ?? null, main_at: now, main_loi: null, updated_at: now,
    }).eq('id', d.id).select('slip_id');
    if (ghi(u.error) && u.data!.length) phieu.add(u.data![0].slip_id);
  });
  if (b.gui_lai?.length) ghi((await supabaseAdmin.from('co_day_lines').update({ main_at: null }).in('id', b.gui_lai)).error);

  // Phiếu ngày không còn dòng nào chưa lên → 'received' (để cron dọn sau 30 ngày). updated_at đổi giữa chừng = vừa có dòng mới → để phút sau.
  await lanLuot([...phieu], async (id) => {
    const s = await supabaseAdmin.from('co_day_slips').select('updated_at').eq('id', id).maybeSingle();
    if (!ghi(s.error) || !s.data) return;
    const c = await supabaseAdmin.from('co_day_lines').select('id').eq('slip_id', id).is('main_at', null).limit(1);
    if (!ghi(c.error) || c.data!.length) return;
    ghi((await supabaseAdmin.from('co_day_slips').update({ status: 'received', synced_at: now, received_at: now, last_error: null }).eq('id', id).eq('updated_at', s.data.updated_at)).error);
  });
  if (hong.length) return loi(hong[0]);              // app chính gửi lại cả gói phút sau, mọi việc ở trên làm lại không sao
  return NextResponse.json({ ok: true, mat });
}
