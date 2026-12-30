import { cdDanhSach } from '@/lib/cd-kk-server';

export const runtime = 'nodejs';

export const GET = (req: Request) => cdDanhSach(req);
