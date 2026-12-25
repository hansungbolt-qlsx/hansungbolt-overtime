// KIỂM KÊ HÀNG CHỜ PACKING (anh Hữu 25/12/2026) — cách làm: lib/st-kk-server.ts
import { KK_PACKING, kkGet, kkGui, kkPut } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

export const GET = (req: Request) => kkGet(KK_PACKING, req);
export const PUT = (req: Request) => kkPut(KK_PACKING, req);
export const POST = (req: Request) => kkGui(KK_PACKING, req);
