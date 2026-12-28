'use client';

// Hàng chờ Coating cho tổ Coating (anh Hữu 28/12/2026): mỗi 2 phút hỏi app 1 lần, chỉ tải danh sách khi có bản mới.
import { useCallback, useEffect, useRef, useState } from 'react';
import { kiemPhien } from '@/lib/dang-nhap-do';
import { choCoating, type LotCho } from '@/lib/st-nhap';

export function useCoCho() {
  const [lots, setLots] = useState<LotCho[] | null>(null);
  const [coDl, setCoDl] = useState(false);
  const [nhip, setNhip] = useState<string | null | undefined>(undefined);
  const [bayGio, setBayGio] = useState(() => Date.now());
  const [err, setErr] = useState('');
  const ver = useRef('');
  const load = useCallback(async () => {
    try {
      const r = kiemPhien(await fetch(`/api/co-cho?ver=${ver.current}`, { cache: 'no-store' }));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Không tải được, thử lại');
      if (j.co !== undefined) { setLots(j.co && choCoating(j.co)); setCoDl(true); ver.current = j.co ? j.ver : ''; }
      setNhip(j.nhip); setBayGio(Date.now()); setErr('');
    } catch (e) { setNhip((n) => n ?? null); setErr((e as Error).message || 'Không tải được, thử lại'); }
  }, []);
  useEffect(() => {
    void load();
    const f = () => { if (document.visibilityState === 'visible') void load(); };
    const t = setInterval(f, 120_000);
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [load]);
  return { lots, coDl, nhip, bayGio, err, load };
}
