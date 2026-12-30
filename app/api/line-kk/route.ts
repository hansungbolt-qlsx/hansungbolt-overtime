// KIỂM KÊ LINE nguyên liệu + washer (anh Hữu 30/12/2026) — cách làm: lib/line-kk-server.ts
import { lineGet, lineGui, linePut } from '@/lib/line-kk-server';

export const runtime = 'nodejs';

export const GET = (req: Request) => lineGet(req);
export const PUT = (req: Request) => linePut(req);
export const POST = (req: Request) => lineGui(req);
