'use client';

// Tab "In phiếu DCCD" bộ phận Coating: CĐ 86 → mã Coating · CĐ 84 → mã A/B.
// Cả hai TỰ LẤY theo route hiện hành ERP (app chính, agent đẩy kèm catalog LOT) — anh Hữu 06/10 (84) + 22/10/2026 (86).
// Đọc qua /api/co-codes (vài KB). Chưa tải được thì 86 dùng tạm 15 mã lib/co-items.ts.
import { DccdCard } from './PlanView';
import { DCCD_GJ_BY_DEPT } from '@/lib/departments';
import { useCoCodes } from './CoCodes';
import type { CoStage } from '@/lib/co-day';

// stage (25/12/2026): menu gom theo mục → mục Coating chỉ CĐ 86, mục AB chỉ CĐ 84; bỏ trống = cả hai như cũ.
export default function CoDccdCard({ stage }: { stage?: CoStage }) {
  const co = useCoCodes('86');
  const ab = useCoCodes('84');
  const codes: Record<string, string[]> = { '86': co.map((c) => c[0]), '84': ab.map((c) => c[0]) };
  if (stage) {
    return <DccdCard options={DCCD_GJ_BY_DEPT.CO.filter(([g]) => g === stage)} onlyCodes={{ [stage]: codes[stage] }} />;
  }
  return <DccdCard options={DCCD_GJ_BY_DEPT.CO} onlyCodes={codes} />;
}
