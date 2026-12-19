/*
 * Render the bitmap brand assets from the one vector mark.
 *
 *   node scripts/render-brand.cjs
 *
 * Writes:
 *   android/app/src/main/res/mipmap-<dpi>/ic_launcher.png, ic_launcher_round.png
 *       Legacy launcher icons. Every Android version the app supports (8.0+)
 *       uses the adaptive icon in mipmap-anydpi-v26 instead; these are the
 *       fallback some launchers and tools still read.
 *   store/icon-512.png        Play Store app icon (512x512, full bleed; Play rounds it).
 *   store/feature-graphic.png Play Store feature graphic (1024x500).
 *
 * Needs Playwright with Chromium (not a project dependency):
 *   npx -y playwright@latest install chromium   # once, if you don't have it
 *   NODE_PATH=$(npm root -g) node scripts/render-brand.cjs
 *
 * The mark is public/favicon-official.svg's artwork: a 4x4 grid carrying one
 * L-shaped cage, in the app's dark-theme accent on its dark tile.
 */
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TILE = '#1d1b24';
const MARK = '#8ab4f0';

/** The mark's paths in its 24-unit artwork space, frame from 3 to 21. */
const markPaths = (color) => `
  <g stroke="${color}" fill="none">
    <path d="M7.5 3V21M12 3V21M16.5 3V21M3 7.5H21M3 12H21M3 16.5H21" stroke-width="0.75" opacity="0.5"/>
    <path d="M7.5 7.5H16.5V12H12V16.5H7.5Z" fill="${color}" fill-opacity="0.38" stroke-width="1.8" stroke-linejoin="miter"/>
    <rect x="3" y="3" width="18" height="18" stroke-width="2" stroke-linejoin="miter"/>
  </g>`;

/**
 * The mark centred in a square of `size` px, its frame's outer edge spanning
 * `fraction` of the side. `shape` is the tile behind it: square (full bleed),
 * rounded, or circle.
 */
function iconSvg(size, { fraction, shape }) {
  const scale = (size * fraction) / 20; // the stroked frame spans 2..22
  const offset = size / 2 - 12 * scale;
  const tile =
    shape === 'circle'
      ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${TILE}"/>`
      : `<rect width="${size}" height="${size}" rx="${shape === 'rounded' ? size * 0.2 : 0}" fill="${TILE}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${tile}
    <g transform="translate(${offset} ${offset}) scale(${scale})">${markPaths(MARK)}</g>
  </svg>`;
}

function featureGraphicHtml() {
  const mark = iconSvg(220, { fraction: 0.62, shape: 'rounded' });
  return `<!doctype html><html><head><style>
    html, body { margin: 0; }
    body {
      width: 1024px; height: 500px; overflow: hidden;
      display: flex; align-items: center; justify-content: center; gap: 56px;
      background: radial-gradient(120% 140% at 20% 30%, #232634 0%, #121417 70%);
      font-family: Roboto, Inter, system-ui, sans-serif; color: #f0f3f7;
    }
    .words { display: flex; flex-direction: column; gap: 14px; }
    h1 { margin: 0; font-size: 112px; font-weight: 700; letter-spacing: -2px; line-height: 1; }
    p { margin: 0; font-size: 34px; color: ${MARK}; font-weight: 500; }
  </style></head><body>
    ${mark}
    <div class="words"><h1>Cagey</h1><p>Math logic puzzles</p></div>
  </body></html>`;
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  /*
   * Draw the SVG onto a canvas and export that, rather than screenshotting it:
   * canvas PNGs are always 32-bit RGBA at exactly `size` px, which is the
   * format Play asks for its icon in.
   */
  async function renderSvg(svg, size, file) {
    await page.setContent('<html><body></body></html>');
    const dataUrl = await page.evaluate(
      async ({ svg, size }) => {
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        canvas.getContext('2d').drawImage(img, 0, 0, size, size);
        return canvas.toDataURL('image/png');
      },
      { svg, size },
    );
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
  }

  for (const [dpi, factor] of Object.entries(DENSITIES)) {
    const size = Math.round(48 * factor);
    const dir = path.join(ROOT, 'android/app/src/main/res', `mipmap-${dpi}`);
    // Legacy icons carry their own shape, with the mark a little larger than
    // in the adaptive icon because no mask eats into the edges.
    await renderSvg(
      iconSvg(size, { fraction: 0.72, shape: 'rounded' }),
      size,
      path.join(dir, 'ic_launcher.png'),
    );
    await renderSvg(
      iconSvg(size, { fraction: 0.62, shape: 'circle' }),
      size,
      path.join(dir, 'ic_launcher_round.png'),
    );
  }

  // Same proportion as the adaptive icon: a 46dp mark in the 72dp the launcher shows.
  await renderSvg(
    iconSvg(512, { fraction: 46 / 72, shape: 'square' }),
    512,
    path.join(ROOT, 'store/icon-512.png'),
  );

  await page.setViewportSize({ width: 1024, height: 500 });
  await page.setContent(featureGraphicHtml());
  await page.screenshot({ path: path.join(ROOT, 'store/feature-graphic.png') });

  await browser.close();
  console.log('Brand assets written.');
})();
