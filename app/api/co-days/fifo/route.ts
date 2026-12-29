import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth-server';
import { canEditCoDay } from '@/lib/co-day';
import { lotCuHon } from '@/lib/co-day-server';

export const runtime = 'nodejs';

// GET ?lot=2612110041&ma=100350-F51A-D — FIFO COATING (anh Hữu 29/12/2026): LOT cùng mã về NGÀY TRƯỚC còn chờ Coating.
// Chỉ để nhắc, không chặn lưu (lỡ làm thùng đó rồi). Cùng ngày thì LOT nào trước cũng được.
export async function GET(req: Request) {
  if (!canEditCoDay(await getSession())) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });
  const q = new URL(req.url).searchParams, lot = q.get('lot') ?? '', ma = q.get('ma') ?? '';
  if (!/^\d{10}$/.test(lot) || !ma) return NextResponse.json({ cu: [] });
  return NextResponse.json({ cu: await lotCuHon(lot, ma) }, { headers: { 'cache-control': 'no-store' } });
}
