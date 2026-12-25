// KIỂM KÊ HÀNG CHỜ SORTING (anh Hữu 25/12/2026) — cách làm: lib/st-kk-server.ts
import { KK_SORTING, kkGet, kkGui, kkPut } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

export const GET = (req: Request) => kkGet(KK_SORTING, req);
export const PUT = (req: Request) => kkPut(KK_SORTING, req);
export const POST = (req: Request) => kkGui(KK_SORTING, req);
