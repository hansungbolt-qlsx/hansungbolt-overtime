import { KK_PACKING, kkSaiCho } from '@/lib/st-kk-server';

export const runtime = 'nodejs';
export const GET = () => kkSaiCho(KK_PACKING);
