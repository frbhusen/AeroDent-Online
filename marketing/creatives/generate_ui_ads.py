#!/usr/bin/env python3
"""
AeroDent Real-UI Screenshot Ad Generator
Frames real Arabic screenshots captured from inside AeroDent into 5 high-converting
Meta Feed (1080x1080) and Stories/Reels (1080x1920) creatives.
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

from generate_ads import (
    AMBER,
    EMERALD,
    MUTED_LIGHT,
    NAVY,
    NAVY_DARK,
    NAVY_MID,
    OUT_DIR,
    PRIMARY,
    PURPLE,
    RED,
    ROOT,
    SKY,
    SKY_LIGHT,
    SRC_DIR,
    WHITE,
    center_rtl_text,
    draw_brand_header,
    draw_cta_footer,
    draw_left_arrow,
    draw_rtl_block,
    get_font,
    ltr,
    ltr_text,
    make_gradient_bg,
    paste_card,
    rtl_text,
)


def paste_browser_mockup(
    canvas: Image.Image,
    screenshot_path: Path,
    box: tuple[int, int, int, int],
    url_label: str = "aerodent-online.husr0.codes",
    border_col=SKY_LIGHT,
    crop_box_ratio: tuple[float, float, float, float] | None = None,
):
    """Renders a sleek rounded browser window frame containing a crisp real AeroDent screenshot."""
    x1, y1, x2, y2 = box
    w = x2 - x1
    h = y2 - y1
    bar_h = 36
    radius = 22

    # Soft elevated drop shadow
    sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle((x1 + 4, y1 + 14, x2 + 4, y2 + 20), radius=radius, fill=(2, 8, 18, 165))
    sh = sh.filter(ImageFilter.GaussianBlur(24))
    canvas.alpha_composite(sh)

    # Build frame image on transparent layer then mask with rounded corners
    frame = Image.new("RGBA", (w, h), (15, 34, 56, 255))
    fd = ImageDraw.Draw(frame)

    # Top macOS-style browser chrome bar
    fd.rectangle((0, 0, w, bar_h), fill=(11, 31, 52, 255))
    for i, c in enumerate([(239, 68, 68), (245, 158, 11), (16, 185, 129)]):
        cx = 20 + i * 20
        fd.ellipse((cx - 5, bar_h // 2 - 5, cx + 5, bar_h // 2 + 5), fill=c)

    # Sleek dark slate URL pill in center of browser bar
    pill_w = min(400, w - 180)
    px1 = (w - pill_w) // 2
    fd.rounded_rectangle((px1, 6, px1 + pill_w, bar_h - 6), radius=10, fill=(24, 52, 82, 255))
    f_u = get_font(15, 600)
    ub = fd.textbbox((0, 0), url_label, font=f_u)
    uw = ub[2] - ub[0]
    ltr_text(fd, ((w - uw) // 2, 7), url_label, f_u, fill=SKY_LIGHT)

    # Load, optionally crop, and fit EXACT width so zero left/right UI controls are clipped
    shot = Image.open(screenshot_path).convert("RGBA")
    sw, sh_px = shot.size
    if crop_box_ratio:
        l, t, r, b = crop_box_ratio
        shot = shot.crop((int(sw * l), int(sh_px * t), int(sw * r), int(sh_px * b)))
        sw, sh_px = shot.size

    target_w = w
    target_h = h - bar_h
    scale = target_w / sw
    nw, nh = target_w, int(sh_px * scale)
    shot_r = shot.resize((nw, nh), Image.Resampling.LANCZOS)
    if nh >= target_h:
        shot_cropped = shot_r.crop((0, 0, target_w, target_h))
        frame.paste(shot_cropped, (0, bar_h))
    else:
        # Fill any tiny bottom margin with matching warm cream canvas
        fd.rectangle((0, bar_h, w, h), fill=(247, 242, 232, 255))
        frame.paste(shot_r, (0, bar_h))

    # Rounded mask
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((0, 0, w, h), radius=radius, fill=255)
    frame.putalpha(mask)
    canvas.alpha_composite(frame, (x1, y1))

    # Crisp luminous rim border
    rim = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.rounded_rectangle(box, radius=radius, outline=(*border_col, 150), width=2)
    canvas.alpha_composite(rim)


def build_ui_ad(
    filename: str,
    badge: str,
    badge_col,
    headline: str,
    subline: str,
    screenshot_name: str,
    url_label: str,
    cta_text: str,
    sub_note: str,
    glow_col=SKY,
    pills: list[str] | None = None,
    crop_ratio=None,
):
    im = make_gradient_bg(1080, 1080, NAVY_DARK, NAVY_MID, glow_pos=(540, 590, 460), glow_rgb=glow_col, glow_alpha=0.26)
    draw_brand_header(im, y=42, dark_mode=True, right_badge_text=badge, badge_bg=badge_col)

    d = ImageDraw.Draw(im)
    y = draw_rtl_block(d, 1016, 130, headline, get_font(42, 900), max_w=952, fill=WHITE, line_gap=2)
    y = draw_rtl_block(d, 1016, y + 6, subline, get_font(23, 600), max_w=952, fill=SKY_LIGHT, line_gap=2)

    mock_top = max(254, y + 14)
    mock_bottom_max = 842 if pills else 896
    # Match exact screenshot aspect ratio so browser window hugs the UI with zero bottom gap
    shot_meta = Image.open(SRC_DIR / screenshot_name)
    sw0, sh0 = shot_meta.size
    if crop_ratio:
        sw0 = int(sw0 * (crop_ratio[2] - crop_ratio[0]))
        sh0 = int(sh0 * (crop_ratio[3] - crop_ratio[1]))
    ideal_h = 36 + int(968 * (sh0 / sw0))
    avail_h = mock_bottom_max - mock_top
    if ideal_h < avail_h:
        pad = (avail_h - ideal_h) // 2
        mock_top += pad
        mock_bottom = mock_top + ideal_h
    else:
        mock_bottom = mock_bottom_max
    paste_browser_mockup(
        im,
        SRC_DIR / screenshot_name,
        (56, mock_top, 1024, mock_bottom),
        url_label=url_label,
        border_col=glow_col,
        crop_box_ratio=crop_ratio,
    )

    if pills:
        d = ImageDraw.Draw(im)
        f_p = get_font(19, 700)
        px = 1024
        py = 860
        for p in pills:
            bb = d.textbbox((0, 0), p, font=f_p, direction="rtl", language="ar")
            pw = (bb[2] - bb[0]) + 32
            paste_card(im, (px - pw, py, px, py + 44), radius=22, fill=(255, 255, 255, 20), outline=(*glow_col, 110), outline_w=1, shadow=False)
            d = ImageDraw.Draw(im)
            center_rtl_text(d, px - pw // 2, py + 5, p, f_p, fill=WHITE)
            px -= (pw + 12)

    draw_cta_footer(im, cta_text, sub_note, y=932, dark_mode=True)
    out = OUT_DIR / filename
    im.convert("RGB").save(out, quality=95)
    return out


def build_ui_story():
    im = make_gradient_bg(1080, 1920, NAVY_DARK, NAVY_MID, glow_pos=(540, 960, 560), glow_rgb=SKY, glow_alpha=0.26)
    draw_brand_header(im, y=232, dark_mode=True, right_badge_text="لقطات حقيقية من داخل النظام", badge_bg=EMERALD)

    d = ImageDraw.Draw(im)
    y = draw_rtl_block(
        d, 1004, 344,
        "شاهد AeroDent من الداخل — هكذا تدير عيادتك بوضوح",
        get_font(54, 900), max_w=928, fill=WHITE, line_gap=4
    )
    draw_rtl_block(
        d, 1004, y + 6,
        f"مخطط أسنان يكتب الفاتورة تلقائياً، لوحة تحكم يومية، ومواعيد بواجهة عربية كاملة.",
        get_font(27, 600), max_w=928, fill=SKY_LIGHT, line_gap=4
    )

    # Top real browser mockup: Odontogram
    paste_browser_mockup(
        im,
        SRC_DIR / "ui_odontogram.png",
        (60, 610, 1020, 1025),
        url_label="AeroDent — مخطط الأسنان التفاعلي",
        border_col=SKY_LIGHT,
        crop_box_ratio=(0.0, 0.0, 0.94, 0.96),
    )

    # Bottom real browser mockup: Dashboard
    paste_browser_mockup(
        im,
        SRC_DIR / "ui_dashboard.png",
        (60, 1058, 1020, 1468),
        url_label="AeroDent — لوحة التحكم ومواعيد اليوم",
        border_col=EMERALD,
        crop_box_ratio=(0.0, 0.0, 1.0, 0.98),
    )

    # Mobile safe-zone CTA card (above bottom 240px IG/TikTok chrome)
    paste_card(im, (60, 1502, 1020, 1692), radius=32, fill=(*SKY, 255), outline=(255, 255, 255, 165), outline_w=3, shadow=True)
    d = ImageDraw.Draw(im)
    cta_t = "جرّب النظام بنفسك مجاناً لمدة 14 يوماً"
    f_cta = get_font(34, 900)
    cb = d.textbbox((0, 0), cta_t, font=f_cta, direction="rtl", language="ar")
    cw = cb[2] - cb[0]
    right_x = 540 + (cw + 44) // 2
    rtl_text(d, (right_x, 1516), cta_t, f_cta, fill=WHITE)
    draw_left_arrow(d, right_x - cw - 26, 1544, size=13, col=WHITE, width=4)
    center_rtl_text(d, 540, 1584, f"تفعيل فوري خلال 60 ثانية • يبدأ من {ltr('$7')}/شهرياً لأول {ltr('10')} عيادات", get_font(23, 800), fill=NAVY_DARK)
    ltr_text(d, (215, 1632), "aerodent-online.husr0.codes  •  WhatsApp: +963 950 052 045", get_font(22, 800), fill=WHITE)

    out = OUT_DIR / "ad-ui-05-story-real-tour-1080x1920.png"
    im.convert("RGB").save(out, quality=95)
    return out


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    generated = [
        build_ui_ad(
            filename="ad-ui-01-real-odontogram-1080x1080.png",
            badge="لقطة حقيقية من داخل AeroDent",
            badge_col=SKY,
            headline="ضغطة على السن.. تُضيف العلاج والفاتورة تلقائياً!",
            subline="مخطط أسنان تفاعلي ملوّن مع خيار «إنشاء فاتورة أيضاً» مباشرة من غرفة العلاج.",
            screenshot_name="ui_odontogram.png",
            url_label="aerodent-online.husr0.codes/odontogram",
            cta_text="جرّب المخطط مجاناً 14 يوماً",
            sub_note=f"بدون بطاقة ائتمان • يبدأ من {ltr('$7')} بعرض الإطلاق",
            glow_col=SKY_LIGHT,
            pills=["خيار إنشاء فاتورة تلقائياً", "ملاحظات سريرية لكل سن", "ترميز لوني واضح"],
            crop_ratio=(0.0, 0.0, 1.0, 0.96),
        ),
        build_ui_ad(
            filename="ad-ui-02-real-dashboard-1080x1080.png",
            badge="واجهة عربية كاملة 100%",
            badge_col=EMERALD,
            headline="هكذا تبدو عيادتك كل صباح داخل AeroDent",
            subline="المرضى، مواعيد اليوم، الرصيد المستحق، وتنبيهات المخزون في لوحة تحكم واحدة.",
            screenshot_name="ui_dashboard.png",
            url_label="aerodent-online.husr0.codes/dashboard",
            cta_text="ابدأ تجربتك المجانية خلال دقيقة",
            sub_note="14 يوماً مجاناً بكامل المزايا • بدون التزام",
            glow_col=EMERALD,
            pills=["صلاحيات للطبيب والسكرتير", "تذكير واتساب للمريض", "يعمل من أي جهاز"],
            crop_ratio=(0.0, 0.0, 1.0, 0.98),
        ),
        build_ui_ad(
            filename="ad-ui-03-real-appointments-1080x1080.png",
            badge="وداعاً لتضارب المواعيد",
            badge_col=AMBER,
            headline="تقويم مواعيد ذكي + تذكير واتساب بضغطة زر",
            subline="نظّم جدول كل طبيب وقائمة الانتظار بدقة، وتواصل مع المريض عبر واتساب مباشرة.",
            screenshot_name="ui_appointments.png",
            url_label="aerodent-online.husr0.codes/appointments",
            cta_text="جرّب النظام مجاناً 14 يوماً",
            sub_note=f"حساب جاهز خلال 60 ثانية • خصم {ltr('30%')} مدى الحياة",
            glow_col=AMBER,
            pills=["تقويم مرئي حسب المدة", "قائمة انتظار ذكية", "إرسال تذكير واتساب فوري"],
            crop_ratio=(0.0, 0.0, 1.0, 0.98),
        ),
        build_ui_ad(
            filename="ad-ui-04-real-inventory-1080x1080.png",
            badge="رقابة كاملة على مواد العيادة",
            badge_col=PURPLE,
            headline="جرد مخزون ذكي ينبّهك قبل نفاد أو انتهاء صلاحية المواد",
            subline="تتبّع المواد والدفعات وتكلفة المخزون لحظياً لتتجنّب الهدر والنقص المفاجئ.",
            screenshot_name="ui_inventory.png",
            url_label="aerodent-online.husr0.codes/inventory",
            cta_text="احجز تجربتك المجانية الآن",
            sub_note="كل المزايا مفتوحة في كل الخطط • بدون بطاقة",
            glow_col=PURPLE,
            pills=["تنبيهات انتهاء الصلاحية", "حد أدنى لكل مادة", "سجل حركات وتدقيق كامل"],
            crop_ratio=(0.0, 0.0, 1.0, 0.95),
        ),
        build_ui_story(),
    ]
    for p in generated:
        print(f"Generated: {p.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
