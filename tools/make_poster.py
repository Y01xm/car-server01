#!/usr/bin/env python3
"""
把 tools/gen-wxacode.js 生成的小程序码合成一张 1080x1440 门店海报。
用法：
    python tools/make_poster.py [小程序码路径]
默认读取 assets/shop-qrcode.jpg，输出 assets/shop-poster.png。
"""
import os
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QR_PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "assets", "shop-qrcode.jpg")
OUT = os.path.join(ROOT, "assets", "shop-poster.png")

FONT = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
W, H = 1080, 1440


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def main():
    if not os.path.exists(QR_PATH):
        print(f"找不到小程序码：{QR_PATH}")
        print("请先运行 node tools/gen-wxacode.js 生成，再运行本脚本。")
        sys.exit(1)

    img = Image.new("RGB", (W, H), (244, 241, 235))
    d = ImageDraw.Draw(img)

    # 顶部深色区
    d.rectangle([0, 0, W, 820], fill=(23, 28, 35))
    # 暖光
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for radius, alpha in [(380, 8), (300, 10), (220, 12), (140, 16)]:
        gd.ellipse([W - 120 - radius, 80 - radius, W - 120 + radius, 80 + radius],
                   fill=(217, 93, 57, alpha))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    d = ImageDraw.Draw(img)

    # 品牌标
    d.rounded_rectangle([80, 90, 174, 184], radius=26, fill=(241, 223, 203))
    d.text((127, 137), "春", font=font(48, True), fill=(26, 31, 38), anchor="mm")
    d.text((198, 112), "CHUNLAI AUTO SERVICE", font=font(20), fill=(170, 143, 120))
    d.text((198, 146), "春来汽车服务", font=font(34, True), fill=(248, 243, 235))

    # 主标题
    d.text((80, 285), "开车您的事，", font=font(76, True), fill=(248, 243, 235))
    d.text((80, 382), "剩下我的事。", font=font(76, True), fill=(233, 132, 95))

    d.text((84, 505), "年检 · 上牌过户 · 维保 · 买卖 · 报废", font=font(30), fill=(206, 176, 153))
    d.text((84, 562), "您的满意、我的目标", font=font(28), fill=(150, 141, 131))

    # 分隔线
    d.line([(84, 640), (996, 640)], fill=(255, 255, 255, 36), width=1)

    # 三个卖点
    points = [("按年提醒", "年检、维保到期前提示"), ("上门取车", "没时间也能把车交给我们"), ("价格透明", "先确认项目和价格再施工")]
    x = 84
    for title, desc in points:
        d.text((x, 680), title, font=font(27, True), fill=(234, 205, 184))
        d.text((x, 720), desc, font=font(19), fill=(139, 132, 123))
        x += 315

    # 底部白色卡片
    d.rounded_rectangle([64, 850, W - 64, H - 64], radius=36, fill=(255, 255, 255))

    # 小程序码
    qr = Image.open(QR_PATH).convert("RGB").resize((420, 420), Image.LANCZOS)
    img.paste(qr, (110, 935))
    d.rounded_rectangle([100, 925, 540, 1365], radius=22, outline=(235, 228, 218), width=2)

    d.text((590, 960), "微信扫一扫", font=font(46, True), fill=(35, 39, 45))
    d.text((592, 1028), "或长按识别小程序码", font=font(26), fill=(130, 126, 120))
    d.text((592, 1096), "在线预约 / 用品留货", font=font(26), fill=(130, 126, 120))

    d.line([(592, 1160), (960, 1160)], fill=(235, 228, 218), width=1)
    d.text((592, 1192), "王春来", font=font(28, True), fill=(70, 65, 59))
    d.text((592, 1238), "13905168282", font=font(38, True), fill=(194, 84, 52))
    d.text((592, 1300), "营业时间请电话确认", font=font(20), fill=(166, 158, 148))

    d.text((84, 1388), "春来汽车服务 · 立足机关、服务机关", font=font(19), fill=(168, 160, 150))

    img.save(OUT, "PNG", optimize=True)
    print(f"海报已保存：{OUT}")


if __name__ == "__main__":
    main()
