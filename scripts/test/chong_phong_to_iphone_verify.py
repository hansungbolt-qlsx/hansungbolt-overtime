# -*- coding: utf-8 -*-
"""BÀI KIỂM TRÌNH DUYỆT — CHỐNG IPHONE TỰ PHÓNG TO KHI CHẠM Ô NHẬP (anh Hữu 11/12/2026).
Luật chung app/globals.css: thiết bị cảm ứng → mọi ô gõ/chọn ≥ 16px. Đi qua MỌI tab các vai trò ở khổ 320/375/390:
  (1) mọi ô nhập đang hiện = 16px · (2) không trang nào kéo ngang · (3) máy tính (chuột) giữ cỡ cũ.

🛑 Không ghi gì, không chạm machine_stop_reasons thật:
   · MỌI lệnh /api/stop-reasons bị chặn ngay trong trình duyệt, trả dữ liệu GIẢ (máy chủ thử không
     bao giờ chạy phần tự chép) · POST/PATCH/PUT/DELETE khác cũng bị chặn.
   · Giờ trình duyệt đặt giả (Playwright clock) để thử mốc 15:30 / Chủ nhật.
    VERCEL_GIT_COMMIT_SHA=test-a npx next dev -p 3108
    python scripts/test/chong_phong_to_iphone_verify.py http://localhost:3108 <thư mục ảnh>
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
from playwright.sync_api import sync_playwright  # noqa: E402

MAY = [{"code": c, "department": "RL"} for c in ("RL-02", "RL-03", "SM-02", "CT-01")]


def stop_api(route):
    if route.request.method != "GET":
        route.fulfill(status=200, content_type="application/json", body='{"ok":true}'); return
    route.fulfill(status=200, content_type="application/json", body=json.dumps(
        {"date": "2026-12-11", "reasons": [], "machines": MAY,
         "auto_items": [{"machine_code": "RL-02", "item_code": "060200-F12W-P", "src_date": "2026-12-09"}]}))


def chan(route):
    if route.request.method in ("POST", "PATCH", "PUT", "DELETE"):
        route.fulfill(status=200, content_type="application/json", body="{}")
    else:
        route.continue_()


DO = """() => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const o = [...document.querySelectorAll('input,select,textarea')].filter(e =>
     !['checkbox','radio','range','file','color','hidden'].includes(e.type) && vis(e));
  return { n: o.length,
           nho: o.filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).map(e => (e.placeholder || e.name || e.type || e.tagName) + ':' + getComputedStyle(e).fontSize),
           tran: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}"""
TABS = ["Đăng ký tăng ca", "Tổng hợp tăng ca", "Tem NVL", "Tăng ca hôm nay", "Kế hoạch SX", "In phiếu DCCD",
        "Sản lượng CO", "Sản lượng AB", "Tổng hợp sản lượng", "Kho sơn", "Máy dừng hôm nay", "Xuất kho", "Trả kho"]
VAI = [("leader", "HD"), ("leader", "RL"), ("leader", "CO"), ("worker", "HD"), ("qlsx", "QLSX")]
T = datetime(2026, 12, 11, 10, 0, tzinfo=VN)
tong_o = 0

import os  # noqa: E402
TRINH_DUYET = os.environ.get('TRINH_DUYET', 'chromium')   # TRINH_DUYET=webkit → lõi Safari iPhone

with sync_playwright() as pw:
    br = getattr(pw, TRINH_DUYET).launch()
    print('Trình duyệt:', TRINH_DUYET)
    for w in (320, 375, 390):
        for role, dept in VAI:
            ctx = br.new_context(viewport={"width": w, "height": 800}, is_mobile=True, has_touch=True, device_scale_factor=2)
            ctx.add_cookies([{"name": "session", "value": phien(role, dept, f"KIỂM THỬ {dept}"), "url": GOC}])
            pg = ctx.new_page(); pg.clock.set_fixed_time(T); pg.on("dialog", lambda d: d.accept())
            pg.route("**/api/**", chan); pg.route("**/api/stop-reasons**", stop_api)
            pg.goto(f"{GOC}/register", wait_until="load", timeout=180000); pg.wait_for_timeout(1500)
            ten = f"{w}px {role}/{dept or '-'}"
            for tab in TABS:
                b = pg.get_by_role("button", name=re.compile(re.escape(tab)))
                if not b.count():
                    continue
                b.first.click(); pg.wait_for_timeout(1300)
                if tab == "Máy dừng hôm nay" and dept == "RL":
                    may = pg.get_by_role("button", name=re.compile("^RL-02"))
                    try:
                        may.wait_for(timeout=60000)   # chờ danh sách máy tải xong (WebKit chậm hơn Chromium)
                    except Exception:
                        pg.screenshot(path=str(ANH / "loi_rl02.png"), full_page=True)
                        print("NÚT:", [x.inner_text()[:25] for x in pg.get_by_role("button").all()][:25])
                        raise
                    may.click(); pg.wait_for_timeout(300)
                    pg.get_by_role("button", name=re.compile("^NM — ")).click(); pg.wait_for_timeout(200)
                k = pg.evaluate(DO); tong_o += k["n"]
                kiem(not k["nho"], f"{ten} · {tab}: {k['n']} ô đều 16px", k["nho"][:5])
                kiem(k["tran"] <= 0, f"{ten} · {tab}: không kéo ngang", k["tran"])
                if w == 390 and tab == "Máy dừng hôm nay" and dept == "RL":
                    pg.screenshot(path=str(ANH / "may_dung_rl_390.png"))
            ctx.close()
    # máy tính (chuột): giữ cỡ cũ 14px
    ctx = br.new_context(viewport={"width": 1280, "height": 900})
    ctx.add_cookies([{"name": "session", "value": phien("leader", "RL", "KIỂM THỬ RL"), "url": GOC}])
    pg = ctx.new_page(); pg.clock.set_fixed_time(T)
    pg.route("**/api/**", chan); pg.route("**/api/stop-reasons**", stop_api)
    pg.goto(f"{GOC}/register", wait_until="load", timeout=180000); pg.wait_for_timeout(1500)
    pg.get_by_role("button", name=re.compile("Máy dừng hôm nay")).click(); pg.wait_for_timeout(1000)
    pg.get_by_role("button", name=re.compile("^RL-02")).click(); pg.wait_for_timeout(300)
    fs = pg.evaluate("getComputedStyle(document.querySelector(\"input[placeholder='Gõ mã đang sản xuất…']\")).fontSize")
    kiem(fs == "14px", "máy tính: ô Mã hàng giữ 14px", fs)
    ctx.close(); br.close()

print(f"\nĐã đo {tong_o} lượt ô nhập")
print(f"KẾT QUẢ: {dat} đạt · {hong} lỗi")
sys.exit(1 if hong else 0)
