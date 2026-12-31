// Picks a vivid but dark base color from a cover image.
// Returns [r, g, b], or null if the image cannot be read.
export function coverTint(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, size, size);
        const d = ctx.getImageData(0, 0, size, size).data;
        let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2];
          const max = Math.max(R, G, B), min = Math.min(R, G, B);
          const sat = max ? (max - min) / max : 0;
          const lum = max / 255;
          // colorful mid-tone pixels count more than gray, black or white
          const weight = 0.08 + sat * sat * (lum > 0.15 && lum < 0.95 ? 2 : 0.3);
          r += R * weight; g += G * weight; b += B * weight; w += weight;
        }
        resolve(darken([r / w, g / w, b / w]));
      } catch {
        resolve(null); // foreign image without CORS: the canvas is tainted
      }
    };
    img.src = url;
  });
}

// bring it to a brightness where white text stays readable
function darken([r, g, b]) {
  const max = Math.max(r, g, b, 1);
  const target = Math.min(max, 150);
  const f = target / max;
  return [r, g, b].map((v) => Math.round(v * f));
}

// A bright version of the cover color for buttons with dark text on top.
export function vivid(rgb) {
  const f = 235 / Math.max(...rgb, 1);
  let c = rgb.map((v) => v * f);
  // mix in white until dark text is readable (pure blue is far too dark)
  const lum = ([r, g, b]) => 0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2;
  for (let i = 0; i < 20 && lum(c) < 0.42; i++) c = c.map((v) => v + (255 - v) * 0.1);
  return c.map(Math.round);
}

// Blurs a cover once by scaling it down and up again. A live CSS blur over the
// whole window would have to be recalculated far too often.
// Returns a data URL, or null if the image cannot be read.
export function blurredCover(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        let from = img;
        for (const size of [64, 16, 6, 16, 48, 144]) {
          const c = document.createElement("canvas");
          c.width = c.height = size;
          const ctx = c.getContext("2d");
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(from, 0, 0, size, size);
          from = c;
        }
        resolve(from.toDataURL("image/jpeg", 0.92));
      } catch {
        resolve(null);
      }
    };
    img.src = url;
  });
}

// Two strong colors for the cinema scenes: the cover color with more
// saturation and a second one a step further around the color wheel.
export function sceneColors(rgb) {
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const gray = d < 0.06;
  let h = 265;
  if (!gray) h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  const hsl = (hue, sat, light) => {
    const f = (n) => {
      const k = (n + hue / 30) % 12;
      return Math.round(255 * (light - sat * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return [f(0), f(8), f(4)];
  };
  // covers without color get a cool white with a violet touch
  return gray ? [hsl(250, 0.45, 0.72), hsl(300, 0.75, 0.6)] : [hsl(h, 0.92, 0.6), hsl((h + 52) % 360, 0.9, 0.58)];
}
