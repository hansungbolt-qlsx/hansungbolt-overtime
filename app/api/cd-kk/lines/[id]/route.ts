import { cdSua, cdXoa } from '@/lib/cd-kk-server';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = async (req: Request, { params }: Ctx) => cdSua((await params).id, req);
export const DELETE = async (_req: Request, { params }: Ctx) => cdXoa((await params).id);
