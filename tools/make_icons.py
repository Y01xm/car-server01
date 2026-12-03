from PIL import Image, ImageDraw
import os

SIZE = 324
OUT = r"C:\Users\Administrator\Desktop\汽修小程序\assets\tab"
os.makedirs(OUT, exist_ok=True)

GRAY = (138, 143, 150, 255)
ORANGE = (217, 93, 57, 255)


def canvas():
    return Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))


def draw_home(d, color):
    # roof
    d.line([(54, 150), (162, 58), (270, 150)], fill=color, width=18, joint="curve")
    # walls
    d.line([(82, 138), (82, 262), (242, 262), (242, 138)], fill=color, width=18, joint="curve")
    # door
    d.line([(140, 262), (140, 196), (184, 196), (184, 262)], fill=color, width=18, joint="curve")


def draw_shop(d, color):
    # bag body with rounded corners
    d.rounded_rectangle([(72, 120), (252, 264)], radius=22, outline=color, width=18)
    # handle
    d.arc([(112, 62), (212, 162)], start=180, end=360, fill=color, width=18)
    # small dot
    d.ellipse([(154, 178), (170, 194)], fill=color)


def draw_wrench(d, color):
    # shaft
    d.line([(92, 232), (210, 114)], fill=color, width=26)
    # head ring with a notch
    d.arc([(188, 64), (278, 154)], start=35, end=325, fill=color, width=22)
    # tail rounded end
    d.ellipse([(58, 216), (116, 274)], outline=color, width=18)


def draw_user(d, color):
    d.ellipse([(112, 58), (212, 158)], outline=color, width=18)
    d.arc([(62, 180), (262, 330)], start=180, end=360, fill=color, width=18)


def save(name, drawer, color):
    img = canvas()
    d = ImageDraw.Draw(img)
    drawer(d, color)
    img = img.resize((81, 81), Image.LANCZOS)
    img.save(os.path.join(OUT, name), "PNG")


for prefix, drawer in [("home", draw_home), ("shop", draw_shop), ("wrench", draw_wrench), ("user", draw_user)]:
    save(f"{prefix}.png", drawer, GRAY)
    save(f"{prefix}-active.png", drawer, ORANGE)

print("tab icons generated")
