import { KK_PACKING, dongThem } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

export const POST = (req: Request) => dongThem(KK_PACKING, req);
