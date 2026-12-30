import { lineDanhMuc } from '@/lib/line-kk-server';

export const runtime = 'nodejs';

export const GET = (req: Request) => lineDanhMuc(req);
