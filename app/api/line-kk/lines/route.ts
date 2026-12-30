import { lineThem } from '@/lib/line-kk-server';

export const runtime = 'nodejs';

export const POST = (req: Request) => lineThem(req);
