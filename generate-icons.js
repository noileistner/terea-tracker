#!/usr/bin/env node
/**
 * generate-icons.js
 * Creates PNG icons for TereaTracker without external dependencies.
 * Uses raw PNG encoding with zlib deflate.
 *
 * Run: node generate-icons.js
 * Output: icons/icon-192.png, icons/icon-512.png, icons/icon-512-maskable.png
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ICONS_DIR = path.join(__dirname, "icons");
if (!fs.existsSync(ICONS_DIR)) fs.mkdirSync(ICONS_DIR);

// ── Colour helpers ────────────────────────────────────────────────────────────

function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}

/** Blend two RGBA colours by alpha (src over dst) */
function blend(src, dst) {
  const a = src[3] / 255;
  return [
    Math.round(src[0] * a + dst[0] * (1 - a)),
    Math.round(src[1] * a + dst[1] * (1 - a)),
    Math.round(src[2] * a + dst[2] * (1 - a)),
    255,
  ];
}

// ── Minimal PNG encoder ───────────────────────────────────────────────────────

function crc32(buf, start = 0, end = buf.length) {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = data.length;
  const buf = Buffer.allocUnsafe(12 + len);
  buf.writeUInt32BE(len, 0);
  buf.write(type, 4, "ascii");
  data.copy(buf, 8);
  const checksum = crc32(buf, 4, 8 + len);
  buf.writeUInt32BE(checksum, 8 + len);
  return buf;
}

function encodePNG(width, height, pixels) {
  // pixels: Uint8Array or Buffer of RGBA bytes, row by row
  // Build raw image data with filter byte 0 per row
  const rowSize = width * 4;
  const rawData = Buffer.allocUnsafe(height * (1 + rowSize));
  for (let y = 0; y < height; y++) {
    rawData[y * (1 + rowSize)] = 0; // filter = None
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = y * (1 + rowSize) + 1 + x * 4;
      rawData[dst] = pixels[src];
      rawData[dst + 1] = pixels[src + 1];
      rawData[dst + 2] = pixels[src + 2];
      rawData[dst + 3] = pixels[src + 3];
    }
  }

  const compressed = zlib.deflateSync(rawData, { level: 6 });

  const IHDR = Buffer.allocUnsafe(13);
  IHDR.writeUInt32BE(width, 0);
  IHDR.writeUInt32BE(height, 4);
  IHDR[8] = 8; // bit depth
  IHDR[9] = 6; // colour type: RGBA
  IHDR[10] = 0; IHDR[11] = 0; IHDR[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    chunk("IHDR", IHDR),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ── Icon drawing ──────────────────────────────────────────────────────────────

function drawIconPixels(size, maskable) {
  const pixels = new Uint8Array(size * size * 4);

  const bgColor1 = hexToRgb("#fce4ec"); // light pink top-left
  const bgColor2 = hexToRgb("#f8bbd0"); // slightly deeper bottom-right
  const circleColor1 = hexToRgb("#f06292"); // lighter pink center
  const circleColor2 = hexToRgb("#c2185b"); // deep pink edge
  const textColor = [255, 255, 255];

  const cx = size / 2;
  const cy = size / 2;
  const pad = maskable ? size * 0.1 : 0;
  const circleR = (size / 2 - pad) * 0.6;
  const cornerR = maskable ? 0 : size * 0.18;

  // Simple pixel-by-pixel rendering
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Background gradient (diagonal lerp)
      const t = (x + y) / (size * 2);
      const bgR = Math.round(bgColor1[0] + (bgColor2[0] - bgColor1[0]) * t);
      const bgG = Math.round(bgColor1[1] + (bgColor2[1] - bgColor1[1]) * t);
      const bgB = Math.round(bgColor1[2] + (bgColor2[2] - bgColor1[2]) * t);

      // Rounded rectangle mask (for non-maskable)
      let inBg = true;
      if (!maskable) {
        const rx = Math.abs(x - cx);
        const ry = Math.abs(y - cy);
        const hw = size / 2;
        // Check if outside rounded rect
        if (rx > hw - cornerR && ry > hw - cornerR) {
          const dx = rx - (hw - cornerR);
          const dy = ry - (hw - cornerR);
          inBg = Math.sqrt(dx * dx + dy * dy) <= cornerR;
        }
      }

      if (!inBg) {
        pixels[idx] = 0; pixels[idx+1] = 0; pixels[idx+2] = 0; pixels[idx+3] = 0;
        continue;
      }

      let r = bgR, g = bgG, b = bgB, a = 255;

      // Circle
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= circleR + 1) {
        // Radial gradient in circle
        const ct = dist / circleR;
        const cr = Math.round(circleColor1[0] + (circleColor2[0] - circleColor1[0]) * ct);
        const cg = Math.round(circleColor1[1] + (circleColor2[1] - circleColor1[1]) * ct);
        const cb = Math.round(circleColor1[2] + (circleColor2[2] - circleColor1[2]) * ct);

        // Anti-alias circle edge
        if (dist > circleR - 1) {
          const edgeAlpha = Math.round((circleR + 1 - dist) * 255);
          const ea = Math.max(0, Math.min(255, edgeAlpha));
          r = Math.round(cr * (ea/255) + bgR * (1 - ea/255));
          g = Math.round(cg * (ea/255) + bgG * (1 - ea/255));
          b = Math.round(cb * (ea/255) + bgB * (1 - ea/255));
        } else {
          r = cr; g = cg; b = cb;
        }
      }

      // Draw letter "T" using simple pixel font scaled to circle
      // T: horizontal bar at top, vertical bar in center
      const fontSize = circleR * 1.0;
      const charCx = cx;
      const charCy = cy + fontSize * 0.04;

      // Stroke width proportional to font size
      const sw = fontSize * 0.15;
      const halfH = fontSize * 0.5;
      const halfW = fontSize * 0.42;
      const barH = fontSize * 0.12;

      // Horizontal top bar
      const inHBar =
        Math.abs(y - (charCy - halfH + barH)) <= barH &&
        Math.abs(x - charCx) <= halfW + sw * 0.5;

      // Vertical bar
      const inVBar =
        x >= charCx - sw * 0.5 &&
        x <= charCx + sw * 0.5 &&
        y >= charCy - halfH &&
        y <= charCy + halfH;

      if (dist < circleR - 1 && (inHBar || inVBar)) {
        r = textColor[0];
        g = textColor[1];
        b = textColor[2];
      }

      pixels[idx] = r;
      pixels[idx+1] = g;
      pixels[idx+2] = b;
      pixels[idx+3] = a;
    }
  }

  return pixels;
}

// ── Generate icons ────────────────────────────────────────────────────────────

function generateIcon(size, filename, maskable = false) {
  console.log(`Generating ${filename} (${size}×${size})…`);
  const pixels = drawIconPixels(size, maskable);
  const png = encodePNG(size, size, pixels);
  const dest = path.join(ICONS_DIR, filename);
  fs.writeFileSync(dest, png);
  console.log(`  Saved → ${dest}`);
}

generateIcon(192, "icon-192.png", false);
generateIcon(512, "icon-512.png", false);
generateIcon(512, "icon-512-maskable.png", true);

console.log("\nAll icons generated successfully.");
