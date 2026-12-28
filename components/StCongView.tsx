'use client';

// HÀNG CONG trên điện thoại (anh Hữu 26/12/2026) — mục riêng trong Sorting, cùng luật với trang Hàng cong của app chính (st_cong.py).
// Quản lý theo MÃ + kg chờ ép, không theo LOT xi mạ. Hàng đạt đóng gói bằng LOT tự tạo. Đếm tồn thực tế chỉ làm ở app chính.
import { useEffect, useState } from 'react';
import { toTitleCase } from '@/lib/format';
import { ChonNguoi, ChuaCoDanhSach, KhungCho, KhungTuChoi, MatNhip, ONgayGio, OSo } from './StChung';
import { useStNhap } from './useStNhap';
import { datDangNhapDo } from '@/lib/dang-nhap-do';
import { lotHien } from '@/lib/st-kk';
import { TEN_CONG, homNayVn, denMacDinh, gioCacMay, kiemCong, soEa, thieuGio, tuMacDinh, lotCongMoi, type CongData, type LoaiCong, type Op, type PhieuCong } from '@/lib/st-nhap';

type O = { ngay: string; ma: string; lot: string | null; may: string; tu: string; den: string; ok: string; cong: string; ep: string; vh: string | null; ghi: string };
type Goc = { loai: LoaiCong; phieu: PhieuCong | null; thay: string | null; uid: string };
const nf = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const so = (s: string) => (s.trim() === '' ? 0 : Number(s.trim().replace(',', '.')));
const ngayVn = (s: string) => s.split('-').reverse().join('/');
const trong = (): O => ({ ngay: homNayVn(), ma: '', lot: null, may: '', tu: '', den: '', ok: '', cong: '', ep: '', vh: null, ghi: '' });
const luong = (loai: LoaiCong, ok: number, cong: number, ep: number) => (loai === 'EP' ? `ép ${nf(ep, 1)} Kg` : loai === 'DEM' ? `đếm ${nf(cong, 1)} Kg` : `đạt ${nf(ok)} EA · cong cuối ${nf(cong, 1)} Kg`);
const NUT: [LoaiCong, string][] = [['CHAY_LAI', 'Gom hàng cong chạy lại máy'], ['EP', 'Đem hàng cong đi ép'], ['EP_LAI', 'Hàng ép xong chạy lại máy']];

export default function StCongView() {
  const { dl, ops: tatCa, nhip, bayGio, toi, nguoi, busy, err, setErr, msg, setMsg, load, gui, lam, bo } = useStNhap();
  const [goc, setGoc] = useState<Goc | null>(null);
  const [o, setO] = useState<O>(trong);
  useEffect(() => { datDangNhapDo('st-cong', !!goc); return () => datDangNhapDo('st-cong', false); }, [goc]);

  if (nhip === undefined) return <p className="text-sm text-brand-navy-soft text-center py-6">Đang tải…</p>;
  if (!dl?.d.cong) return <ChuaCoDanhSach err={err} load={load} />;
  const ops = tatCa.filter((x): x is Op<CongData> => x.data.kieu === 'cong');
  const cho = ops.filter((x) => x.status === 'cho' || x.status === 'dang'), tuChoi = ops.filter((x) => x.status === 'loi');
  const ton = dl.d.cong.ton;
  const lotDung = [...dl.cong.map((p) => p.lot), ...cho.map((c) => c.data.lot_no)].filter(Boolean);
  const lot = o.lot ?? lotHien(lotCongMoi(o.ngay, lotDung));
  const trungLot = goc && !goc.phieu && goc.loai !== 'EP' && lotDung.includes(lot.replace(/\D/g, ''));
  const moTa = (c: Op<CongData>) => `${c.viec === 'them' ? '' : c.viec === 'sua' ? `Sửa ${c.data.entry_no} · ` : `Xoá ${c.data.entry_no} · `}${TEN_CONG[c.data.loai]} · ${c.data.gdcode} · ${luong(c.data.loai, c.data.ok_ea, c.data.cong_kg, c.data.ep_kg)}`;
  // Để trống Bắt đầu = giờ hoàn thành của thùng trước trên cùng thiết bị, như màn Nhập sản lượng (Ép thẳng: tự gõ)
  const denTu = denMacDinh(o.ngay, !!goc && !goc.phieu, bayGio);
  const tuDuoc = !!goc && !goc.phieu && goc.loai !== 'EP' && !!o.may, laTay = dl.l.may.find((m) => String(m[0]) === o.may)?.[2] === 'TAY';
  const tuCua = (v: O, den: string) => (tuDuoc ? tuMacDinh(gioCacMay(dl, tatCa, [goc?.thay, goc?.uid]), Number(v.may), v.ngay, den) : '');
  const tuTu = tuCua(o, o.den || denTu);
  const lamLai = () => { setGoc(null); setO(trong()); };
  const mo = (g: Goc, v: O) => { setErr(''); setMsg(''); setGoc(g); setO(v); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const tuPhieu = (p: PhieuCong): O => ({ ngay: p.ngay, ma: p.ma, lot: p.lot ? lotHien(p.lot) : null, may: p.may ? String(p.may) : '', tu: p.tu, den: p.den, ok: p.ok ? String(p.ok) : '', cong: p.cong ? String(p.cong) : '', ep: p.ep ? String(p.ep) : '', vh: p.vh, ghi: p.ghi });
  const duLieu = (g: Goc, v: O): Partial<CongData> => ({ kieu: 'cong', entry_no: g.phieu?.so, loai: g.loai, gdcode: v.ma, ngay: v.ngay, lot_no: g.loai === 'EP' ? '' : v.lot ?? lot, machine_id: v.may ? Number(v.may) : null,
    start_time: v.tu, end_time: v.den, ok_ea: soEa(v.ok), cong_kg: so(v.cong), ep_kg: so(v.ep), nguoi_vh: v.vh ?? toi, note: v.ghi });

  function luu() {
    if (!goc) return;
    const den = o.den || denMacDinh(o.ngay, !goc.phieu), v = { ...o, den, tu: o.tu || tuCua(o, den) }, c = kiemCong(duLieu(goc, v)), g = goc;
    if (!c.data) return setErr(c.loi!);
    const thieu = thieuGio(c.data.start_time, c.data.end_time, g.phieu);
    if (thieu) return setErr(thieu);
    const d = c.data, con = ton.find((t) => t[0] === d.gdcode)?.[2] ?? 0;
    if (g.loai === 'EP' && !g.phieu && d.ep_kg > con + 0.05 && !confirm(`Kg đem ép lớn hơn số chờ ép: ${nf(d.ep_kg, 1)} > ${nf(con, 1)} Kg. Vẫn lưu?`)) return;
    setO((y) => ({ ...y, tu: v.tu, den: v.den }));             // bấm Lưu lại khi mạng chập chờn: giữ giờ của lần bấm đầu
    void lam(async () => {
      await gui({ id: g.uid, viec: g.phieu ? 'sua' : 'them', entry_id: g.phieu?.id, base_ver: g.phieu?.ver, data: d, thay: g.thay ?? undefined }, g.uid);
      lamLai();
      return `✓ Đã lưu ${TEN_CONG[d.loai]} · ${d.gdcode}. ${d.ok_ea ? `Ghi lên thùng hàng đạt: LOT ${lotHien(d.lot_no)}. ` : ''}App chính nhận trong khoảng 1 phút`;
    });
  }
  function xoa(p: PhieuCong) {
    if (!confirm(`Xoá phiếu ${p.so}?`)) return;
    const uid = crypto.randomUUID();
    void lam(async () => {
      await gui({ id: uid, viec: 'xoa', entry_id: p.id, base_ver: p.ver, data: duLieu({ loai: p.loai, phieu: p, thay: null, uid }, tuPhieu(p)) }, uid);
      if (goc?.phieu?.id === p.id) lamLai();
      return `Đã gửi lệnh xoá ${p.so}, app chính nhận trong khoảng 1 phút`;
    });
  }
  function suaLai(c: Op<CongData>) {
    const d = c.data, p = c.viec === 'sua' ? dl!.cong.find((y) => y.id === c.entry_id) ?? null : null;
    if (c.viec === 'sua' && !p) return setErr('Phiếu này không còn ở app chính, bấm Bỏ');
    if (p && p.ver !== c.base_ver) {                // nơi khác đã sửa: mở theo số mới nhất, không đè bằng số cũ
      mo({ loai: p.loai, phieu: p, thay: c.id, uid: crypto.randomUUID() }, tuPhieu(p));
      return setErr('Phiếu đã được sửa ở nơi khác. Đây là số mới nhất, sửa lại chỗ cần rồi lưu');
    }
    mo({ loai: d.loai, phieu: p, thay: c.id, uid: crypto.randomUUID() }, { ngay: d.ngay, ma: d.gdcode, lot: d.lot_no ? lotHien(d.lot_no) : null, may: d.machine_id ? String(d.machine_id) : '', tu: d.start_time, den: d.end_time,
      ok: d.ok_ea ? String(d.ok_ea) : '', cong: d.cong_kg ? String(d.cong_kg) : '', ep: d.ep_kg ? String(d.ep_kg) : '', vh: d.nguoi_vh, ghi: d.note });
  }

  const inp = 'w-full min-w-0 h-12 px-2 border border-gray-300 rounded-md text-base text-brand-navy bg-white text-center focus:outline-none focus:ring-2 focus:ring-brand-teal disabled:bg-gray-100';
  const key = `${inp} border-2 border-amber-400 font-bold`, lab = 'block min-w-0 text-xs text-brand-navy', the = 'bg-white rounded-xl shadow-sm border border-brand-surface-alt';
  const doi = (k: keyof O) => (e: { target: { value: string } }) => { setErr(''); setO((v) => ({ ...v, [k]: e.target.value })); };
  const theoNgay = [...new Set(dl.cong.map((p) => p.ngay))].sort().reverse();

  return (
    <div className="space-y-3">
      <MatNhip nhip={nhip} bayGio={bayGio} />
      <KhungTuChoi ops={tuChoi} moTa={moTa} suaLai={suaLai} bo={bo} busy={busy} />

      <div className={`${the} p-3`}>
        <div className="text-sm font-bold text-brand-navy mb-1">Hàng cong chờ ép</div>
        <div className="divide-y divide-brand-surface-alt">
          {ton.map(([ma, ten, kg, ea, ep]) => (
            <div key={ma} className="flex items-center justify-between gap-2 py-1.5 text-sm">
              <div className="min-w-0"><b className="text-brand-navy">{ma}</b><div className="text-xs text-brand-navy-soft">{ten}{ep && ` · ép lần cuối ${ngayVn(ep)}`}</div></div>
              <div className="text-right whitespace-nowrap"><b className={kg < 0 ? 'text-red-600' : 'text-[#ea580c]'}>{nf(kg, 1)} Kg</b>{ea !== null && <div className="text-xs text-brand-navy">{nf(ea)} EA</div>}</div>
            </div>))}
        </div>
      </div>

      <div className={`${the} p-3 space-y-3`}>
        {!goc && NUT.map(([l, y]) => (
          <button key={l} type="button" onClick={() => mo({ loai: l, phieu: null, thay: null, uid: crypto.randomUUID() }, trong())} className="w-full min-h-[56px] rounded-xl border-2 border-brand-teal text-left px-4 py-2">
            <span className="block font-bold text-brand-navy">{TEN_CONG[l]}</span><span className="block text-xs text-brand-navy-soft">{y}</span></button>))}
        {goc && (
          <>
            <div className="text-sm font-bold text-brand-navy">{goc.phieu ? `Sửa phiếu ${goc.phieu.so} · ` : ''}{TEN_CONG[goc.loai]}</div>
            <div className="grid grid-cols-2 gap-2">
              <label className={`${lab} col-span-2`}>Mã hàng
                <select value={o.ma} disabled={!!goc.phieu} onChange={doi('ma')} className={inp}><option value="">— chọn —</option>{ton.map((t) => <option key={t[0]} value={t[0]}>{t[0]}</option>)}</select></label>
              <ONgayGio lab={`${lab} ${goc.loai === 'EP' ? 'col-span-2' : ''}`} nhan="Ngày" kieu="date" value={o.ngay} max={homNayVn()} onChange={doi('ngay')} />
              {goc.loai !== 'EP' && <label className={lab}>Thiết bị
                <select value={o.may} onChange={doi('may')} className={inp}><option value="">— chọn —</option>{dl.l.may.filter((m) => m[3] || String(m[0]) === o.may).map((m) => <option key={m[0]} value={m[0]}>{m[1]}</option>)}</select></label>}
              <ChonNguoi className={`${lab} col-span-2`} inp={inp} toi={toi} nguoi={nguoi} value={o.vh} onChange={(vh) => setO((v) => ({ ...v, vh }))} />
              <ONgayGio lab={lab} nhan="Bắt đầu" kieu="time" value={o.tu} macDinh={tuTu} onChange={doi('tu')} />
              <ONgayGio lab={lab} nhan="Hoàn thành" kieu="time" value={o.den} macDinh={denTu} onChange={doi('den')} />
              {tuTu && !o.tu && <div className="col-span-2 text-xs text-brand-navy-soft">Giờ bắt đầu theo {laTay ? 'lần lựa Thủ công trước' : 'thùng trước của thiết bị này'}: <b>{tuTu}</b>. Có nghỉ hoặc {laTay ? 'lựa song song' : 'dừng máy'} thì gõ lại giờ.</div>}
              {tuDuoc && !tuTu && !o.tu && <div className="col-span-2 text-xs text-brand-navy-soft">Thùng đầu tiên trong ngày của thiết bị này: gõ giờ bắt đầu.</div>}
              {!o.den && denTu && <div className="col-span-2 text-xs text-brand-navy-soft">Giờ hoàn thành tự lấy lúc bấm Lưu phiếu. Xong sớm hơn thì gõ lại giờ.</div>}
              {goc.loai === 'EP' ? <label className={`${lab} col-span-2`}>Đem ép (Kg)<OSo le value={o.ep} onChange={(v) => doi('ep')({ target: { value: v } })} className={key} /></label> : <>
                <label className={lab}>Số lượng đạt (EA)<OSo value={o.ok} onChange={(v) => doi('ok')({ target: { value: v } })} className={key} /></label>
                <label className={lab}>Cong cuối (Kg)<OSo le value={o.cong} onChange={(v) => doi('cong')({ target: { value: v } })} className={key} /></label>
                <label className={`${lab} col-span-2`}>LOT tự tạo (ghi lên thùng hàng đạt)<input value={lot} onChange={doi('lot')} inputMode="numeric" className={`${inp} font-mono font-bold`} /></label>
                {trungLot && <div className="col-span-2 text-xs font-semibold text-amber-700">LOT này đã có phiếu, số đạt sẽ cộng thêm vào cùng LOT</div>}</>}
              <label className={`${lab} col-span-2`}>Ghi chú<input value={o.ghi} onChange={doi('ghi')} maxLength={300} className={inp} /></label>
            </div>
          </>
        )}
        {err && <div className="text-sm font-semibold text-red-600">{err}</div>}
        {msg && <div className="text-sm font-semibold text-emerald-700">{msg}</div>}
        {goc && (
          <div className="flex gap-2">
            <button type="button" onClick={luu} disabled={busy} className="flex-1 min-h-[48px] rounded-xl bg-brand-teal text-white font-bold disabled:opacity-50">{busy ? 'Đang lưu…' : goc.phieu ? 'Lưu sửa' : 'Lưu phiếu'}</button>
            <button type="button" onClick={() => { setErr(''); lamLai(); }} disabled={busy} className="px-4 rounded-xl border border-gray-300 text-brand-navy">Huỷ</button>
          </div>)}
      </div>

      <KhungCho ops={cho} moTa={moTa} bo={bo} busy={busy} />

      <div className={the}>
        <div className="p-3 border-b border-brand-surface-alt text-sm font-bold text-brand-navy">Phiếu 31 ngày ({dl.cong.length})</div>
        {theoNgay.map((d) => (
          <div key={d}>
            <div className="px-4 py-1.5 bg-slate-50 text-xs font-bold text-brand-navy">{ngayVn(d)}</div>
            {dl.cong.filter((p) => p.ngay === d).reverse().map((p) => {
              const c = cho.find((y) => y.entry_id === p.id);
              return (
                <div key={p.id} className="px-4 py-2.5 text-sm border-b border-brand-surface-alt">
                  <div className="font-bold text-brand-navy">{TEN_CONG[p.loai]} · {p.ma}</div>
                  <div className="text-xs text-brand-navy">{luong(p.loai, p.ok, p.cong, p.ep)}{p.lot && ` · LOT ${lotHien(p.lot)}`}</div>
                  <div className="text-xs text-brand-navy-soft">{[p.so, dl.may(p.may)?.[1], (p.tu || p.den) && `${p.tu}–${p.den}`, toTitleCase(p.vh), p.ghi].filter(Boolean).join(' · ')}</div>
                  {c ? <div className="text-xs font-semibold text-amber-700 mt-1">⏳ Đang chờ app chính {c.viec === 'xoa' ? 'xoá' : 'sửa'}</div> : p.loai !== 'DEM' && (
                    <div className="flex gap-6 mt-1">
                      <button type="button" onClick={() => mo({ loai: p.loai, phieu: p, thay: null, uid: crypto.randomUUID() }, tuPhieu(p))} disabled={busy} className="py-1 text-xs text-brand-teal font-semibold">Sửa</button>
                      <button type="button" onClick={() => xoa(p)} disabled={busy} className="py-1 text-xs text-red-600 font-semibold">Xoá</button>
                    </div>)}
                </div>);
            })}
          </div>))}
        {!dl.cong.length && <p className="p-5 text-sm text-brand-navy-soft text-center">Chưa có phiếu nào.</p>}
      </div>
    </div>
  );
}
