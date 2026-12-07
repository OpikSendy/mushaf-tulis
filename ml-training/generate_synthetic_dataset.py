"""
Synthetic Hijaiyah Qalam Dataset Generator for Mushaf & Tulis (Lapisan 2).
Generates 64x64 grayscale training images for 28 Hijaiyah letters with
stroke-thickness, rotation, translation, and noise augmentations.
"""

from pathlib import Path
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HIJAIYAH = [
    ("01_alif", "ا"), ("02_ba", "ب"), ("03_ta", "ت"), ("04_tsa", "ث"),
    ("05_jim", "ج"), ("06_ha", "ح"), ("07_kha", "خ"), ("08_dal", "د"),
    ("09_dzal", "ذ"), ("10_ra", "ر"), ("11_zai", "ز"), ("12_sin", "س"),
    ("13_syin", "ش"), ("14_shad", "ص"), ("15_dhad", "ض"), ("16_tha", "ط"),
    ("17_zha", "ظ"), ("18_ain", "ع"), ("19_ghain", "غ"), ("20_fa", "ف"),
    ("21_qaf", "ق"), ("22_kaf", "ك"), ("23_lam", "ل"), ("24_mim", "م"),
    ("25_nun", "ن"), ("26_ha_bulat", "ه"), ("27_wau", "و"), ("28_ya", "ي"),
]


def find_arabic_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/tahoma.ttf",
        "C:/Windows/Fonts/trado.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def generate_dataset(out_dir: Path, samples_per_class: int = 120) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    for folder_name, char in HIJAIYAH:
        cls_dir = out_dir / folder_name
        cls_dir.mkdir(parents=True, exist_ok=True)

        for idx in range(samples_per_class):
            canvas = Image.new("L", (96, 96), color=255)
            draw = ImageDraw.Draw(canvas)
            font = find_arabic_font(random.randint(44, 58))
            dx = random.randint(-6, 6)
            dy = random.randint(-6, 6)
            draw.text((48 + dx, 48 + dy), char, fill=0, font=font, anchor="mm")

            # Subtle rotation & blur to mimic natural hand movement
            rotated = canvas.rotate(random.uniform(-10, 10), fillcolor=255)
            if random.random() < 0.45:
                rotated = rotated.filter(ImageFilter.GaussianBlur(radius=random.uniform(0.3, 0.8)))

            final_img = rotated.resize((64, 64), Image.Resampling.BILINEAR)
            final_img.save(cls_dir / f"{folder_name}_{idx:04d}.png")

    print(f"Generated {len(HIJAIYAH) * samples_per_class} samples in {out_dir}")


if __name__ == "__main__":
    generate_dataset(Path(__file__).parent / "dataset" / "train")
