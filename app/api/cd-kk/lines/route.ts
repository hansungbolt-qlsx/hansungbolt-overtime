import { cdThem } from '@/lib/cd-kk-server';

export const runtime = 'nodejs';

export const POST = (req: Request) => cdThem(req);
