// KIỂM KÊ HÀNG CHỜ COATING (anh Hữu 28/12/2026) — cách làm: lib/st-kk-server.ts
import { KK_COATING, kkGet, kkGui, kkPut } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

export const GET = (req: Request) => kkGet(KK_COATING, req);
export const PUT = (req: Request) => kkPut(KK_COATING, req);
export const POST = (req: Request) => kkGui(KK_COATING, req);
