'use client';

// Dữ liệu chung của các màn Sorting trên điện thoại (Nhập sản lượng · Hàng cong — anh Hữu 26/12/2026): tải 2 tệp + lệnh đang chờ, gửi lệnh, bỏ lệnh.
import { useCallback, useEffect, useRef, useState } from 'react';
import { kiemPhien } from '@/lib/dang-nhap-do';
import { DuLieuSt, type CongData, type NhapData, type Op, type TepDong, type TepLot } from '@/lib/st-nhap';

export type OpSt = Op<NhapData | CongData>;

export function useStNhap() {
  const [dl, setDl] = useState<DuLieuSt | null>(null);
  const [ops, setOps] = useState<OpSt[]>([]);
  const [nhip, setNhip] = useState<string | null | undefined>(undefined);
  const [bayGio, setBayGio] = useState(() => Date.now());
  const [toi, setToi] = useState('');
  const [nguoi, setNguoi] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const tep = useRef<{ lot?: string; dong?: string; l?: TepLot; d?: TepDong }>({});
  const vuaGui = useRef<Set<string>>(new Set());
  const dangTai = useRef(false);

  const load = useCallback(async () => {
    if (dangTai.current) return;
    dangTai.current = true;
    try {
      const r = kiemPhien(await fetch(`/api/st-nhap?xem=${[...vuaGui.current].join(',')}`, { cache: 'no-store' }));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Không tải được, thử lại');
      let doi = false;
      for (const t of ['lot', 'dong'] as const) {
        if (!j.ver[t] || tep.current[t] === j.ver[t]) continue;
        const f = await fetch(`/api/st-nhap/tep?ten=${t}`, { cache: 'no-store' });
        if (!f.ok) throw new Error('Chưa tải được danh sách LOT, thử lại');
        const x = await f.json();
        if (t === 'lot') tep.current.l = x.d; else tep.current.d = x.d;
        tep.current[t] = x.ver;
        doi = true;
      }
      if (doi && tep.current.l && tep.current.d) setDl(new DuLieuSt(tep.current.l, tep.current.d));
      setOps(j.ops ?? []); setToi(j.toi ?? ''); setNguoi(j.nguoi ?? []); setNhip(j.nhip); setBayGio(Date.now());
      const xong = (j.xong ?? []) as OpSt[];
      if (xong.length) {
        xong.forEach((x) => vuaGui.current.delete(x.id));
        const c = xong[xong.length - 1];
        setMsg(`✓ App chính đã ${c.viec === 'them' ? 'nhận phiếu' : c.viec === 'sua' ? 'sửa phiếu' : 'xoá phiếu'} ${xong.map((x) => x.entry_no).join(', ')}`);
      }
      const tuChoi = ((j.ops ?? []) as OpSt[]).filter((x) => x.status === 'loi' && vuaGui.current.has(x.id));
      if (tuChoi.length) { tuChoi.forEach((x) => vuaGui.current.delete(x.id)); setMsg(''); setErr(`App chính từ chối: ${tuChoi[0].loi}`); }
      else setErr((e) => (e.startsWith('Không tải') || e.startsWith('Chưa tải') ? '' : e));
    } catch (e) { setNhip((n) => n ?? null); setErr((e as Error).message || 'Không tải được, thử lại'); }
    finally { dangTai.current = false; }
  }, []);
  useEffect(() => { const t = setInterval(() => setBayGio(Date.now()), 20_000); return () => clearInterval(t); }, []);      // ô Hoàn thành hiện giờ hiện tại
  const coCho = ops.some((x) => x.status === 'cho' || x.status === 'dang');
  useEffect(() => {
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, coCho ? 10_000 : 120_000);
    const f = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [load, coCho]);
  async function gui(body: Record<string, unknown>, uid: string) {
    const r = kiemPhien(await fetch('/api/st-nhap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Chưa lưu được, thử lại');
    vuaGui.current.add(uid);
  }
  async function lam(viec: () => Promise<string>) {
    setBusy(true); setErr(''); setMsg('');
    try { const m = await viec(); await load(); setMsg((c) => (c ? `${m}. ${c}` : m)); } catch (e) { setErr((e as Error).message || 'Chưa lưu được, thử lại'); }
    setBusy(false);
  }
  function bo(c: OpSt) {
    if (!confirm(c.status === 'loi' ? 'Bỏ phiếu bị từ chối này?' : 'Huỷ lệnh này? App chính chưa nhận.')) return;
    void lam(async () => {
      const r = kiemPhien(await fetch(`/api/st-nhap?id=${c.id}`, { method: 'DELETE' }));
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Chưa huỷ được, thử lại');
      return 'Đã bỏ';
    });
  }
  // danh sách người vận hành do app chính gửi (anh Hữu duyệt 26/12/2026); tệp cũ chưa có thì tạm lấy nhân viên cùng bộ phận
  return { dl, ops, nhip, bayGio, toi, nguoi: dl?.d.nguoi ?? nguoi, busy, err, setErr, msg, setMsg, load, gui, lam, bo };
}
