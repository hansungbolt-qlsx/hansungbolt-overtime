// KIỂM KÊ CÔNG ĐOẠN HD + RL (anh Hữu 29/12/2026) — cách làm: lib/cd-kk-server.ts
import { cdGet, cdGui, cdPut } from '@/lib/cd-kk-server';

export const runtime = 'nodejs';

export const GET = (req: Request) => cdGet(req);
export const PUT = (req: Request) => cdPut(req);
export const POST = (req: Request) => cdGui(req);
