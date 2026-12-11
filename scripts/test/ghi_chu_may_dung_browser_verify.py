# -*- coding: utf-8 -*-
"""BÀI KIỂM TRÌNH DUYỆT — GHI CHÚ LÝ DO DỪNG MÁY mọi mã (anh Hữu 10/12/2026); khung lấy từ may_dung_rl_browser_verify.py.

🛑 Không ghi gì, không chạm machine_stop_reasons thật:
   · MỌI lệnh /api/stop-reasons bị chặn ngay trong trình duyệt, trả dữ liệu GIẢ (máy chủ thử không
     bao giờ chạy phần tự chép) · POST/PATCH/PUT/DELETE khác cũng bị chặn.
   · Giờ trình duyệt đặt giả (Playwright clock) để thử mốc 15:30 / Chủ nhật.
    VERCEL_GIT_COMMIT_SHA=test-a npx next dev -p 3108
    python scripts/test/ghi_chu_may_dung_browser_verify.py http://localhost:3108 <thư mục ảnh>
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
MAY_RL = ["RL-02", "RL-03", "RL-24", "SM-01", "SM-06", "SM-2A", "CT-01", "CT-02"]
LY_DO = [
    {"stop_date": "2026-11-07", "machine_code": "RL-24", "department": "RL", "reason_code": "NP", "reason_text": None,
     "created_by_name": "Tự động từ 06/11", "updated_at": "2026-11-07T00:30:00+00:00", "dismissed": False},
    {"stop_date": "2026-11-07", "machine_code": "SM-06", "department": "RL", "reason_code": "MT", "reason_text": "Hư bơm",
     "created_by_name": "Tổ trưởng RL", "updated_at": "2026-11-07T02:05:00+00:00", "dismissed": False},
]
gui, hoi = [], []


def stop_api(route):
    req = route.request
    hoi.append(req.method + " " + req.url)
    if req.method != "GET":
        gui.append({"method": req.method, "body": json.loads(req.post_data or "null")})
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True}))
        return
    route.fulfill(status=200, content_type="application/json", body=json.dumps(
        {"date": "2026-11-07", "reasons": LY_DO, "machines": [{"code": c, "department": "RL"} for c in MAY_RL]}))


def chan(route):
    if route.request.method in ("POST", "PATCH", "PUT", "DELETE"):
        gui.append({"method": route.request.method, "url": route.request.url})
        route.fulfill(status=200, content_type="application/json", body="{}")
    else:
        route.continue_()


from playwright.sync_api import sync_playwright  # noqa: E402


def mo(br, role, dept, gio):
    ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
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
    return ctx, pg


T = datetime(2026, 11, 7, 10, 0, tzinfo=VN)

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx, pg = mo(br, "leader", "RL", T)
    pg.get_by_role("button", name=re.compile("Máy dừng hôm nay")).click()
    pg.get_by_text("Máy RL", exact=False).first.wait_for(timeout=30000)
    pg.wait_for_timeout(400)

    print("1. Ô máy có ghi chú → ✎")
    kiem("✎" in pg.get_by_role("button", name=re.compile("^SM-06")).inner_text(), "SM-06 (Hư bơm) có ✎")
    kiem("✎" not in pg.get_by_role("button", name=re.compile("^RL-24")).inner_text(), "RL-24 (không ghi chú) không ✎")

    print("2. Mở máy đã có ghi chú → điền sẵn; đổi BD → nhắc ẩn vì đã có chữ")
    pg.get_by_role("button", name=re.compile("^SM-06")).click(); pg.wait_for_timeout(300)
    o = pg.locator("input[maxlength='120']")
    kiem(o.count() == 1 and o.input_value() == "Hư bơm", "ô ghi chú điền sẵn 'Hư bơm'", o.input_value() if o.count() else "")
    kiem(pg.get_by_text("(không bắt buộc)", exact=True).count() == 1, "MT: không bắt buộc")
    pg.get_by_role("button", name=re.compile("^BD — Hư máy")).click()
    kiem(pg.get_by_text(re.compile("Nên ghi rõ hư gì")).count() == 0, "có chữ rồi → không nhắc")
    o.fill(""); pg.wait_for_timeout(100)
    kiem(pg.get_by_text(re.compile("Nên ghi rõ hư gì")).count() == 1, "BD trống → nhắc nên ghi rõ")
    kiem(pg.get_by_role("button", name="Lưu", exact=True).is_enabled(), "BD trống vẫn Lưu được (không chặn)")
    pg.screenshot(path=str(ANH / "gc_bd_nhac.png"), full_page=True)
    o.fill("hư biến tần")
    pg.get_by_role("button", name="Lưu", exact=True).click(); pg.wait_for_timeout(500)
    p = [g for g in gui if g.get("body")]
    kiem(p and p[-1]["body"].get("reason_code") == "BD" and p[-1]["body"].get("reason_text") == "hư biến tần",
         "gửi BD + 'hư biến tần'", p[-1] if p else None)

    print("3. Máy chưa dừng: chọn NP → có ô ghi chú; Etc trống → khoá Lưu")
    pg.get_by_role("button", name=re.compile("^RL-02")).click(); pg.wait_for_timeout(300)
    kiem(pg.locator("input[maxlength='120']").count() == 0, "chưa chọn mã → chưa có ô")
    pg.get_by_role("button", name=re.compile("^NP — ")).click()
    kiem(pg.locator("input[maxlength='120']").count() == 1, "chọn NP → có ô ghi chú")
    pg.get_by_role("button", name=re.compile("^Etc — ")).click()
    kiem(pg.get_by_text("(bắt buộc)").count() == 1 and not pg.get_by_role("button", name="Lưu", exact=True).is_enabled(),
         "Etc trống → bắt buộc, khoá Lưu")
    pg.locator("input[maxlength='120']").fill("chờ điện")
    kiem(pg.get_by_role("button", name="Lưu", exact=True).is_enabled(), "Etc có chữ → mở Lưu")
    pg.screenshot(path=str(ANH / "gc_etc.png"), full_page=True)
    pg.get_by_role("button", name="Lưu", exact=True).click(); pg.wait_for_timeout(500)
    p = [g for g in gui if g.get("body")]
    kiem(p[-1]["body"].get("reason_code") == "ETC" and p[-1]["body"].get("reason_text") == "chờ điện", "gửi ETC + 'chờ điện'")
    kiem(all("supabase" not in h for h in hoi), "không gọi Supabase thật")
    ctx.close(); br.close()

print(f"\nKẾT QUẢ: {dat} đạt · {hong} lỗi")
sys.exit(1 if hong else 0)
