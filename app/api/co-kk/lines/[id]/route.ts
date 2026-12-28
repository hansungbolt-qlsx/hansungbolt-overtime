import { KK_COATING, dongSua, dongXoa } from '@/lib/st-kk-server';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = async (req: Request, { params }: Ctx) => dongSua(KK_COATING, (await params).id, req);
export const DELETE = async (_req: Request, { params }: Ctx) => dongXoa(KK_COATING, (await params).id);
