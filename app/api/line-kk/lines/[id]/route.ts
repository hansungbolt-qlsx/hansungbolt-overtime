import { lineSua, lineXoa } from '@/lib/line-kk-server';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = async (req: Request, { params }: Ctx) => lineSua((await params).id, req);
export const DELETE = async (_req: Request, { params }: Ctx) => lineXoa((await params).id);
