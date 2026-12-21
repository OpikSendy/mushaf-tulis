import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import pngToIco from "png-to-ico";
import sharp from "sharp";

const ROOT = process.cwd();
const SOURCE_SVG = path.join(ROOT, "src", "app", "icon.svg");
const PUBLIC_ICONS_DIR = path.join(ROOT, "public", "icons");
const BUILD_ICONS_DIR = path.join(ROOT, "build");

async function renderSquarePng(svgBuffer: Buffer, size: number): Promise<Buffer> {
  return sharp(svgBuffer, { density: 384 })
    .resize(size, size, { fit: "contain", background: { r: 247, g: 243, b: 234, alpha: 0 } })
    .png()
    .toBuffer();
}

async function renderMaskablePng(svgBuffer: Buffer, size: number): Promise<Buffer> {
  // Keep icon inside the 80% safe zone on a solid Sanctuary canvas (#F7F3EA)
  const innerSize = Math.round(size * 0.78);
  const innerPng = await sharp(svgBuffer, { density: 384 })
    .resize(innerSize, innerSize, { fit: "contain", background: { r: 247, g: 243, b: 234, alpha: 1 } })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 247, g: 243, b: 234, alpha: 1 },
    },
  })
    .composite([{ input: innerPng, gravity: "center" }])
    .png()
    .toBuffer();
}

async function main() {
  const svgBuffer = await readFile(SOURCE_SVG);

  await mkdir(PUBLIC_ICONS_DIR, { recursive: true });
  await mkdir(BUILD_ICONS_DIR, { recursive: true });

  const [icon192, icon512, maskable512, apple180, tray32, ico16, ico24, ico32, ico48, ico64, ico128, ico256] =
    await Promise.all([
      renderSquarePng(svgBuffer, 192),
      renderSquarePng(svgBuffer, 512),
      renderMaskablePng(svgBuffer, 512),
      renderSquarePng(svgBuffer, 180),
      renderSquarePng(svgBuffer, 32),
      renderSquarePng(svgBuffer, 16),
      renderSquarePng(svgBuffer, 24),
      renderSquarePng(svgBuffer, 32),
      renderSquarePng(svgBuffer, 48),
      renderSquarePng(svgBuffer, 64),
      renderSquarePng(svgBuffer, 128),
      renderSquarePng(svgBuffer, 256),
    ]);

  await Promise.all([
    writeFile(path.join(PUBLIC_ICONS_DIR, "icon-192.png"), icon192),
    writeFile(path.join(PUBLIC_ICONS_DIR, "icon-512.png"), icon512),
    writeFile(path.join(PUBLIC_ICONS_DIR, "icon-maskable-512.png"), maskable512),
    writeFile(path.join(PUBLIC_ICONS_DIR, "apple-touch-icon.png"), apple180),
    writeFile(path.join(BUILD_ICONS_DIR, "icon.png"), icon512),
    writeFile(path.join(BUILD_ICONS_DIR, "tray-icon.png"), tray32),
  ]);

  const icoBuffer = await pngToIco([ico16, ico24, ico32, ico48, ico64, ico128, ico256]);
  await writeFile(path.join(BUILD_ICONS_DIR, "icon.ico"), icoBuffer);

  console.log("Generated PWA icons in public/icons/ and Desktop icons in build/");
}

main().catch((err) => {
  console.error("Failed to generate icons:", err);
  process.exit(1);
});
