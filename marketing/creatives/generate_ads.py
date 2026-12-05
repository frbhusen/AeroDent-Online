#!/usr/bin/env python3
"""
AeroDent Ad Creative Generator
Generates 8 ready-to-upload high-resolution PNG creatives for Meta (Feed, Carousel, Stories)
and TikTok / Reels using AeroDent's brand tokens, Cairo Arabic variable font, and real assets.
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = Path(__file__).resolve().parent
SRC_DIR = OUT_DIR / "src"
LOGO_PATH = ROOT / "web" / "landing page" / "assets" / "logo-full.png"

CAIRO_PATH = Path("/home/husen/.local/share/fonts/Cairo-VariableFont_slnt,wght.ttf")
FALLBACK_BOLD = Path("/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf")
FALLBACK_REG = Path("/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf")

# AeroDent Brand Palette
NAVY_DARK = (7, 26, 44)        # #071a2c
NAVY = (11, 41, 66)           # #0b2942
NAVY_MID = (12, 58, 88)       # #0c3a58
PRIMARY = (3, 105, 161)       # #0369a1
SKY = (14, 165, 233)          # #0ea5e9
SKY_LIGHT = (125, 211, 252)   # #7dd3fc
CREAM = (247, 242, 232)       # #f7f2e8
WHITE = (255, 255, 255)
INK = (15, 23, 42)            # #0f172a
MUTED = (91, 107, 128)        # #5b6b80
MUTED_LIGHT = (186, 206, 226)
EMERALD = (16, 185, 129)      # #10b981
AMBER = (245, 158, 11)        # #f59e0b
RED = (239, 68, 68)           # #ef4444
PURPLE = (139, 92, 246)       # #8b5cf6


def ltr(text: str) -> str:
    """Keep Latin/number/price tokens strictly LTR inside RTL sentences."""
    return f"\u2066\u200E{text}\u200E\u2069"


def get_font(size: int, weight: int = 700) -> ImageFont.FreeTypeFont:
    if CAIRO_PATH.exists():
        f = ImageFont.truetype(str(CAIRO_PATH), size)
        try:
            f.set_variation_by_axes([weight, 0])
        except Exception:
            pass
        return f
    path = FALLBACK_BOLD if weight >= 600 else FALLBACK_REG
    return ImageFont.truetype(str(path), size)


def make_gradient_bg(w: int, h: int, top_rgb=NAVY_DARK, bottom_rgb=NAVY_MID, glow_pos=None, glow_rgb=SKY, glow_alpha=0.28) -> Image.Image:
    grad = Image.new("RGBA", (1, h))
    for y in range(h):
        t = y / max(h - 1, 1)
        r = int(top_rgb[0] * (1 - t) + bottom_rgb[0] * t)
        g = int(top_rgb[1] * (1 - t) + bottom_rgb[1] * t)
        b = int(top_rgb[2] * (1 - t) + bottom_rgb[2] * t)
        grad.putpixel((0, y), (r, g, b, 255))
    base = grad.resize((w, h), Image.Resampling.BILINEAR)

    if glow_pos is not None:
        gx, gy, gr = glow_pos
        glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse((gx - gr, gy - gr, gx + gr, gy + gr), fill=(*glow_rgb, int(255 * glow_alpha)))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=int(gr * 0.45)))
        base = Image.alpha_composite(base, glow)

    grid = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    step = 60
    for x in range(0, w, step):
        gd.line([(x, 0), (x, h)], fill=(255, 255, 255, 7), width=1)
    for y in range(0, h, step):
        gd.line([(0, y), (w, y)], fill=(255, 255, 255, 7), width=1)
    return Image.alpha_composite(base, grid)


def paste_card(canvas: Image.Image, box, radius=26, fill=(255, 255, 255, 22), outline=(255, 255, 255, 48), outline_w=2, shadow=True):
    x1, y1, x2, y2 = box
    if shadow:
        sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        sd.rounded_rectangle((x1, y1 + 10, x2, y2 + 14), radius=radius, fill=(3, 12, 24, 95))
        sh = sh.filter(ImageFilter.GaussianBlur(18))
        canvas.alpha_composite(sh)
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=outline_w)
    canvas.alpha_composite(layer)


def rtl_text(draw: ImageDraw.ImageDraw, xy, text: str, font, fill=WHITE, anchor="ra"):
    draw.text(xy, text, font=font, fill=fill, anchor=anchor, direction="rtl", language="ar")


def ltr_text(draw: ImageDraw.ImageDraw, xy, text: str, font, fill=WHITE, anchor="la"):
    draw.text(xy, text, font=font, fill=fill, anchor=anchor, direction="ltr", language="en")


def center_rtl_text(draw: ImageDraw.ImageDraw, cx: int, y: int, text: str, font, fill=WHITE):
    draw.text((cx, y), text, font=font, fill=fill, anchor="ma", direction="rtl", language="ar")


def draw_check_badge(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int = 15, bg=EMERALD, fg=WHITE):
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=bg)
    draw.line([(cx - int(r * 0.45), cy + int(r * 0.05)), (cx - int(r * 0.1), cy + int(r * 0.42)), (cx + int(r * 0.5), cy - int(r * 0.35))], fill=fg, width=max(3, r // 4), joint="curve")


def draw_x_badge(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int = 17, bg=(239, 68, 68, 45), fg=RED):
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=bg, outline=fg, width=2)
    o = int(r * 0.42)
    draw.line([(cx - o, cy - o), (cx + o, cy + o)], fill=fg, width=3)
    draw.line([(cx - o, cy + o), (cx + o, cy - o)], fill=fg, width=3)


def draw_left_arrow(draw: ImageDraw.ImageDraw, cx: int, cy: int, size: int = 11, col=WHITE, width: int = 4):
    """Clean RTL call-to-action left arrow (<-)."""
    draw.line([(cx + size, cy), (cx - size, cy)], fill=col, width=width)
    draw.line([(cx - size + int(size * 0.65), cy - int(size * 0.65)), (cx - size, cy), (cx - size + int(size * 0.65), cy + int(size * 0.65))], fill=col, width=width, joint="curve")


def wrap_rtl(draw: ImageDraw.ImageDraw, text: str, font, max_w: int) -> list[str]:
    words = text.split(" ")
    lines = []
    cur = ""
    for w in words:
        cand = w if not cur else f"{cur} {w}"
        bbox = draw.textbbox((0, 0), cand, font=font, direction="rtl", language="ar")
        if (bbox[2] - bbox[0]) <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_rtl_block(draw: ImageDraw.ImageDraw, right_x: int, top_y: int, text: str, font, max_w: int, fill=WHITE, line_gap: int = 12, align="right") -> int:
    lines = wrap_rtl(draw, text, font, max_w)
    y = top_y
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font, direction="rtl", language="ar")
        lh = bbox[3] - bbox[1]
        if align == "right":
            rtl_text(draw, (right_x, y), line, font, fill=fill, anchor="ra")
        elif align == "center":
            center_rtl_text(draw, right_x, y, line, font, fill=fill)
        y += max(lh, int(font.size * 1.22)) + line_gap
    return y


def draw_brand_header(canvas: Image.Image, y=52, dark_mode=True, right_badge_text=None, badge_bg=SKY, brand_pill=False):
    w = canvas.width
    if brand_pill:
        paste_card(canvas, (48, y - 10, 412, y + 78), radius=24, fill=(7, 26, 44, 185), outline=(255, 255, 255, 45), outline_w=1, shadow=False)
    logo = Image.open(LOGO_PATH).convert("RGBA").resize((68, 68), Image.Resampling.LANCZOS)
    canvas.alpha_composite(logo, (64, y))
    d = ImageDraw.Draw(canvas)
    f_brand = get_font(34, 800)
    f_sub = get_font(19, 700)
    brand_col = WHITE if dark_mode else NAVY
    sub_col = SKY_LIGHT if dark_mode else PRIMARY
    ltr_text(d, (146, y + 2), "AeroDent", f_brand, fill=brand_col)
    rtl_text(d, (146, y + 40), "منصة إدارة عيادات الأسنان", f_sub, fill=sub_col, anchor="la")

    if right_badge_text:
        f_b = get_font(22, 700)
        bb = d.textbbox((0, 0), right_badge_text, font=f_b, direction="rtl", language="ar")
        bw = (bb[2] - bb[0]) + 44
        bh = 48
        bx2 = w - 64
        bx1 = bx2 - bw
        by1 = y + 10
        paste_card(canvas, (bx1, by1, bx2, by1 + bh), radius=24, fill=(*badge_bg, 45 if dark_mode else 30), outline=(*badge_bg, 165), outline_w=2, shadow=False)
        d = ImageDraw.Draw(canvas)
        center_rtl_text(d, (bx1 + bx2) // 2, by1 + 6, right_badge_text, f_b, fill=(SKY_LIGHT if (dark_mode and badge_bg == SKY) else (badge_bg if not dark_mode else WHITE)))


def draw_cta_footer(canvas: Image.Image, btn_text: str, sub_note: str, y=936, dark_mode=True):
    w = canvas.width
    d = ImageDraw.Draw(canvas)
    f_btn = get_font(27, 800)
    bb = d.textbbox((0, 0), btn_text, font=f_btn, direction="rtl", language="ar")
    tw = bb[2] - bb[0]
    bw = tw + 102
    bh = 78
    bx2 = w - 64
    bx1 = bx2 - bw
    paste_card(canvas, (bx1, y, bx2, y + bh), radius=39, fill=(*SKY, 255) if dark_mode else (*PRIMARY, 255), outline=(255, 255, 255, 95), outline_w=2, shadow=True)
    d = ImageDraw.Draw(canvas)
    rtl_text(d, (bx2 - 32, y + 16), btn_text, f_btn, fill=WHITE)
    draw_left_arrow(d, bx1 + 38, y + bh // 2 + 2, size=11, col=WHITE, width=4)

    f_url = get_font(21, 700)
    f_wa = get_font(20, 700)
    f_note = get_font(18, 600)
    url_col = SKY_LIGHT if dark_mode else PRIMARY
    wa_col = EMERALD if dark_mode else (5, 150, 105)
    note_col = MUTED_LIGHT if dark_mode else MUTED
    ltr_text(d, (64, y - 6), "aerodent-online.husr0.codes", f_url, fill=url_col)
    d.ellipse((64, y + 33, 74, y + 43), fill=wa_col)
    ltr_text(d, (82, y + 22), "WhatsApp: +963 950 052 045", f_wa, fill=wa_col)
    rtl_text(d, (64, y + 52), sub_note, f_note, fill=note_col, anchor="la")


def draw_tooth_icon(draw: ImageDraw.ImageDraw, cx: int, cy: int, scale: float, fill_col, ring_col=None):
    w = int(26 * scale)
    h = int(32 * scale)
    draw.rounded_rectangle((cx - w, cy - h, cx + w, cy + int(4 * scale)), radius=int(12 * scale), fill=fill_col)
    draw.polygon([
        (cx - w + int(3 * scale), cy),
        (cx - int(3 * scale), cy),
        (cx - int(8 * scale), cy + h),
        (cx - w + int(8 * scale), cy + h),
    ], fill=fill_col)
    draw.polygon([
        (cx + int(3 * scale), cy),
        (cx + w - int(3 * scale), cy),
        (cx + w - int(8 * scale), cy + h),
        (cx + int(8 * scale), cy + h),
    ], fill=fill_col)
    if ring_col:
        r = int(42 * scale)
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=ring_col, width=3)


# ==============================================================================
# AD 01: Odontogram -> Auto-Treatments & Auto-Invoice (1080x1080)
# ==============================================================================
def build_ad_01():
    im = make_gradient_bg(1080, 1080, NAVY_DARK, NAVY_MID, glow_pos=(540, 600, 440), glow_rgb=SKY, glow_alpha=0.26)
    draw_brand_header(im, y=48, dark_mode=True, right_badge_text="ميزة حصرية لتوفير وقت الطبيب", badge_bg=SKY)

    d = ImageDraw.Draw(im)
    f_h1 = get_font(52, 900)
    f_sub = get_font(27, 600)

    y = draw_rtl_block(
        d, 1016, 148,
        "سجّل الإجراء على السن.. والنظام يُنشئ العلاج والفاتورة تلقائياً!",
        f_h1, max_w=952, fill=WHITE, line_gap=4
    )
    draw_rtl_block(
        d, 1016, y + 8,
        "بدون إعادة إدخال وبدون نسيان أي إجراء بين غرفة العلاج ومكتب الاستقبال.",
        f_sub, max_w=952, fill=SKY_LIGHT, line_gap=4
    )

    paste_card(im, (64, 378, 1016, 636), radius=28, fill=(13, 47, 77, 230), outline=(125, 211, 252, 90), outline_w=2)
    d = ImageDraw.Draw(im)
    rtl_text(d, (980, 398), "١. مخطط الأسنان التفاعلي — اختر السن وحدّد الإجراء", get_font(25, 800), fill=WHITE)

    tooth_colors = [
        (203, 213, 225),
        SKY,
        (203, 213, 225),
        AMBER,
        PURPLE,
        (203, 213, 225),
        EMERALD,
        RED,
    ]
    tooth_nums = ["18", "17", "16", "15", "14", "13", "12", "11"]
    start_x = 148
    spacing = 112
    f_num = get_font(18, 700)
    for i, col in enumerate(tooth_colors):
        tx = start_x + i * spacing
        ty = 508
        ring = SKY_LIGHT if i == 4 else None
        draw_tooth_icon(d, tx, ty, 0.95, col, ring_col=ring)
        ltr_text(d, (tx - 11, ty + 38), tooth_nums[i], f_num, fill=SKY_LIGHT if i == 4 else MUTED_LIGHT)

    legends = [("تسوس", RED), ("حشوة", SKY), ("تاج", AMBER), ("علاج عصب (محدّد)", PURPLE), ("زرعة", EMERALD)]
    lx = 980
    f_leg = get_font(19, 700)
    for label, col in legends:
        bb = d.textbbox((0, 0), label, font=f_leg, direction="rtl", language="ar")
        lw = bb[2] - bb[0]
        d.ellipse((lx - 14, 594, lx, 608), fill=col)
        rtl_text(d, (lx - 22, 582), label, f_leg, fill=WHITE)
        lx -= (lw + 52)

    d.line([(310, 638), (310, 684)], fill=SKY_LIGHT, width=4)
    d.polygon([(300, 678), (320, 678), (310, 694)], fill=SKY_LIGHT)
    d.line([(770, 638), (770, 684)], fill=EMERALD, width=4)
    d.polygon([(760, 678), (780, 678), (770, 694)], fill=EMERALD)

    paste_card(im, (556, 696, 1016, 892), radius=24, fill=(16, 58, 92, 235), outline=(16, 185, 129, 150), outline_w=2)
    paste_card(im, (64, 696, 524, 892), radius=24, fill=(16, 58, 92, 235), outline=(14, 165, 233, 150), outline_w=2)

    d = ImageDraw.Draw(im)
    draw_check_badge(d, 594, 738, r=15, bg=EMERALD, fg=NAVY_DARK)
    rtl_text(d, (984, 716), "٢. سجل العلاجات (تلقائي)", get_font(25, 800), fill=EMERALD)
    rtl_text(d, (984, 764), f"السن {ltr('#14')} — علاج عصب جذور", get_font(23, 700), fill=WHITE)
    rtl_text(d, (984, 806), "مربوط بملف المريض والزيارة فوراً", get_font(20, 600), fill=MUTED_LIGHT)
    rtl_text(d, (984, 842), "الحالة: مكتمل وموثّق بالتاريخ", get_font(19, 700), fill=SKY_LIGHT)

    draw_check_badge(d, 102, 738, r=15, bg=SKY, fg=WHITE)
    rtl_text(d, (492, 716), "٣. الفاتورة والمحاسبة (تلقائي)", get_font(25, 800), fill=SKY_LIGHT)
    rtl_text(d, (492, 764), "بند علاج عصب مضاف للاستقبال", get_font(23, 700), fill=WHITE)
    rtl_text(d, (492, 806), "جاهز للتحصيل أو الدفعات الجزئية", get_font(20, 600), fill=MUTED_LIGHT)
    rtl_text(d, (492, 842), "صفر أخطاء حسابية في نهاية اليوم", get_font(19, 700), fill=EMERALD)

    draw_cta_footer(im, "جرّب النظام مجاناً 14 يوماً", f"بدون بطاقة ائتمان • يبدأ من {ltr('$10')} شهرياً", y=934, dark_mode=True)
    out = OUT_DIR / "ad-01-odontogram-auto-billing-1080x1080.png"
    im.convert("RGB").save(out, quality=95)
    return out


# ==============================================================================
# AD 02: Hero Dentist Photo + Live Glass Dashboard (1080x1080)
# ==============================================================================
def build_ad_02():
    photo = Image.open(SRC_DIR / "dentist_hero.jpg").convert("RGBA")
    pw, ph = photo.size
    target_h = 1080
    scale = target_h / ph
    nw = int(pw * scale)
    photo_r = photo.resize((nw, target_h), Image.Resampling.LANCZOS)
    im = Image.new("RGBA", (1080, 1080), (*NAVY_DARK, 255))
    im.paste(photo_r.crop((0, 0, min(nw, 1080), 1080)), (0, 0))

    ov = Image.new("RGBA", (1080, 1080), (0, 0, 0, 0))
    for x in range(1080):
        if x < 300:
            a = 30
        elif x < 680:
            t = (x - 300) / 380.0
            a = int(30 + t * 212)
        else:
            a = 242
        for y in range(1080):
            by = max(0, (y - 780) / 300.0)
            af = min(250, int(a + by * (252 - a)))
            ov.putpixel((x, y), (*NAVY_DARK, af))
    im = Image.alpha_composite(im, ov)

    draw_brand_header(im, y=46, dark_mode=True, right_badge_text="مصمّم للعيادات العربية", badge_bg=EMERALD, brand_pill=True)

    d = ImageDraw.Draw(im)
    f_h1 = get_font(52, 900)
    f_sub = get_font(26, 600)

    y = draw_rtl_block(
        d, 1016, 165,
        "ودّع الدفاتر الورقية وفوضى رسائل الواتساب",
        f_h1, max_w=600, fill=WHITE, line_gap=6
    )
    draw_rtl_block(
        d, 1016, y + 10,
        "المرضى، المواعيد، الأشعة، الوصفات، الفواتير والمخزون في منصة سحابية واحدة آمنة.",
        f_sub, max_w=590, fill=SKY_LIGHT, line_gap=6
    )

    paste_card(im, (430, 470, 1016, 795), radius=26, fill=(12, 46, 75, 228), outline=(125, 211, 252, 110), outline_w=2)
    d = ImageDraw.Draw(im)
    rtl_text(d, (984, 492), "لوحة تحكم العيادة — اليوم", get_font(23, 800), fill=WHITE)
    d.ellipse((458, 506, 472, 520), fill=EMERALD)
    ltr_text(d, (480, 495), "Live", get_font(19, 700), fill=EMERALD)

    stats = [
        ("مرضى نشطون", "128", SKY_LIGHT),
        ("مواعيد اليوم", "17", EMERALD),
        ("نسبة الحضور", "94%", AMBER),
    ]
    sw = 166
    for idx, (lbl, val, col) in enumerate(stats):
        sx2 = 986 - idx * (sw + 16)
        sx1 = sx2 - sw
        paste_card(im, (sx1, 548, sx2, 656), radius=18, fill=(255, 255, 255, 18), outline=(255, 255, 255, 38), outline_w=1, shadow=False)
        d = ImageDraw.Draw(im)
        d.text(((sx1 + sx2) // 2, 558), val, font=get_font(34, 900), fill=col, anchor="ma")
        center_rtl_text(d, (sx1 + sx2) // 2, 610, lbl, get_font(19, 700), fill=WHITE)

    d = ImageDraw.Draw(im)
    draw_check_badge(d, 972, 700, r=12, bg=EMERALD, fg=NAVY_DARK)
    rtl_text(d, (948, 678), "صلاحيات مستقلة للطبيب والسكرتير", get_font(22, 700), fill=WHITE)
    draw_check_badge(d, 972, 744, r=12, bg=SKY, fg=WHITE)
    rtl_text(d, (948, 722), "يعمل من اللابتوب، التابلت، والموبايل بدون تثبيت", get_font(21, 700), fill=SKY_LIGHT)

    pills = ["واجهة عربية كاملة", "بيانات معزولة وآمنة لكل عيادة", "نسخ احتياطي بضغطة زر"]
    px = 1016
    f_p = get_font(20, 700)
    for p in pills:
        bb = d.textbbox((0, 0), p, font=f_p, direction="rtl", language="ar")
        pw_box = (bb[2] - bb[0]) + 34
        paste_card(im, (px - pw_box, 830, px, 880), radius=24, fill=(7, 26, 44, 190), outline=(125, 211, 252, 95), outline_w=1, shadow=False)
        d = ImageDraw.Draw(im)
        center_rtl_text(d, px - pw_box // 2, 837, p, f_p, fill=WHITE)
        px -= (pw_box + 14)

    draw_cta_footer(im, "ابدأ تجربتك المجانية خلال دقيقة", "14 يوماً مجاناً بكامل المزايا • بدون أي التزام", y=934, dark_mode=True)
    out = OUT_DIR / "ad-02-hero-dentist-clarity-1080x1080.png"
    im.convert("RGB").save(out, quality=95)
    return out


# ==============================================================================
# AD 03: Founder Launch Offer & Pricing ($10 / $15 / $25 + 30% Lifetime Off)
# ==============================================================================
def build_ad_03():
    im = Image.new("RGBA", (1080, 1080), (*CREAM, 255))
    top_banner = make_gradient_bg(1080, 360, NAVY_DARK, NAVY_MID, glow_pos=(820, 180, 320), glow_rgb=SKY, glow_alpha=0.25)
    im.paste(top_banner, (0, 0))

    draw_brand_header(im, y=42, dark_mode=True, right_badge_text="عرض الإطلاق — أول 10 عيادات فقط!", badge_bg=AMBER)

    d = ImageDraw.Draw(im)
    center_rtl_text(d, 540, 142, f"خصم {ltr('30%')} مدى الحياة على جميع الخطط", get_font(50, 900), fill=WHITE)
    center_rtl_text(d, 540, 224, "كل المزايا مفتوحة بالكامل — الفرق فقط بعدد الأطباء والسكرتارية", get_font(26, 600), fill=SKY_LIGHT)
    center_rtl_text(d, 540, 276, "جرّب مجاناً لمدة 14 يوماً بدون بطاقة ائتمان، وقرّر بعد التجربة!", get_font(23, 700), fill=AMBER)

    plans = [
        {
            "x": (716, 1016),
            "name": "فردية",
            "who": "لطبيب واحد مستقل",
            "old": "$10",
            "new": "$7",
            "docs": "طبيب واحد",
            "secs": "سكرتير واحد",
            "featured": False,
        },
        {
            "x": (390, 690),
            "name": "عيادة",
            "who": "للعيادات الصغيرة والمتوسطة",
            "old": "$15",
            "new": "$10.5",
            "docs": "حتى 3 أطباء",
            "secs": "حتى 3 سكرتارية",
            "featured": True,
        },
        {
            "x": (64, 364),
            "name": "مركز",
            "who": "للمراكز متعددة الأطباء",
            "old": "$25",
            "new": "$17.5",
            "docs": "حتى 8 أطباء",
            "secs": "حتى 8 سكرتارية",
            "featured": False,
        },
    ]

    for p in plans:
        x1, x2 = p["x"]
        cx = (x1 + x2) // 2
        y1 = 392 if p["featured"] else 412
        y2 = 825
        bg = (*NAVY, 255) if p["featured"] else (*WHITE, 255)
        border = (*SKY, 255) if p["featured"] else (203, 213, 225, 255)
        paste_card(im, (x1, y1, x2, y2), radius=26, fill=bg, outline=border, outline_w=3 if p["featured"] else 2, shadow=True)
        d = ImageDraw.Draw(im)

        if p["featured"]:
            paste_card(im, (cx - 92, y1 - 22, cx + 92, y1 + 22), radius=22, fill=(*AMBER, 255), outline=(255, 255, 255, 180), outline_w=2, shadow=False)
            d = ImageDraw.Draw(im)
            center_rtl_text(d, cx, y1 - 18, "الأكثر طلباً", get_font(20, 800), fill=NAVY_DARK)

        title_col = WHITE if p["featured"] else NAVY
        sub_col = SKY_LIGHT if p["featured"] else MUTED
        price_col = EMERALD if not p["featured"] else SKY_LIGHT

        center_rtl_text(d, cx, y1 + 28, p["name"], get_font(36, 900), fill=title_col)
        center_rtl_text(d, cx, y1 + 80, p["who"], get_font(20, 600), fill=sub_col)

        f_old = get_font(24, 700)
        old_str = f"{p['old']}/mo"
        ob = d.textbbox((0, 0), old_str, font=f_old)
        ow = ob[2] - ob[0]
        ox = cx - ow // 2
        oy = y1 + 126
        ltr_text(d, (ox, oy), old_str, f_old, fill=RED if not p["featured"] else AMBER)
        d.line([(ox - 4, oy + 22), (ox + ow + 4, oy + 22)], fill=RED if not p["featured"] else AMBER, width=3)

        d.text((cx, y1 + 162), p["new"], font=get_font(56, 900), fill=price_col, anchor="ma")
        center_rtl_text(d, cx, y1 + 232, "شهرياً مدى الحياة (بعرض الإطلاق)", get_font(17, 700), fill=sub_col)

        d.line([(x1 + 28, y1 + 276), (x2 - 28, y1 + 276)], fill=(255, 255, 255, 40) if p["featured"] else (226, 232, 240, 255), width=2)

        item_col = WHITE if p["featured"] else INK
        feats = [
            (p["docs"], item_col),
            (p["secs"], item_col),
            ("جميع الوحدات والمزايا", EMERALD if p["featured"] else PRIMARY),
        ]
        fy = y1 + 292
        for ftxt, fcol in feats:
            f_feat = get_font(21, 700)
            fb = d.textbbox((0, 0), ftxt, font=f_feat, direction="rtl", language="ar")
            fw = fb[2] - fb[0]
            # Center the pair (badge on right + text) inside the card
            total_w = fw + 30
            right_edge = cx + total_w // 2
            draw_check_badge(d, right_edge - 10, fy + 18, r=10, bg=EMERALD, fg=WHITE)
            rtl_text(d, (right_edge - 28, fy), ftxt, f_feat, fill=fcol)
            fy += 42

    paste_card(im, (64, 848, 1016, 910), radius=18, fill=(*NAVY_MID, 22), outline=(*PRIMARY, 80), outline_w=2, shadow=False)
    d = ImageDraw.Draw(im)
    center_rtl_text(
        d, 540, 858,
        f"مكافأة الدفع السنوي: ادفع {ltr('8')} أشهر فقط واحصل على سنة كاملة ({ltr('4')} أشهر مجاناً)!",
        get_font(23, 800), fill=NAVY
    )

    draw_cta_footer(im, "احجز مقعد عيادتك الآن مجاناً", "التجربة جاهزة خلال 60 ثانية • أسعار خاصة حسب البلد", y=936, dark_mode=False)
    out = OUT_DIR / "ad-03-founder-offer-pricing-1080x1080.png"
    im.convert("RGB").save(out, quality=95)
    return out


# ==============================================================================
# AD 04: Vertical Story / Reels / TikTok (1080x1920) — Safe-Zone Engineered
# ==============================================================================
def build_ad_04():
    im = make_gradient_bg(1080, 1920, NAVY_DARK, NAVY_MID, glow_pos=(540, 1050, 560), glow_rgb=SKY, glow_alpha=0.25)

    # Composite luxury clinic desk photo into upper atmosphere with smooth alpha fade (zero seam!)
    desk = Image.open(SRC_DIR / "clinic_desk.jpg").convert("RGBA")
    dw, dh = desk.size
    desk_r = desk.resize((1080, int(dh * (1080 / dw))), Image.Resampling.LANCZOS).crop((0, 0, 1080, 760))
    mask = Image.new("L", (1080, 760), 0)
    for y in range(760):
        if y < 220:
            a = 115
        elif y < 740:
            t = (y - 220) / 520.0
            a = int(115 * ((1.0 - t) ** 1.35))
        else:
            a = 0
        for x in range(1080):
            mask.putpixel((x, y), a)
    desk_layer = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    desk_r.putalpha(mask)
    desk_layer.paste(desk_r, (0, 0))
    im = Image.alpha_composite(im, desk_layer)

    draw_brand_header(im, y=236, dark_mode=True, right_badge_text="تجربة مجانية 14 يوماً", badge_bg=EMERALD)

    d = ImageDraw.Draw(im)
    y = draw_rtl_block(
        d, 1000, 355,
        "عيادتك تستحق نظاماً أذكى من الدفاتر والواتساب",
        get_font(62, 900), max_w=920, fill=WHITE, line_gap=8
    )
    draw_rtl_block(
        d, 1000, y + 12,
        f"أدِر عيادة أسنانك من أي جهاز بواجهة عربية كاملة — يبدأ من {ltr('$10')} شهرياً فقط.",
        get_font(31, 600), max_w=920, fill=SKY_LIGHT, line_gap=6
    )

    features = [
        ("مخطط أسنان يكتب الفاتورة تلقائياً", "سجّل الحشوة أو العصب على السن فيُضاف للعلاجات والفواتير فوراً.", SKY_LIGHT),
        ("ملف مريض وأرشيف أشعة ووصفات", "ابحث بالاسم أو الهاتف واستعرض صور الأشعة والخطط العلاجية بلحظة.", EMERALD),
        ("صلاحيات دقيقة للطبيب والسكرتير", "السكرتير ينظّم المواعيد والفواتير، والملف السريري يبقى بيد الطبيب.", AMBER),
        ("جرد مخزون وتنبيهات انتهاء الصلاحية", "تتبّع المستلزمات والدفعات لتتفادى الهدر ونقص المواد المفاجئ.", PURPLE),
    ]

    cy = 720
    for title, desc, accent in features:
        paste_card(im, (72, cy, 1008, cy + 166), radius=26, fill=(14, 50, 82, 232), outline=(*accent, 130), outline_w=2)
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((968, cy + 34, 982, cy + 132), radius=7, fill=accent)
        rtl_text(d, (946, cy + 24), title, get_font(31, 800), fill=WHITE)
        rtl_text(d, (946, cy + 84), desc, get_font(23, 600), fill=MUTED_LIGHT)
        cy += 188

    paste_card(im, (72, 1484, 1008, 1682), radius=32, fill=(*SKY, 255), outline=(255, 255, 255, 160), outline_w=3, shadow=True)
    d = ImageDraw.Draw(im)
    cta_t = "حساب عيادتك جاهز خلال 60 ثانية — جرّب مجاناً"
    f_cta = get_font(34, 900)
    cb = d.textbbox((0, 0), cta_t, font=f_cta, direction="rtl", language="ar")
    cw = cb[2] - cb[0]
    right_x = 540 + (cw + 44) // 2
    rtl_text(d, (right_x, 1498), cta_t, f_cta, fill=WHITE)
    draw_left_arrow(d, right_x - cw - 26, 1526, size=13, col=WHITE, width=4)
    center_rtl_text(d, 540, 1568, f"عرض الإطلاق: خصم {ltr('30%')} مدى الحياة لأول {ltr('10')} عيادات", get_font(23, 800), fill=NAVY_DARK)
    ltr_text(d, (215, 1618), "aerodent-online.husr0.codes  •  WhatsApp: +963 950 052 045", get_font(22, 800), fill=WHITE)

    out = OUT_DIR / "ad-04-story-60sec-trial-1080x1920.png"
    im.convert("RGB").save(out, quality=95)
    return out


# ==============================================================================
# CAROUSEL (4 Connected 1080x1080 Slides)
# ==============================================================================
def draw_carousel_chrome(im: Image.Image, slide_idx: int, total: int = 4):
    arabic_nums = ["١", "٢", "٣", "٤"]
    draw_brand_header(im, y=46, dark_mode=True, right_badge_text=f"خطوة {arabic_nums[slide_idx - 1]} من {arabic_nums[total - 1]}", badge_bg=SKY)

    d = ImageDraw.Draw(im)
    dx = 64
    for i in range(1, total + 1):
        w_dot = 46 if i == slide_idx else 16
        col = SKY_LIGHT if i == slide_idx else (255, 255, 255, 70)
        d.rounded_rectangle((dx, 968, dx + w_dot, 984), radius=8, fill=col)
        dx += w_dot + 12

    if slide_idx < total:
        paste_card(im, (640, 938, 1016, 1006), radius=34, fill=(255, 255, 255, 24), outline=(125, 211, 252, 120), outline_w=2, shadow=False)
        d = ImageDraw.Draw(im)
        rtl_text(d, (990, 948), "اسحب لمشاهدة كيف يعمل", get_font(23, 800), fill=SKY_LIGHT)
        draw_left_arrow(d, 676, 974, size=10, col=SKY_LIGHT, width=3)


def build_carousel():
    outs = []

    # --- SLIDE 1: The Daily Clinic Chaos Hook ---
    s1 = make_gradient_bg(1080, 1080, NAVY_DARK, NAVY_MID, glow_pos=(260, 540, 420), glow_rgb=RED, glow_alpha=0.18)
    draw_carousel_chrome(s1, 1)
    d = ImageDraw.Draw(s1)
    y = draw_rtl_block(
        d, 1016, 168,
        "كم دقيقة تضيع يومياً في عيادتك بين الورق والواتساب؟",
        get_font(56, 900), max_w=952, fill=WHITE, line_gap=8
    )
    draw_rtl_block(
        d, 1016, y + 10,
        "أغلب العيادات تخسر وقتاً وإيرادات يومية بسبب ٤ مشاكل متكررة:",
        get_font(28, 600), max_w=952, fill=SKY_LIGHT
    )

    pains = [
        ("إجراءات تُنفّذ على كرسي العلاج وتُنسى في الفاتورة", RED),
        ("ضياع صور الأشعة والخطط العلاجية بين هواتف الأطباء", AMBER),
        ("تضارب المواعيد وعدم وضوح قائمة الانتظار للاستقبال", RED),
        ("نفاد مفاجئ لمواد العيادة أو انتهاء صلاحيتها دون تنبيه", AMBER),
    ]
    py = 448
    for txt, col in pains:
        paste_card(s1, (64, py, 1016, py + 96), radius=22, fill=(255, 255, 255, 16), outline=(*col, 120), outline_w=2, shadow=False)
        d = ImageDraw.Draw(s1)
        draw_x_badge(d, 974, py + 48, r=17, bg=col, fg=WHITE)
        rtl_text(d, (942, py + 22), txt, get_font(27, 700), fill=WHITE)
        py += 112

    p1 = OUT_DIR / "carousel-01-problem-hook-1080x1080.png"
    s1.convert("RGB").save(p1, quality=95)
    outs.append(p1)

    # --- SLIDE 2: Smart Clinical Workflow (Odontogram + X-Ray + Plans) ---
    s2 = make_gradient_bg(1080, 1080, NAVY_DARK, NAVY_MID, glow_pos=(780, 540, 420), glow_rgb=SKY, glow_alpha=0.25)
    draw_carousel_chrome(s2, 2)
    d = ImageDraw.Draw(s2)
    draw_rtl_block(
        d, 1016, 168,
        "ملف سريري ذكي لكل مريض — من أول كشف حتى انتهاء الخطة",
        get_font(52, 900), max_w=952, fill=WHITE, line_gap=6
    )

    cards_s2 = [
        ("مخطط أسنان تفاعلي مربوط بالفواتير", "اختر السن وسجّل الحشوة أو التاج أو العصب — فيُضاف لسجل العلاج والفاتورة تلقائياً.", SKY_LIGHT),
        ("خطط علاج متعددة الجلسات + وصفات جاهزة للطباعة", "تابع البنود المنجزة والمتبقية والتكلفة المقدّرة، واطبع الوصفة بهوية عيادتك.", EMERALD),
        ("أرشيف أشعة سحابي محمي ومعزول", "ارفع صور الأشعة داخل ملف المريض وقارن تطوّر الحالة عبر الزمن بأمان تام.", AMBER),
    ]
    cy = 370
    for t, sub, col in cards_s2:
        paste_card(s2, (64, cy, 1016, cy + 162), radius=24, fill=(14, 50, 82, 232), outline=(*col, 130), outline_w=2)
        d = ImageDraw.Draw(s2)
        d.rounded_rectangle((978, cy + 30, 992, cy + 132), radius=7, fill=col)
        rtl_text(d, (954, cy + 22), t, get_font(30, 800), fill=WHITE)
        rtl_text(d, (954, cy + 82), sub, get_font(22, 600), fill=MUTED_LIGHT)
        cy += 182

    p2 = OUT_DIR / "carousel-02-clinical-power-1080x1080.png"
    s2.convert("RGB").save(p2, quality=95)
    outs.append(p2)

    # --- SLIDE 3: Team Permissions, Appointments & Inventory ---
    s3 = make_gradient_bg(1080, 1080, NAVY_DARK, NAVY_MID, glow_pos=(400, 560, 430), glow_rgb=EMERALD, glow_alpha=0.20)
    draw_carousel_chrome(s3, 3)
    d = ImageDraw.Draw(s3)
    draw_rtl_block(
        d, 1016, 168,
        "نظّم طاقم العيادة والمواعيد والمخزون بصلاحيات واضحة",
        get_font(52, 900), max_w=952, fill=WHITE, line_gap=6
    )

    roles = [
        ("طبيب رئيسي", "تحكّم كامل بالتقارير، الإيرادات، الإعدادات، والموظفين.", SKY_LIGHT, (716, 1016)),
        ("طبيب معالج", "إدارة كاملة للمرضى، مخطط الأسنان، الأشعة، والوصفات.", EMERALD, (390, 690)),
        ("سكرتير / استقبال", "حجز المواعيد، قائمة الانتظار، وإصدار الفواتير بدون تعديل طبي.", AMBER, (64, 364)),
    ]
    for r_title, r_desc, r_col, (rx1, rx2) in roles:
        paste_card(s3, (rx1, 365, rx2, 625), radius=24, fill=(14, 50, 82, 232), outline=(*r_col, 140), outline_w=2)
        d = ImageDraw.Draw(s3)
        rcx = (rx1 + rx2) // 2
        center_rtl_text(d, rcx, 390, r_title, get_font(29, 800), fill=r_col)
        draw_rtl_block(d, rcx, 458, r_desc, get_font(21, 600), max_w=252, fill=WHITE, line_gap=4, align="center")

    paste_card(s3, (64, 655, 1016, 895), radius=24, fill=(14, 50, 82, 235), outline=(125, 211, 252, 110), outline_w=2)
    d = ImageDraw.Draw(s3)
    rtl_text(d, (980, 678), "جرد مخزون ذكي بالدفعات وتواريخ الصلاحية + سجل تدقيق كامل", get_font(28, 800), fill=SKY_LIGHT)
    rtl_text(d, (980, 738), "• تنبيه تلقائي قبل انتهاء صلاحية المواد أو وصول الكمية للحد الأدنى", get_font(23, 600), fill=WHITE)
    rtl_text(d, (980, 788), "• سجل عمليات شفاف يوثّق من أضاف أو عدّل كل فاتورة أو حركة مخزون", get_font(23, 600), fill=WHITE)
    rtl_text(d, (980, 838), "• تصدير ونسخ احتياطي كامل لبيانات العيادة في أي وقت", get_font(22, 700), fill=EMERALD)

    p3 = OUT_DIR / "carousel-03-team-inventory-1080x1080.png"
    s3.convert("RGB").save(p3, quality=95)
    outs.append(p3)

    # --- SLIDE 4: Instant 60-Sec Trial CTA & Founder Pricing ---
    s4 = make_gradient_bg(1080, 1080, NAVY_DARK, NAVY_MID, glow_pos=(540, 500, 460), glow_rgb=SKY, glow_alpha=0.30)
    draw_carousel_chrome(s4, 4)
    d = ImageDraw.Draw(s4)
    draw_rtl_block(
        d, 1016, 168,
        "حساب عيادتك جاهز خلال 60 ثانية — ابدأ تجربتك المجانية اليوم!",
        get_font(52, 900), max_w=952, fill=WHITE, line_gap=6
    )

    paste_card(s4, (64, 360, 1016, 775), radius=28, fill=(13, 47, 77, 235), outline=(245, 158, 11, 180), outline_w=3)
    d = ImageDraw.Draw(s4)
    center_rtl_text(d, 540, 384, f"عرض الإطلاق لأول {ltr('10')} عيادات: خصم {ltr('30%')} مدى الحياة!", get_font(34, 900), fill=AMBER)

    steps = [
        "١. ادخل الرابط واختر اسم مستخدم لعيادتك — يصدر حسابك خلال دقيقة واحدة",
        f"٢. جرّب جميع المزايا مجاناً لمدة {ltr('14')} يوماً بدون بطاقة ائتمان وبدون التزام",
        f"٣. خطط شهرية مرنة: فردية {ltr('$10')} ({ltr('$7')} بالخصم) • عيادة {ltr('$15')} • مركز {ltr('$25')}",
        "٤. دعم مباشر لإعداد العيادة + تطبيق أندرويد وعمل من جميع الأجهزة",
    ]
    sy = 468
    for st in steps:
        rtl_text(d, (976, sy), st, get_font(25, 700), fill=WHITE)
        sy += 70

    paste_card(s4, (140, 812, 940, 912), radius=50, fill=(*SKY, 255), outline=(255, 255, 255, 180), outline_w=3, shadow=True)
    d = ImageDraw.Draw(s4)
    cta_s4 = "ابدأ تجربتك المجانية الآن"
    f_s4 = get_font(36, 900)
    sb = d.textbbox((0, 0), cta_s4, font=f_s4, direction="rtl", language="ar")
    sw_txt = sb[2] - sb[0]
    rx = 540 + (sw_txt + 48) // 2
    rtl_text(d, (rx, 826), cta_s4, f_s4, fill=WHITE)
    draw_left_arrow(d, rx - sw_txt - 28, 864, size=13, col=WHITE, width=4)
    ltr_text(d, (255, 954), "aerodent-online.husr0.codes  •  WhatsApp: +963 950 052 045", get_font(23, 800), fill=SKY_LIGHT)

    p4 = OUT_DIR / "carousel-04-cta-trial-1080x1080.png"
    s4.convert("RGB").save(p4, quality=95)
    outs.append(p4)

    return outs


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generated = [
        build_ad_01(),
        build_ad_02(),
        build_ad_03(),
        build_ad_04(),
        *build_carousel(),
    ]
    for p in generated:
        print(f"Generated: {p.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
