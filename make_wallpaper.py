# -*- coding: utf-8 -*-
"""
StarkOS — генератор анимированных обоев.
Схема Железного человека в чертежно-HUD стиле:
пульс реактора, свечение глаз и репульсоров, парение,
вращающиеся дуги, сканлайн, инженерные выноски.
Выход: wall/ironman.gif (бесшовный луп).
"""
import math
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 640, 800
FRAMES = 32
CX = 320

BG      = (4, 7, 13)        # фон — ровно #04070d, как у рабочего стола
FILL    = (13, 22, 38)      # заливка корпуса
BODY    = (150, 185, 220)   # основные контуры
PANEL   = (84, 110, 145)    # внутренние линии панелей
ACCENT  = (56, 189, 248)    # голубой реактора
CORE    = (200, 235, 255)   # ядра свечения
TEXT    = (108, 148, 188)   # подписи
GRIDC   = (56, 189, 248, 13)

try:
    F_SMALL = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 13)
    F_TITLE = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 19)
except OSError:
    F_SMALL = F_TITLE = ImageFont.load_default()


# ---------- геометрия фигуры (координаты x — от центральной оси) ----------

mirror = lambda pts: [(-x, y) for x, y in pts]
# полный симметричный контур из правой половины (без шва по оси)
whole = lambda pts: pts + mirror(list(reversed(pts)))

# шлем: плоская макушка, виски, скулы, граненая челюсть
HELMET = whole([(0, 120), (18, 122), (29, 132), (33, 150), (32, 172),
                (26, 192), (16, 204), (6, 209), (0, 210)])
FACE_LINES = [
    [(-20, 140), (20, 140)],            # лобная линия пластины
    [(20, 140), (26, 158)], [(-20, 140), (-26, 158)],   # височные швы
    [(26, 178), (15, 190)], [(-26, 178), (-15, 190)],   # скуловые штрихи
    [(-7, 198), (7, 198)],              # подбородочная панель
]
EYE_R = [(7, 161), (24, 158), (26, 166), (9, 169)]   # правый глаз (трапеция)

NECK = [(-11, 210), (11, 210), (14, 230), (-14, 230)]
NECK_LINES = [[(-12, 219), (12, 219)]]

# наплечник — покатый «капот» над дельтой
SHOULDER_R = [(15, 236), (62, 228), (95, 238), (112, 262), (104, 284), (80, 276), (44, 254), (17, 246)]

# грудь: широкая трапеция, V-сужение к талии
CHEST = [(-56, 248), (56, 248), (78, 274), (70, 318), (46, 352), (16, 370), (-16, 370), (-46, 352), (-70, 318), (-78, 274)]
CHEST_LINES = [
    [(-56, 248), (-20, 264), (20, 264), (56, 248)],          # ключичная пластина
    [(-70, 318), (-40, 330)], [(70, 318), (40, 330)],        # боковые ребра
]
REACTOR_POS = (0, 304)

ABS_SECTION = [(-46, 354), (46, 354), (52, 382), (48, 426), (44, 452), (-44, 452), (-48, 426), (-52, 382)]
ABS_LINES = [
    [(-48, 382), (48, 382)],
    [(-47, 406), (47, 406)],
    [(-45, 430), (45, 430)],
    [(0, 370), (0, 452)],
]

BELT = [(-46, 452), (46, 452), (48, 472), (-48, 472)]
BUCKLE = [(-13, 452), (13, 452), (13, 472), (-13, 472)]
# тазовая пластина — клин, закрывающий просвет
PELVIS = whole([(0, 474), (44, 476), (34, 506), (12, 514), (0, 516)])

THIGH_R = [(12, 480), (54, 478), (60, 522), (54, 562), (22, 566), (14, 522)]
THIGH_LINE_R = [(36, 486), (38, 558)]
KNEE_R = [(22, 566), (54, 562), (52, 590), (24, 592)]
SHIN_R = [(24, 592), (52, 590), (49, 634), (45, 660), (26, 662), (21, 634)]
SHIN_LINE_R = [(36, 594), (35, 656)]
BOOT_R = [(20, 660), (47, 658), (55, 676), (52, 687), (17, 688), (14, 672)]
SOLE_R = [(16, 679), (53, 677)]
FOOT_JET_R = (34, 691)       # сопло

BICEP_R = [(98, 276), (124, 270), (130, 308), (134, 334), (108, 338), (102, 308)]
ELBOW_R = [(108, 338), (134, 334), (136, 356), (110, 360)]
FOREARM_R = [(110, 360), (136, 356), (142, 396), (140, 428), (118, 432), (112, 396)]
FOREARM_LINE_R = [(126, 362), (128, 426)]
HAND_R = [(116, 432), (142, 428), (147, 452), (139, 470), (123, 472), (114, 452)]
PALM_JET_R = (130, 474)      # репульсор ладони


def pts_abs(pts, bob):
    """Координаты от оси -> абсолютные, с учетом парения."""
    return [(CX + x, y + bob) for x, y in pts]


def draw_part(d, pts, bob, fill=FILL, outline=BODY, width=2, both=True):
    d.polygon(pts_abs(pts, bob), fill=fill, outline=outline, width=width)
    if both:
        d.polygon(pts_abs(mirror(pts), bob), fill=fill, outline=outline, width=width)


def draw_lines(d, lines, bob, color=PANEL, width=1, both=True):
    for ln in lines:
        d.line(pts_abs(ln, bob), fill=color, width=width)
        if both:
            d.line(pts_abs(mirror(ln), bob), fill=color, width=width)


def dashed_arc(d, cx, cy, r, start_deg, sweep, gap, color, width):
    """Пунктирная окружность из дуг-сегментов."""
    a = start_deg
    while a < start_deg + 360:
        box = (cx - r, cy - r, cx + r, cy + r)
        d.arc(box, a, a + sweep, fill=color, width=width)
        a += sweep + gap


def make_frame(f):
    t = f / FRAMES
    bob = 6 * math.sin(2 * math.pi * t)                       # парение
    pulse = 0.72 + 0.28 * math.sin(2 * math.pi * 2 * t)       # реактор
    eyes = 0.82 + 0.18 * math.sin(2 * math.pi * 2 * t + 1.1)  # глаза
    rng = random.Random(f)                                    # струи — стабильно по кадру

    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img, "RGBA")

    # ---------- фон: сетка ----------
    for x in range(0, W + 1, 46):
        d.line([(x, 0), (x, H)], fill=GRIDC, width=1)
    for y in range(0, H + 1, 46):
        d.line([(0, y), (W, y)], fill=GRIDC, width=1)

    # ---------- HUD-дуги вокруг реактора ----------
    rcx, rcy = CX, REACTOR_POS[1] + bob
    rot1 = 90 * t          # за цикл +90° — сегменты через 90° дают бесшовность
    rot2 = -120 * t        # внутреннее кольцо в другую сторону
    dashed_arc(d, rcx, rcy, 252, rot1, 58, 32, (56, 189, 248, 56), 2)
    dashed_arc(d, rcx, rcy, 286, rot2 + 17, 86, 34, (56, 189, 248, 36), 2)

    # уголки-перекрестие на реакторе
    s, g = 46, 14
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx0, cy0 = rcx + sx * s, rcy + sy * s
            d.line([(cx0, cy0), (cx0 - sx * g, cy0)], fill=(56, 189, 248, 110), width=2)
            d.line([(cx0, cy0), (cx0, cy0 - sy * g)], fill=(56, 189, 248, 110), width=2)

    # ---------- корпус (руки до наплечников — наплечник ложится сверху) ----------
    draw_part(d, BICEP_R, bob)
    draw_part(d, ELBOW_R, bob)
    draw_part(d, FOREARM_R, bob)
    draw_lines(d, [FOREARM_LINE_R], bob)
    draw_part(d, HAND_R, bob)
    draw_part(d, NECK, bob, both=False)
    draw_lines(d, NECK_LINES, bob, both=False)
    draw_part(d, HELMET, bob, both=False)
    draw_lines(d, FACE_LINES, bob, both=False)
    draw_part(d, CHEST, bob, both=False, width=3)
    draw_lines(d, CHEST_LINES, bob, both=False)
    draw_part(d, SHOULDER_R, bob)
    draw_part(d, ABS_SECTION, bob, both=False)
    draw_lines(d, ABS_LINES, bob, both=False)
    draw_part(d, PELVIS, bob, both=False)
    draw_part(d, BELT, bob, both=False)
    draw_part(d, BUCKLE, bob, both=False, outline=PANEL, width=1)
    draw_part(d, THIGH_R, bob)
    draw_lines(d, [THIGH_LINE_R], bob)
    draw_part(d, KNEE_R, bob)
    draw_part(d, SHIN_R, bob)
    draw_lines(d, [SHIN_LINE_R], bob)
    draw_part(d, BOOT_R, bob)
    draw_lines(d, [SOLE_R], bob)

    # реактор: кольца и спицы
    rx, ry = CX + REACTOR_POS[0], REACTOR_POS[1] + bob
    d.ellipse((rx - 27, ry - 27, rx + 27, ry + 27), fill=(10, 18, 32), outline=BODY, width=2)
    d.ellipse((rx - 18, ry - 18, rx + 18, ry + 18), outline=PANEL, width=1)
    for k in range(8):
        a = math.pi / 8 + k * math.pi / 4
        d.line([(rx + 18 * math.cos(a), ry + 18 * math.sin(a)),
                (rx + 26 * math.cos(a), ry + 26 * math.sin(a))], fill=PANEL, width=1)

    # ---------- слой свечения ----------
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)

    def jet(x, y, base_len, width_top):
        ln = base_len + rng.randint(-12, 14)
        gd.polygon([(x - width_top, y), (x + width_top, y),
                    (x + 3, y + ln), (x - 3, y + ln)],
                   fill=(56, 189, 248, 88))
        gd.polygon([(x - 3, y), (x + 3, y), (x + 1, y + ln * 0.72), (x - 1, y + ln * 0.72)],
                   fill=(190, 230, 255, 150))

    # ореол реактора
    a_halo = int(70 + 70 * pulse)
    gr = int(40 + 9 * pulse)
    gd.ellipse((rx - gr, ry - gr, rx + gr, ry + gr), fill=(56, 189, 248, a_halo))
    # глаза
    for pts in (EYE_R, mirror(EYE_R)):
        gd.polygon(pts_abs(pts, bob), fill=(56, 189, 248, int(150 * eyes)))
    # репульсоры ладоней и сопла ботинок + струи
    for px, py in (PALM_JET_R, (-PALM_JET_R[0], PALM_JET_R[1])):
        jx, jy = CX + px, py + bob
        gd.ellipse((jx - 9, jy - 9, jx + 9, jy + 9), fill=(56, 189, 248, 130))
        jet(jx, jy + 2, 64, 8)
    for px, py in (FOOT_JET_R, (-FOOT_JET_R[0], FOOT_JET_R[1])):
        jx, jy = CX + px, py + bob
        gd.ellipse((jx - 11, jy - 7, jx + 11, jy + 7), fill=(56, 189, 248, 130))
        jet(jx, jy, 82, 10)

    img.paste(Image.alpha_composite(img.convert("RGBA"),
                                    glow.filter(ImageFilter.GaussianBlur(9))).convert("RGB"), (0, 0))
    d = ImageDraw.Draw(img, "RGBA")

    # ---------- резкие ядра поверх свечения ----------
    core_r = 9 + 2.5 * pulse
    d.ellipse((rx - 16, ry - 16, rx + 16, ry + 16),
              fill=(int(56 + 130 * pulse), int(189 + 46 * pulse), 248, 255))
    d.ellipse((rx - core_r, ry - core_r, rx + core_r, ry + core_r), fill=CORE)
    for pts in (EYE_R, mirror(EYE_R)):
        d.polygon(pts_abs(pts, bob), fill=(int(140 + 60 * eyes), int(210 + 25 * eyes), 255))
    for px, py in (PALM_JET_R, (-PALM_JET_R[0], PALM_JET_R[1])):
        d.ellipse((CX + px - 5, py + bob - 5, CX + px + 5, py + bob + 5), fill=CORE)

    # ---------- выноски ----------
    def callout(ax, ay, kx, ky, tx_end, label, above=True):
        d.ellipse((ax - 3, ay - 3, ax + 3, ay + 3), outline=ACCENT, width=1)
        d.line([(ax, ay), (kx, ky), (tx_end, ky)], fill=(108, 148, 188, 170), width=1)
        tw = d.textlength(label, font=F_SMALL)
        tx = min(kx, tx_end) + (abs(tx_end - kx) - tw) / 2
        d.text((tx, ky - 18 if above else ky + 5), label, font=F_SMALL, fill=TEXT)

    callout(rx + 30, ry - 6, 452, 226, 600, "ARC REACTOR MK-II")
    callout(CX + 34, 160 + bob, 442, 110, 596, "HELMET // HUD ON")
    callout(CX + PALM_JET_R[0] + 8, PALM_JET_R[1] + bob - 10, 540, 500, 612, "REPULSOR x4")
    callout(CX - FOOT_JET_R[0] - 8, FOOT_JET_R[1] + bob, 130, 728, 28, "FLIGHT SYS", above=True)
    callout(CX - 64, 300 + bob, 150, 232, 30, "TITANIUM SHELL")

    # ---------- титулы и телеметрия ----------
    d.text((34, 40), "STARK INDUSTRIES", font=F_TITLE, fill=(150, 195, 235, 225))
    d.text((34, 66), "MARK II / SCHEMATIC 1:8 / REV. T0NY", font=F_SMALL, fill=(90, 125, 162, 200))
    pwr = 97.2 + 2.1 * math.sin(2 * math.pi * t)
    alt = 1280 + 40 * math.sin(2 * math.pi * t + 2.2)
    d.text((W - 178, H - 64), f"PWR  {pwr:5.1f}%", font=F_SMALL, fill=TEXT)
    d.text((W - 178, H - 46), f"ALT  {alt:5.0f} m", font=F_SMALL, fill=TEXT)
    d.text((W - 178, H - 28), "SYS  NOMINAL", font=F_SMALL, fill=TEXT)

    # ---------- сканлайн ----------
    sy = int(H * t)
    d.line([(0, sy), (W, sy)], fill=(56, 189, 248, 26), width=2)
    d.line([(0, sy + 3), (W, sy + 3)], fill=(56, 189, 248, 10), width=5)

    # ---------- виньетка к краям (бесшовный стык с CSS-фоном) ----------
    vin = Image.radial_gradient("L").resize((W, H))
    vin = vin.point(lambda v: max(0, (v - 168) * 3))
    img.paste(Image.new("RGB", (W, H), BG), (0, 0), vin)

    return img


def main():
    frames = [make_frame(f) for f in range(FRAMES)]
    # превью первого кадра — для контроля качества
    frames[0].save("wall/preview_frame.png")
    pal_frames = [fr.convert("P", palette=Image.Palette.ADAPTIVE, colors=256) for fr in frames]
    pal_frames[0].save(
        "wall/ironman.gif",
        save_all=True,
        append_images=pal_frames[1:],
        duration=70,
        loop=0,
        optimize=True,
    )
    print("ok: wall/ironman.gif,", FRAMES, "кадров")


if __name__ == "__main__":
    main()
