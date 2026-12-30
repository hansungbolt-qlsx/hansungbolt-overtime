// QUÉT TEM ở kiểm kê Line (anh Hữu 30/12/2026): nguyên liệu quét tem NCC trên từng cuộn, washer quét mã vạch LOT công đoạn 98. Quét chỉ để RA MÃ; số lượng vẫn cân / đếm.
// Chỉ tự chọn khi ra ĐÚNG 1 mã, còn lại gợi ý hoặc để người kiểm chọn. Đo trên 80 chuỗi đọc từ ảnh tem thật 06/11 → 29/12/2026:
//   Daeho Code128 'B9CC01-10050-16', Nhuận Thái Code39 'RP00226121618', Pos-Seah 'VEF209-00314-06' = đúng số cuộn / lot trong sổ kho.
//   QR nhiều ô cách nhau bằng dấu phẩy: 1 ô là số lot trong sổ.
//   QR Vĩnh Thành 'số cuộn NCC#khách#tên thép#mác#size#kg': sổ kho không có số cuộn của họ → tên thép + size ra mã, và trong sổ phải có cuộn mã đó đúng số kg.
import { lot98Key, lot98Label } from '@/lib/nvl-slips';
import type { LineDs, LineMa } from '@/lib/line-kk';

/** 1 cuộn trong sổ kho app chính. ngay = ngày xuất (YYYY-MM-DD), null = còn ở kho Main. */
export type Cuon = { so: string; lot: string | null; ma: string; kg: number; ngay: string | null; main: boolean };
export type Lot = { ma: string; ncc: string; sl: number };
/** so = số cuộn / LOT lưu kèm dòng · kg = trọng lượng cả cuộn theo sổ hoặc tem, chỉ để tham khảo. */
export type KqQuet = { ma: LineMa | null; so: string; kg: number | null; tin: string; canhBao: string | null; goiY: LineMa[] };

export const SO_QUET_MAX = 60;
const kgHien = (v: number) => `${v.toLocaleString('en-US', { maximumFractionDigits: 1 })} Kg`;
const sach = (s: string) => s.trim().replace(/^\*+|\*+$/g, '').trim().toUpperCase();
const gon = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const ngayHien = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const cacMa = (ds: Cuon[]) => [...new Set(ds.map((c) => c.ma))];

export function theoSoCuon(cuon: Cuon[]): Map<string, Cuon[]> {
  const m = new Map<string, Cuon[]>();
  for (const c of cuon) for (const s of new Set([c.so, c.lot].map((x) => sach(x ?? '')).filter(Boolean))) m.set(s, [...(m.get(s) ?? []), c]);
  return m;
}

/** 'Thép cuộn SWCH18A SAIP Formosa' → { ten: 'S18A SAIP', f: true }. Danh mục ERP: S = SWCH, (F) = Formosa. */
export function tenThep(s: string): { ten: string; f: boolean } {
  const f = /\bFormosa\b/i.test(s);
  const ten = s.normalize('NFC').replace(/^\s*Thép\s+cuộn\s+/i, '').replace(/\bFormosa\b/i, '').replace(/^SWR?CH/i, 'S').replace(/-PP\b/i, '').replace(/\s+/g, ' ').trim().toUpperCase();
  return { ten, f };
}

function vinhThanh(raw: string, ds: LineDs): KqQuet {
  const o = raw.split('#').map((x) => x.trim());
  const [so, , ten] = o, size = Number(o[4]), kg = Number(o[5]);
  const t = tenThep(ten ?? '');
  const ketQua = (ma: LineMa | null, tin: string, goiY: LineMa[], canhBao: string | null = null): KqQuet => ({ ma, so: so.slice(0, SO_QUET_MAX), kg: kg > 0 ? kg : null, tin, canhBao, goiY });
  const moTa = `${ten ?? ''} · ${o[4] ?? ''} · ${o[5] ?? ''} Kg`;
  if (!(size > 0) || !t.ten) return ketQua(null, `Không đọc được size trên tem: ${moTa}`, []);
  const cungSize = ds.ma.filter((m) => Number(m.size) === size);
  // hàng Formosa phải ra mã có (F); loại thép không có mã (F) nào trong danh mục (S10A HD) thì dùng mã thường
  const coF = ds.ma.some((m) => m.ten.toUpperCase() === `${t.ten} (F)`);
  const theoTen = cungSize.filter((m) => m.ten.toUpperCase() === (t.f && coF ? `${t.ten} (F)` : t.ten));
  const trongSo = (ds.cuon ?? []).filter((c) => Math.abs(c.kg - kg) < 0.05 && cungSize.some((m) => m.ma === c.ma));
  const dung = theoTen.length === 1 ? trongSo.filter((c) => c.ma === theoTen[0].ma) : [];
  if (dung.length) return ketQua(theoTen[0], `Tem Vĩnh Thành ${size} · ${kgHien(kg)}, có trong sổ kho`, [], conMain(dung));
  const goiY = [...new Set([...theoTen, ...trongSo.map((c) => ds.tra.get(c.ma)!)])];
  return ketQua(null, `Tem: ${moTa}. ${goiY.length ? 'Chưa chắc mã nào, chọn giúp:' : 'Không có mã nào khớp, chọn mã bằng tay.'}`, goiY);
}

const conMain = (c: Cuon[]) => (c.every((x) => x.main) ? 'Sổ kho còn ghi cuộn này ở kho Main, chưa xuất. Kiểm lại phiếu xuất.' : null);

export function quetCuon(text: string, ds: LineDs): KqQuet {
  const raw = text.trim(), so = ds.soCuon ?? new Map<string, Cuon[]>();
  if (raw.split('#').length >= 6) return vinhThanh(raw, ds);
  const thu = [sach(raw), ...raw.split(/[,;|]/).map(sach).filter((x) => x.length >= 6)];
  const khoa = thu.find((x) => so.has(x));
  if (khoa) {
    const c = so.get(khoa)!, ma = cacMa(c), m = ma.length === 1 ? ds.tra.get(ma[0]) : undefined;
    const mot = c.length === 1 ? c[0] : null;
    const tin = `Cuộn ${khoa} · ${mot ? `sổ kho ${kgHien(mot.kg)}${mot.ngay ? ` · đã xuất ${ngayHien(mot.ngay)}` : ''}` : `sổ kho có ${c.length} cuộn cùng số`}`;
    if (m) return { ma: m, so: khoa, kg: mot?.kg ?? null, tin, canhBao: conMain(c), goiY: [] };
    return { ma: null, so: khoa, kg: mot?.kg ?? null, tin: `${tin}. Mã ${ma.join(', ')} ${ma.length > 1 ? 'cùng số cuộn này, chọn 1 mã' : 'không nằm trong danh mục kiểm kê Line'}`, canhBao: null, goiY: ma.flatMap((x) => ds.tra.get(x) ?? []) };
  }
  // khớp mờ (thiếu gạch, dính thêm chữ) chỉ gợi ý, không tự chọn. Số app tự đặt '20261224-05-N-1' toàn là ngày, so mờ sẽ ra bừa nên bỏ
  const g = gon(raw), gan = g.length < 8 ? [] : cacMa([...so].filter(([k]) => { const x = gon(k); return x.length >= 8 && !/^20\d{6}-/.test(k) && (g.includes(x) || x.includes(g)); }).flatMap(([, c]) => c));
  const goiY = gan.slice(0, 5).flatMap((x) => ds.tra.get(x) ?? []);
  return { ma: null, so: sach(raw).slice(0, SO_QUET_MAX), kg: null, canhBao: null, goiY, tin: `Số ${sach(raw).slice(0, 40)} không có trong sổ kho. ${goiY.length ? 'Mã gần giống:' : 'Quét mã vạch khác trên tem, hoặc chọn mã bằng tay.'}` };
}

export function quetLot(text: string, ds: LineDs): KqQuet {
  const raw = sach(text), khoa = lot98Key(raw);
  const kq = (ma: LineMa | null, so: string, tin: string): KqQuet => ({ ma, so: so.slice(0, SO_QUET_MAX), kg: null, tin, canhBao: null, goiY: [] });
  const l = khoa ? ds.lot?.get(khoa) : undefined;
  if (khoa && l) {
    const so = lot98Label(khoa, l.ncc), m = ds.tra.get(l.ma);
    return m ? kq(m, so, `LOT ${so} · cả LOT ${l.sl.toLocaleString('en-US')} EA`) : kq(null, so, `LOT ${so} là mã ${l.ma}, không phải washer đang dùng trong danh mục kiểm kê Line.`);
  }
  const m = ds.tra.get(raw);
  if (m) return kq(m, '', `Tem mã hàng ${m.ma}, không có số LOT`);
  return khoa ? kq(null, lot98Label(khoa, ''), `Không có LOT ${lot98Label(khoa, '')} ở công đoạn 98. LOT mới về sau lúc mở ver thì chọn mã bằng tay.`)
    : kq(null, '', `${raw.slice(0, 40)} không phải mã vạch LOT công đoạn 98. Quét lại, hoặc chọn mã bằng tay.`);
}
