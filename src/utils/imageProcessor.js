let canvas, ctx;

export async function processIcon(path) {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    
    const bmp = await createImageBitmap(await res.blob());
    const w = bmp.width, h = bmp.height;

    // Get pixel data
    const tmp = new OffscreenCanvas(w, h);
    const tc = tmp.getContext('2d');
    tc.drawImage(bmp, 0, 0);
    const { data } = tc.getImageData(0, 0, w, h);

    // Fast edge-scanning bounding box
    let t = 0, b = h - 1, l = 0, r = w - 1;
    
    // Find top
    outer: for (; t < h; t++) {
      const row = t * w * 4;
      for (let x = 0; x < w; x++) if (data[row + x * 4 + 3]) break outer;
    }
    if (t === h) { // Empty image
      if (!canvas) { canvas = new OffscreenCanvas(128, 128); ctx = canvas.getContext('2d'); }
      ctx.clearRect(0, 0, 128, 128);
      ctx.drawImage(bmp, 0, 0, 128, 128);
      return ctx.getImageData(0, 0, 128, 128);
    }
    
    // Find bottom
    outer: for (; b > t; b--) {
      const row = b * w * 4;
      for (let x = 0; x < w; x++) if (data[row + x * 4 + 3]) break outer;
    }
    
    // Find left
    outer: for (; l < w; l++) {
      for (let y = t; y <= b; y++) if (data[(y * w + l) * 4 + 3]) break outer;
    }
    
    // Find right
    outer: for (; r > l; r--) {
      for (let y = t; y <= b; y++) if (data[(y * w + r) * 4 + 3]) break outer;
    }

    // Draw scaled
    if (!canvas) { canvas = new OffscreenCanvas(128, 128); ctx = canvas.getContext('2d', { willReadFrequently: true }); }
    ctx.clearRect(0, 0, 128, 128);
    
    const sw = r - l + 1, sh = b - t + 1;
    const scale = 128 / (sw > sh ? sw : sh);
    const dw = sw * scale, dh = sh * scale;
    ctx.drawImage(bmp, l, t, sw, sh, (128 - dw) / 2, (128 - dh) / 2, dw, dh);
    
    return ctx.getImageData(0, 0, 128, 128);
  } catch {
    return null;
  }
}

// Create sparkle animation frames for Christmas
export function createSparkleFrames(sourceImageData, frameCount = 6) {
  const frames = [];
  
  // Create temp canvas with source icon
  const srcCanvas = new OffscreenCanvas(128, 128);
  const srcCtx = srcCanvas.getContext('2d');
  srcCtx.putImageData(sourceImageData, 0, 0);
  
  // Sparkle positions (pre-defined for consistency)
  const sparklePositions = [
    [{ x: 15, y: 20 }, { x: 105, y: 35 }, { x: 25, y: 95 }, { x: 110, y: 100 }],
    [{ x: 8, y: 50 }, { x: 95, y: 15 }, { x: 118, y: 70 }, { x: 20, y: 110 }],
    [{ x: 30, y: 10 }, { x: 115, y: 55 }, { x: 10, y: 75 }, { x: 100, y: 115 }],
    [{ x: 5, y: 30 }, { x: 90, y: 8 }, { x: 120, y: 90 }, { x: 35, y: 118 }],
    [{ x: 18, y: 5 }, { x: 108, y: 45 }, { x: 8, y: 100 }, { x: 95, y: 105 }],
    [{ x: 25, y: 40 }, { x: 100, y: 25 }, { x: 15, y: 85 }, { x: 115, y: 115 }],
  ];
  
  for (let i = 0; i < frameCount; i++) {
    const c = new OffscreenCanvas(128, 128);
    const cx = c.getContext('2d');
    
    // Draw the base icon
    cx.drawImage(srcCanvas, 0, 0);
    
    // Draw sparkles for this frame
    const positions = sparklePositions[i % sparklePositions.length];
    positions.forEach((pos, idx) => {
      drawSparkle(cx, pos.x, pos.y, idx % 2 === 0 ? '#ffffff' : '#ffed4a');
    });
    
    frames.push(cx.getImageData(0, 0, 128, 128));
  }
  
  return frames;
}

// Draw a 4-point star sparkle
function drawSparkle(ctx, x, y, color) {
  const size = 16;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  
  ctx.beginPath();
  // 4-point star
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + 4, y - 4);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x + 4, y + 4);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - 4, y + 4);
  ctx.lineTo(x - size, y);
  ctx.lineTo(x - 4, y - 4);
  ctx.closePath();
  ctx.fill();
  
  // Center glow
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.shadowBlur = 0;
}
