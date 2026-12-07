from PIL import Image, ImageDraw, ImageFont
import os

W, H = 800, 640
OUT = r"C:\Users\Administrator\Desktop\汽修小程序\assets\share-cover.png"
os.makedirs(os.path.dirname(OUT), exist_ok=True)

FONT = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def gradient():
    img = Image.new("RGB", (W, H), (23, 28, 35))
    top = (37, 44, 53)
    bottom = (19, 19, 22)
    px = img.load()
    for y in range(H):
        t = y / (H - 1)
        r = int(top[0] * (1 - t) + bottom[0] * t)
        g = int(top[1] * (1 - t) + bottom[1] * t)
        b = int(top[2] * (1 - t) + bottom[2] * t)
        for x in range(W):
            px[x, y] = (r, g, b)
    return img


img = gradient()
overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(overlay)

# warm glow
for radius, alpha in [(340, 8), (280, 10), (220, 12), (160, 16), (100, 20)]:
    d.ellipse([W - 170 - radius, -120 - radius, W - 170 + radius, -120 + radius],
              fill=(217, 93, 57, alpha))

# faint grid
for x in range(500, W, 48):
    d.line([(x, 0), (x - 80, H)], fill=(255, 255, 255, 8), width=1)
for y in range(0, H, 48):
    d.line([(480, y), (W, y)], fill=(255, 255, 255, 6), width=1)

# big watermark
water_font = font(460, True)
d.text((520, 210), "春", font=water_font, fill=(255, 255, 255, 9))

img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
d = ImageDraw.Draw(img)

# brand mark
d.rounded_rectangle([64, 58, 128, 122], radius=20, fill=(241, 223, 203))
mark_font = font(37, True)
d.text((96, 90), "春", font=mark_font, fill=(26, 31, 38), anchor="mm")

# eyebrow with tracking
eyebrow = "CHUNLAI AUTO SERVICE"
x = 148
for ch in eyebrow:
    d.text((x, 78), ch, font=font(15), fill=(196, 166, 142))
    x += d.textlength(ch, font=font(15)) + 4

# title
d.text((64, 160), "春来汽车服务", font=font(74, True), fill=(248, 243, 235))
d.text((68, 252), "立足机关、服务机关", font=font(30), fill=(210, 179, 156))

# divider
d.line([(68, 320), (732, 320)], fill=(255, 255, 255, 36), width=1)

# service tags
tags = ["年检代办", "上牌过户", "车辆维保", "车辆买卖", "车辆报废"]
x = 68
for tag in tags:
    f = font(24)
    tw = d.textlength(tag, font=f)
    d.rounded_rectangle([x, 354, x + tw + 40, 406], radius=10,
                        outline=(233, 132, 95), width=1)
    d.text((x + 20, 380), tag, font=f, fill=(233, 166, 140), anchor="lm")
    x += tw + 42

# reminder line
d.text((68, 452), "您的满意、我的目标", font=font(30, True), fill=(244, 228, 212))
d.text((68, 496), "年检、上牌过户、维保、买卖、报废，一站式服务", font=font(20), fill=(156, 148, 138))

# footer phone
d.line([(68, 552), (732, 552)], fill=(255, 255, 255, 30), width=1)
d.text((68, 578), "王春来", font=font(23), fill=(196, 166, 142))
d.text((160, 578), "13905168282", font=font(23, True), fill=(237, 205, 186))
d.text((732, 580), "点开小程序，即刻预约", font=font(18), fill=(140, 134, 126), anchor="ra")

img.save(OUT, "PNG", optimize=True)
print("saved", OUT, img.size)
