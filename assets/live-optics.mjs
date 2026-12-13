export const faceOutline = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const excluded = [
  [33,160,158,133,153,144],
  [362,385,387,263,373,380],
  [61,40,37,0,267,270,291,321,314,17,84,91]
];
const width = 168;
const xAxis = [33, 263];

function boxPoints(points, w, h) {
  return points.map(point => ({ x: point.x * w, y: point.y * h }));
}

function trace(ctx, coords, indices) {
  const polygon = indices.map(index => coords[index]);
  ctx.moveTo(polygon[0].x, polygon[0].y);
  for (const point of polygon.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.closePath();
}

function luminance(pixels, offset) {
  return .213 * pixels[offset] + .715 * pixels[offset + 1] + .072 * pixels[offset + 2];
}

function alignment(now, reference) {
  const [a, b] = xAxis.map(index => now[index]);
  const [ra, rb] = xAxis.map(index => reference[index]);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rx = rb.x - ra.x;
  const ry = rb.y - ra.y;
  const denominator = dx * dx + dy * dy;
  if (denominator < 400) return null;
  const c = (dx * rx + dy * ry) / denominator;
  const s = (dx * ry - dy * rx) / denominator;
  if (s*s + c*c < .81 || s*s + c*c > 1.24 || Math.abs(Math.atan2(s, c)) > .2) return null;
  const ox = ra.x - c*a.x + s*a.y;
  const oy = ra.y - s*a.x - c*a.y;
  if (Math.hypot(a.x - ra.x, a.y - ra.y) > width * .095) return null;
  for (const index of [1, 152, 234, 454]) {
    const point = now[index];
    const expected = reference[index];
    if (Math.hypot(c*point.x - s*point.y + ox - expected.x, s*point.x + c*point.y + oy - expected.y) > Math.sqrt(denominator) * .075) return null;
  }
  return { c, s, ox, oy };
}

export class OpticalComparison {
  constructor() {
    this.frame = document.createElement("canvas");
    this.layer = document.createElement("canvas");
    this.mask = document.createElement("canvas");
    this.frameContext = this.frame.getContext("2d", { willReadFrequently: true });
    this.layerContext = this.layer.getContext("2d");
    this.maskContext = this.mask.getContext("2d", { willReadFrequently: true });
  }

  sample(video, points) {
    const height = Math.round(width * video.videoHeight / video.videoWidth);
    if (!height || !Number.isFinite(height)) return null;
    if (this.frame.width !== width || this.frame.height !== height) {
      for (const canvas of [this.frame, this.layer, this.mask]) {
        canvas.width = width;
        canvas.height = height;
      }
    }
    this.frameContext.drawImage(video, 0, 0, width, height);
    const pixels = this.frameContext.getImageData(0, 0, width, height).data;
    const coords = boxPoints(points, width, height);
    return { pixels, coords, height };
  }

  canCapture(video, points) {
    if (!points || !video.videoWidth || !video.videoHeight) return false;
    const height = width * video.videoHeight / video.videoWidth;
    const [a,b] = xAxis.map(index => points[index]);
    return Math.hypot((a.x-b.x)*width, (a.y-b.y)*height) >= 22
      && faceOutline.every(index => {
        const { x, y } = points[index];
        return x > .015 && x < .985 && y > .015 && y < .985;
      });
  }

  capture(video, points) {
    if (!this.canCapture(video, points)) return false;
    this.reference = this.sample(video, points);
    return Boolean(this.reference);
  }

  clear() {
    this.reference = null;
    this.layerContext.clearRect(0, 0, this.layer.width, this.layer.height);
  }

  compare(video, points) {
    const ref = this.reference;
    const current = this.sample(video, points);
    if (!ref || !current || ref.height !== current.height) return "align";
    const map = alignment(current.coords, ref.coords);
    if (!map) return "align";

    const { c, s, ox, oy } = map;
    const { height, pixels, coords } = current;
    // Large changes at the background edges make the relative view unreliable.
    const corners = [[8,8],[width-9,8],[8,height-9],[width-9,height-9]];
    let drift = 0;
    for (const [x,y] of corners) {
      const offset = (y*width+x)*4;
      drift += Math.abs(luminance(ref.pixels, offset) - luminance(pixels, offset));
    }
    if (drift / corners.length > 23) return "light";

    this.maskContext.clearRect(0, 0, width, height);
    this.maskContext.beginPath();
    trace(this.maskContext, coords, faceOutline);
    for (const opening of excluded) trace(this.maskContext, coords, opening);
    this.maskContext.fill("evenodd");
    const mask = this.maskContext.getImageData(0, 0, width, height).data;
    const layer = this.layerContext.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y*width+x)*4;
        if (mask[offset+3] < 128) continue;
        const px = Math.round(c*x - s*y + ox);
        const py = Math.round(s*x + c*y + oy);
        if (px < 0 || px >= width || py < 0 || py >= height) continue;
        const difference = luminance(ref.pixels, (py*width+px)*4) - luminance(pixels, offset);
        if (difference < 17) continue;
        layer.data[offset] = 177;
        layer.data[offset+1] = 116;
        layer.data[offset+2] = 241;
        layer.data[offset+3] = Math.min(155, (difference - 14) * 3);
      }
    }
    this.layerContext.putImageData(layer, 0, 0);
    return "ready";
  }
}
