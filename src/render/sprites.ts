export interface AnimeSpriteBank {
  stadiumBg: HTMLImageElement | null;
  homePlayer: HTMLCanvasElement | null;
  homeRun2: HTMLCanvasElement | null;
  homeKick: HTMLCanvasElement | null;
  homeTackle: HTMLCanvasElement | null;
  awayPlayer: HTMLCanvasElement | null;
  awayRun2: HTMLCanvasElement | null;
  gkPlayer: HTMLCanvasElement | null;
  gkDive: HTMLCanvasElement | null;
  ball: HTMLCanvasElement | null;
  ready: boolean;
}

const bank: AnimeSpriteBank = {
  stadiumBg: null,
  homePlayer: null,
  homeRun2: null,
  homeKick: null,
  homeTackle: null,
  awayPlayer: null,
  awayRun2: null,
  gkPlayer: null,
  gkDive: null,
  ball: null,
  ready: false,
};

let loadStarted = false;

/**
 * Removes solid magenta (#FF00FF-like) background cleanly with despill edge feathering
 * and trims the sprite tightly to its visible bounding box so boots rest cleanly on the pitch.
 */
function chromaKeyAndTrim(img: HTMLImageElement): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  if (!sctx) return src;

  sctx.drawImage(img, 0, 0, w, h);
  const imageData = sctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];

  const isBgLike = (r: number, g: number, b: number) => {
    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    const distSq = dr * dr + dg * dg + db * db;
    const isMagenta = r > 155 && b > 155 && g < Math.min(r, b) * 0.62;
    return distSq < 6800 || isMagenta;
  };

  const visited = new Uint8Array(w * h);
  const stack: number[] = [];

  const pushIfBg = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    if (isBgLike(data[p], data[p + 1], data[p + 2])) {
      visited[idx] = 1;
      stack.push(idx);
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (stack.length > 0) {
    const idx = stack.pop()!;
    const p = idx * 4;
    data[p + 3] = 0;

    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;

      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      if (r > 185 && b > 185 && g < 95) {
        data[p + 3] = 0;
        continue;
      }

      if (r > 130 && b > 130 && g < Math.min(r, b) * 0.72) {
        const excess = Math.min(r, b) - g;
        data[p] = Math.max(0, r - excess * 0.75);
        data[p + 2] = Math.max(0, b - excess * 0.75);
        data[p + 3] = Math.max(0, Math.round(data[p + 3] * 0.45));
      }

      if (data[p + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  sctx.putImageData(imageData, 0, 0);

  if (maxX <= minX || maxY <= minY) return src;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = cropH;
  const octx = out.getContext('2d');
  if (octx) {
    octx.drawImage(src, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  }
  return out;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function loadTrimmed(url: string, assign: (c: HTMLCanvasElement) => void): Promise<void> {
  return loadImage(url).then((img) => {
    assign(chromaKeyAndTrim(img));
  });
}

export function getAnimeSpriteBank(): AnimeSpriteBank {
  if (!loadStarted && typeof window !== 'undefined') {
    loadStarted = true;
    const v = '?v=3';
    Promise.allSettled([
      loadImage(`./assets/stadium-bg.jpg${v}`).then((img) => {
        bank.stadiumBg = img;
      }),
      loadTrimmed(`./assets/player-home.jpg${v}`, (c) => (bank.homePlayer = c)),
      loadTrimmed(`./assets/player-home-run2.jpg${v}`, (c) => (bank.homeRun2 = c)),
      loadTrimmed(`./assets/player-home-kick.jpg${v}`, (c) => (bank.homeKick = c)),
      loadTrimmed(`./assets/player-home-tackle.jpg${v}`, (c) => (bank.homeTackle = c)),
      loadTrimmed(`./assets/player-away.jpg${v}`, (c) => (bank.awayPlayer = c)),
      loadTrimmed(`./assets/player-away-run2.jpg${v}`, (c) => (bank.awayRun2 = c)),
      loadTrimmed(`./assets/player-gk.jpg${v}`, (c) => (bank.gkPlayer = c)),
      loadTrimmed(`./assets/player-gk-dive.jpg${v}`, (c) => (bank.gkDive = c)),
      loadTrimmed(`./assets/ball-anime.jpg${v}`, (c) => (bank.ball = c)),
    ]).then(() => {
      bank.ready = true;
    });
  }
  return bank;
}
