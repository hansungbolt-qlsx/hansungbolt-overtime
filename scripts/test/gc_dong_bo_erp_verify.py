# Nút "Đồng bộ ERP" màn Gia công (anh Hữu 10/12/2026): bấm → POST /api/gc-guong (nhận mã yêu cầu) → tải lại (no-store)
# tới khi file gương mang đúng mã → hiện thùng 70 mới về + báo xong; app chính đọc ERP lỗi → báo lỗi, giữ số cũ.
# Chạy: VERCEL_GIT_COMMIT_SHA=test-a npx next dev -p 3108  rồi  python scripts/test/gc_dong_bo_erp_verify.py
import sys, os, json, re, time, hmac, hashlib, base64, copy
sys.stdout.reconfigure(encoding='utf-8')
ROOT = r'C:/hansungbolt-overtime'
env = {}
for f in ('.env.local', '.env'):
    p = os.path.join(ROOT, f)
    if os.path.exists(p):
        for l in open(p, encoding='utf-8'):
            if '=' in l and not l.strip().startswith('#'):
                k, v = l.strip().split('=', 1); env.setdefault(k, v.strip().strip('"'))
GOC = 'http://localhost:3108'
b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip('=')
def ky(p):
    h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode()); q = b64(json.dumps(p, separators=(",", ":")).encode())
    return f"{h}.{q}.{b64(hmac.new(env['JWT_SECRET'].encode(), f'{h}.{q}'.encode(), hashlib.sha256).digest())}"
now = int(time.time())
SES = ky({"userId": "kiemthu-gc", "username": "qlsx", "fullName": "KIỂM THỬ", "role": "admin", "department": "QLSX", "iat": now, "exp": now + 3600})
CU = {"at": "2026-12-10T01:00:00.000Z",
      "ncc": [{"ma": "NPT", "ten": "NPT", "cong_doan": "80", "dat_cuoi": "2026-12-09"}],
      "cho_dat": [{"saeji_no": "202612001", "cong_doan": "80", "ma_hang": "RL-MA", "ten_hang": "R/L", "vao": 5000, "da_dat": 0}],
      "cho_ve": [], "thung_cho": []}
MOI = copy.deepcopy(CU)
MOI["thung_cho"] = [{"thung": "20261210-0007", "cd_sau": "80", "ngay_ve": "20261210", "saeji_no": "202612002",
                     "ma_hang": "040120-T12W", "ten_hang": "A", "kg": 121, "ncc_goi_y": "NPT"}]
ok = bad = 0
def ck(c, m, x=''):
    global ok, bad
    ok += bool(c); bad += (not c); print(('   ok ' if c else '   SAI ') + m, x if not c else '')
from playwright.sync_api import sync_playwright

def chay(loi):
    st = {"post": 0, "get": 0, "no_store": 0, "yc": None}
    def guong(r):
        if r.request.method == 'POST':
            st["post"] += 1; st["yc"] = f"yc-test-{st['post']}"
            return r.fulfill(status=200, content_type='application/json', body=json.dumps({"yc": st["yc"]}))
        st["get"] += 1
        if '?t=' in r.request.url:      # URL mỗi lượt khác nhau ⇒ không thể lấy bản đệm 5 phút của trình duyệt
            st["no_store"] += 1
        # agent cần ~2 lượt tải mới làm xong (như thật: 15 giây kiểm + đọc ERP)
        if st["yc"] and st["get"] >= 3:
            d = copy.deepcopy(CU if loi else MOI)
            d.update(at="2026-12-10T03:40:00.000Z", yc=st["yc"], yc_loi=("App chính đồng bộ lỗi: ERP không trả lời" if loi else None))
            return r.fulfill(status=200, content_type='application/json', body=json.dumps(d),
                             headers={'cache-control': 'private, max-age=300'})
        return r.fulfill(status=200, content_type='application/json', body=json.dumps(CU),
                         headers={'cache-control': 'private, max-age=300'})
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        ctx = br.new_context(viewport={'width': 390, 'height': 844})
        ctx.add_cookies([{'name': 'session', 'value': SES, 'url': GOC}])
        pg = ctx.new_page()
        pg.route('**/api/gc-guong*', guong)
        pg.route('**/api/gc-slips**', lambda r: r.fulfill(status=200, content_type='application/json',
                                                           body=json.dumps({"slips": [], "giu_cho": {}})))
        pg.goto(f'{GOC}/dashboard/gia-cong', wait_until='load', timeout=180000)
        nut = pg.get_by_role('button', name=re.compile('Đồng bộ ERP'))
        nut.wait_for(timeout=120000)
        pg.get_by_text('Danh sách đổi lần cuối lúc').first.wait_for(timeout=15000)
        body = pg.inner_text('body')
        ck('Danh sách đổi lần cuối lúc' in body, 'hiện giờ danh sách đổi lần cuối')
        ck('Thùng 70 đã về' not in body, 'trước khi bấm: chưa có thùng 70')
        sx = pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        ck(sx, 'không tràn ngang trên iPhone (390 px)')
        nut.click()
        pg.wait_for_timeout(500)
        ck(pg.get_by_role('button', name=re.compile('Đang đồng bộ')).is_disabled(), 'đang chờ: nút khoá, chữ "Đang đồng bộ…"')
        pg.wait_for_function("() => !document.body.innerText.includes('Đang đồng bộ')", timeout=40000)
        body = pg.inner_text('body')
        ck(st["post"] == 1, 'gửi đúng 1 yêu cầu', st)
        ck(st["no_store"] >= 1, 'mỗi lượt tải lại có ?t= riêng (không dùng bản đệm 5 phút)', st)
        if loi:
            ck('ERP không trả lời' in body and 'đang hiện số lần trước' in body, 'lỗi đọc ERP → báo lỗi, giữ số cũ')
            ck('Thùng 70 đã về' not in body, 'lỗi: không đổi danh sách')
        else:
            ck('Đã đồng bộ ERP lúc' in body, 'xong → báo "Đã đồng bộ ERP lúc …"')
            ck('Thùng 70 đã về' in body and '1 thùng' in body, 'thùng 70 vừa về hiện ngay ở màn Đặt 80')
        br.close()

print('1. Đồng bộ thành công'); chay(False)
print('2. App chính đọc ERP lỗi'); chay(True)
print(f'\nKẾT QUẢ: {ok} ok · {bad} SAI')
sys.exit(1 if bad else 0)
