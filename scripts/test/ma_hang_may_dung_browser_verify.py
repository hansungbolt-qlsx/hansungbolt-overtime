# -*- coding: utf-8 -*-
"""BÀI KIỂM TRÌNH DUYỆT — Ô MÃ HÀNG MÁY DỪNG RL/SM/CT (anh Hữu 11/12/2026); khung lấy từ ghi_chu_may_dung_browser_verify.py.

🛑 Không ghi gì, không chạm machine_stop_reasons thật:
   · MỌI lệnh /api/stop-reasons bị chặn ngay trong trình duyệt, trả dữ liệu GIẢ (máy chủ thử không
     bao giờ chạy phần tự chép) · POST/PATCH/PUT/DELETE khác cũng bị chặn.
   · Giờ trình duyệt đặt giả (Playwright clock) để thử mốc 15:30 / Chủ nhật.
    VERCEL_GIT_COMMIT_SHA=test-a npx next dev -p 3108
    python scripts/test/ma_hang_may_dung_browser_verify.py http://localhost:3108 <thư mục ảnh>
"""
import base64
import hashlib
import hmac
import io
import json
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
ROOT = Path(__file__).resolve().parents[2]
GOC = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3108"
ANH = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(".")
ANH.mkdir(parents=True, exist_ok=True)
if "vercel.app" in GOC:
    print("🛑 Bài này chỉ chạy trên máy chủ cục bộ"); sys.exit(1)
env = {}
for line in (ROOT / ".env.local").read_text(encoding="utf-8").splitlines():
    if "=" in line and not line.strip().startswith("#"):
        k, v = line.split("=", 1); env.setdefault(k.strip(), v.strip().strip('"'))

dat = hong = 0


def kiem(ok, ten, them=""):
    global dat, hong
    print(f"   {'✓' if ok else '✗'} {ten}{f' — {them}' if them and not ok else ''}")
    dat += bool(ok); hong += (not ok)


b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")  # noqa: E731


def ky(p):
    h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    q = b64(json.dumps(p, separators=(",", ":")).encode())
    return f"{h}.{q}.{b64(hmac.new(env['JWT_SECRET'].encode(), f'{h}.{q}'.encode(), hashlib.sha256).digest())}"


def phien(role, dept, ten):
    now = int(time.time())
    return ky({"userId": "kiemthu-may-dung", "username": "kiemthu", "fullName": ten, "role": role,
               "department": dept, "iat": now, "exp": now + 3600})


VN = timezone(timedelta(hours=7))
MAY_RL = ["RL-02", "RL-24", "SM-02", "CT-01"]
MAY_HD = ["HD-01", "HD-02"]
LY_DO = [
    {"stop_date": "2026-12-11", "machine_code": "RL-24", "department": "RL", "reason_code": "NP", "reason_text": None,
     "item_code": None, "created_by_name": "Tự động từ 10/12", "updated_at": "2026-12-11T00:30:00+00:00", "dismissed": False},
    {"stop_date": "2026-12-11", "machine_code": "SM-02", "department": "RL", "reason_code": "BD", "reason_text": "Hư bơm",
     "item_code": "080315-JM6R-DH", "created_by_name": "Tổ trưởng RL", "updated_at": "2026-12-11T02:05:00+00:00", "dismissed": False},
]
TU_DONG = [{"machine_code": "RL-02", "item_code": "071245-F14W-A", "src_date": "2026-12-08"},
           {"machine_code": "RL-24", "item_code": "050125-AM1Z-H", "src_date": "2026-08-14"},
           {"machine_code": "SM-02", "item_code": "650320-F62W-SP", "src_date": "2026-12-08"}]
gui, hoi = [], []
DEPT = {"v": "RL"}


def stop_api(route):
    req = route.request
    hoi.append(req.method + " " + req.url)
    if req.method != "GET":
        gui.append({"method": req.method, "body": json.loads(req.post_data or "null")})
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True}))
        return
    rl = DEPT["v"] == "RL"
    route.fulfill(status=200, content_type="application/json", body=json.dumps(
        {"date": "2026-12-11", "reasons": LY_DO if rl else [],
         "machines": [{"code": c, "department": DEPT["v"]} for c in (MAY_RL if rl else MAY_HD)],
         "auto_items": TU_DONG if rl else []}))


def chan(route):
    if route.request.method in ("POST", "PATCH", "PUT", "DELETE"):
        gui.append({"method": route.request.method, "url": route.request.url})
        route.fulfill(status=200, content_type="application/json", body="{}")
    else:
        route.continue_()


from playwright.sync_api import sync_playwright  # noqa: E402


def mo(br, role, dept, gio, w=390):
    DEPT["v"] = dept
    ctx = br.new_context(viewport={"width": w, "height": 844}, device_scale_factor=2)
    ctx.add_cookies([{"name": "session", "value": phien(role, dept, f"KIỂM THỬ {dept}"), "url": GOC}])
    pg = ctx.new_page()
    pg.clock.set_fixed_time(gio)
    pg.on("dialog", lambda d: d.accept())
    pg.route("**/api/**", chan)
    pg.route("**/api/stop-reasons**", stop_api)
    pg.route("**/api/version", lambda r: r.fulfill(status=200, content_type="application/json", body='{"v":"test-a"}'))
    pg.goto(f"{GOC}/register", wait_until="load", timeout=180000)
    pg.get_by_role("button", name=re.compile("Máy dừng hôm nay")).wait_for(timeout=120000)
    pg.wait_for_timeout(800)
    pg.get_by_role("button", name=re.compile("Máy dừng hôm nay")).click()
    pg.wait_for_timeout(800)
    return ctx, pg


T = datetime(2026, 12, 11, 15, 40, tzinfo=VN)
O_MA = "input[placeholder='Gõ mã đang sản xuất…']"
LUU = lambda pg: pg.get_by_role("button", name="Lưu", exact=True)  # noqa: E731
cuoi = lambda: [g for g in gui if g.get("body")][-1]["body"]  # noqa: E731

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx, pg = mo(br, "leader", "RL", T)

    print("1. Máy chưa dừng RL-02: điền sẵn mã tự động")
    pg.get_by_role("button", name=re.compile("^RL-02")).click(); pg.wait_for_timeout(300)
    o = pg.locator(O_MA)
    kiem(o.count() == 1 and o.input_value() == "071245-F14W-A", "ô Mã hàng = mã tự động", o.input_value() if o.count() else "")
    kiem(pg.get_by_text(re.compile("Tự động · ERP hoàn thành 08/12")).count() == 1, "chú thích tự động + ngày 08/12")
    pg.screenshot(path=str(ANH / "mh_tu_dong.png"), full_page=True)
    pg.get_by_role("button", name=re.compile("^NP — ")).click()
    LUU(pg).click(); pg.wait_for_timeout(500)
    kiem(cuoi().get("item_code", "x") is None and cuoi().get("reason_code") == "NP", "giữ mã tự động → gửi item_code null", cuoi())

    print("2. Sửa tay mã khác → ✎ + nút ↺; gửi mã tay")
    pg.get_by_role("button", name=re.compile("^RL-02")).click(); pg.wait_for_timeout(300)
    o = pg.locator(O_MA); o.fill("050125-am1z-h"); pg.wait_for_timeout(150)
    kiem(o.input_value() == "050125-AM1Z-H", "tự đổi chữ HOA")
    kiem(pg.get_by_text(re.compile("Tổ trưởng sửa — tự động: 071245-F14W-A")).count() == 1, "chú thích ✎ tổ trưởng sửa")
    kiem(pg.get_by_role("button", name="↺").count() == 1, "có nút ↺")
    pg.get_by_role("button", name=re.compile("^NM — ")).click()
    pg.screenshot(path=str(ANH / "mh_sua_tay.png"), full_page=True)
    LUU(pg).click(); pg.wait_for_timeout(500)
    kiem(cuoi().get("item_code") == "050125-AM1Z-H", "gửi mã tay", cuoi())

    print("3. Mã sai dạng → khoá Lưu; ↺ về tự động")
    pg.get_by_role("button", name=re.compile("^RL-02")).click(); pg.wait_for_timeout(300)
    o = pg.locator(O_MA); o.fill("AB"); pg.get_by_role("button", name=re.compile("^NP — ")).click()
    kiem(not LUU(pg).is_enabled() and pg.get_by_text(re.compile("Mã chưa đúng dạng")).count() == 1, "sai dạng → khoá Lưu")
    pg.get_by_role("button", name="↺").click(); pg.wait_for_timeout(100)
    kiem(pg.locator(O_MA).input_value() == "071245-F14W-A" and LUU(pg).is_enabled(), "↺ → mã tự động, mở Lưu")
    pg.get_by_role("button", name="Đóng", exact=True).click(); pg.wait_for_timeout(200)

    print("4. Máy đã lưu mã tay SM-02 → điền mã tay; đối chiếu hiện mã")
    pg.get_by_role("button", name=re.compile("^SM-02")).click(); pg.wait_for_timeout(300)
    kiem(pg.locator(O_MA).input_value() == "080315-JM6R-DH", "mở lại = mã tổ trưởng (không phải tự động)")
    pg.get_by_role("button", name="Đóng", exact=True).click(); pg.wait_for_timeout(200)
    bang = pg.locator("table").last.inner_text()
    kiem("080315-JM6R-DH" in bang and "050125-AM1Z-H" in bang, "bảng đối chiếu hiện mã hàng", bang[:300])

    print("4b. NP → mờ 'SX sau cùng' (ô nhập + bảng đối chiếu)")
    pg.get_by_role("button", name=re.compile("^RL-02")).click(); pg.wait_for_timeout(300)
    nhan_o = lambda: pg.locator(O_MA).locator("xpath=..").inner_text()  # noqa: E731
    kiem(nhan_o().startswith("Mã hàng"), "chưa chọn NP → nhãn 'Mã hàng'", nhan_o())
    pg.get_by_role("button", name=re.compile("^NP — ")).click(); pg.wait_for_timeout(150)
    kiem(nhan_o().startswith("SX sau cùng"), "chọn NP → nhãn 'SX sau cùng'", nhan_o())
    kiem("opacity-60" in (pg.locator(O_MA).locator("xpath=../..").get_attribute("class") or ""), "khối mã hàng mờ")
    kiem(pg.get_by_text(re.compile("hôm sau vẫn NP app tự lấy lại mã này")).count() == 1, "chú thích tự lấy lại")
    pg.screenshot(path=str(ANH / "mh_np_mo.png"), full_page=True)
    pg.get_by_role("button", name=re.compile("^ST — ")).click(); pg.wait_for_timeout(150)
    kiem(nhan_o().startswith("Mã hàng") and "opacity-60" not in (pg.locator(O_MA).locator("xpath=../..").get_attribute("class") or ""),
         "đổi sang ST → lại 'Mã hàng', hết mờ", nhan_o())
    pg.get_by_role("button", name="Đóng", exact=True).click(); pg.wait_for_timeout(200)
    dong24 = pg.locator("table").last.locator("tr", has_text="RL-24")
    kiem("SX sau cùng" in dong24.inner_text() and "opacity-50" in dong24.inner_html(), "đối chiếu: RL-24 NP mờ 'SX sau cùng'",
         dong24.inner_text())
    dongsm = pg.locator("table").last.locator("tr", has_text="SM-02")
    kiem("Mã hàng" in dongsm.inner_text() and "SX sau cùng" not in dongsm.inner_text(), "đối chiếu: SM-02 BD giữ 'Mã hàng'")

    print("5. CT-01 không có mã tự động")
    pg.get_by_role("button", name=re.compile("^CT-01")).click(); pg.wait_for_timeout(300)
    kiem(pg.locator(O_MA).input_value() == "" and pg.get_by_text(re.compile("Chưa có mã tự động")).count() == 1,
         "ô trống + nhắc không bắt buộc")
    pg.get_by_role("button", name=re.compile("^NP — ")).click()
    kiem(LUU(pg).is_enabled(), "trống vẫn Lưu được")
    ctx.close()

    print("6. Tổ trưởng HD: không có ô Mã hàng")
    ctx, pg = mo(br, "leader", "HD", T)
    pg.get_by_role("button", name=re.compile("^HD-01")).click(); pg.wait_for_timeout(300)
    kiem(pg.locator(O_MA).count() == 0, "HD không có ô")
    pg.get_by_role("button", name=re.compile("^NP — ")).click()
    LUU(pg).click(); pg.wait_for_timeout(500)
    kiem("item_code" not in cuoi(), "HD không gửi item_code", cuoi())
    ctx.close()

    print("7. Khổ hẹp 320 không tràn ngang")
    ctx, pg = mo(br, "leader", "RL", T, w=320)
    pg.get_by_role("button", name=re.compile("^RL-02")).click(); pg.wait_for_timeout(300)
    pg.locator(O_MA).fill("050125-AM1Z-H"); pg.wait_for_timeout(150)
    tran = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    kiem(tran <= 0, "không kéo ngang", tran)
    pg.screenshot(path=str(ANH / "mh_320.png"), full_page=True)
    kiem(all("supabase" not in h for h in hoi), "không gọi Supabase thật")
    ctx.close(); br.close()

print(f"\nKẾT QUẢ: {dat} đạt · {hong} lỗi")
sys.exit(1 if hong else 0)
