import { KK_SORTING, dongThem } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

export const POST = (req: Request) => dongThem(KK_SORTING, req);
