import { KK_COATING, kkDanhSach } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

export const GET = () => kkDanhSach(KK_COATING);
