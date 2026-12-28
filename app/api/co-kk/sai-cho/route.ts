import { KK_COATING, kkSaiCho } from '@/lib/st-kk-server';

export const runtime = 'nodejs';
export const GET = () => kkSaiCho(KK_COATING);
