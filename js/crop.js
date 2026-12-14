const CropTool = (() => {
  let canvas, ctx, img, corners, dragging = -1;
  let displayScale = 1, offsetX = 0, offsetY = 0;
  let rotation = 0;
  let sourceDataUrl = null;
  let onChange = null;

  function init(canvasEl, magnifierEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onUp);
    canvas.addEventListener('pointercancel', onUp);
    CropTool.magnifier = magnifierEl;
  }

  function load(dataUrl, cb) {
    sourceDataUrl = dataUrl;
    rotation = 0;
    onChange = cb || null;
    return loadImage(dataUrl).then(image => {
      img = image;
      resetCorners();
      draw();
      return true;
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  function resetCorners() {
    const m = 0.06;
    corners = [
      { x: m, y: m },
      { x: 1 - m, y: m },
      { x: 1 - m, y: 1 - m },
      { x: m, y: 1 - m }
    ];
  }

  function getRotatedSize() {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (rotation % 180 === 0) return { w, h };
    return { w: h, h: w };
  }

  function draw() {
    if (!img) return;
    const stage = canvas.parentElement;
    const maxW = stage.clientWidth - 16;
    const maxH = stage.clientHeight - 16;
    const { w, h } = getRotatedSize();
    displayScale = Math.min(maxW / w, maxH / h, 1);
    canvas.width = Math.round(w * displayScale);
    canvas.height = Math.round(h * displayScale);
    offsetX = 0;
    offsetY = 0;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    const dw = img.naturalWidth * displayScale;
    const dh = img.naturalHeight * displayScale;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    // dim outside polygon
    const pts = corners.map(c => ({
      x: c.x * canvas.width,
      y: c.y * canvas.height
    }));
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // redraw image inside polygon via clip
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.clip();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    // edges
    ctx.strokeStyle = '#d6ff3f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.stroke();

    // handles
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = i === dragging ? '#ff6b4a' : '#d6ff3f';
      ctx.fill();
      ctx.strokeStyle = '#13251c';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height
    };
  }

  function onDown(e) {
    const p = canvasPoint(e);
    dragging = -1;
    for (let i = 0; i < 4; i++) {
      const cx = corners[i].x * canvas.width;
      const cy = corners[i].y * canvas.height;
      if (Math.hypot(p.x - cx, p.y - cy) < 22) {
        dragging = i;
        canvas.setPointerCapture(e.pointerId);
        showMagnifier(e, i);
        break;
      }
    }
    draw();
  }

  function onMove(e) {
    if (dragging < 0) return;
    const p = canvasPoint(e);
    corners[dragging].x = Math.max(0, Math.min(1, p.x / canvas.width));
    corners[dragging].y = Math.max(0, Math.min(1, p.y / canvas.height));
    draw();
    showMagnifier(e, dragging);
  }

  function onUp() {
    dragging = -1;
    hideMagnifier();
    draw();
  }

  function showMagnifier(e, idx) {
    const mag = CropTool.magnifier;
    if (!mag || !img) return;
    const zoom = 2.5;
    const size = 120;
    mag.classList.remove('hidden');
    const stage = canvas.parentElement;
    const stageRect = stage.getBoundingClientRect();
    let left = e.clientX - stageRect.left - size / 2;
    let top = e.clientY - stageRect.top - size - 24;
    if (top < 0) top = e.clientY - stageRect.top + 24;
    mag.style.left = left + 'px';
    mag.style.top = top + 'px';

    const { w, h } = getRotatedSize();
    const sx = corners[idx].x * w;
    const sy = corners[idx].y * h;
    const offCanvas = document.createElement('canvas');
    offCanvas.width = size;
    offCanvas.height = size;
    const octx = offCanvas.getContext('2d');
    octx.fillStyle = '#222';
    octx.fillRect(0, 0, size, size);
    octx.save();
    octx.translate(size / 2, size / 2);
    octx.rotate((rotation * Math.PI) / 180);
    const srcX = (corners[idx].x - 0.5) * w;
    const srcY = (corners[idx].y - 0.5) * h;
    // Draw zoomed portion around corner in source image space
    octx.translate(-srcX * zoom, -srcY * zoom);
    // Map: after rotation, source image centered
    // Simpler approach: draw full rotated image scaled
    octx.restore();
    octx.save();
    octx.translate(size / 2, size / 2);
    octx.scale(zoom * displayScale / displayScale, zoom);
    octx.rotate((rotation * Math.PI) / 180);
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    // Convert normalized corner in rotated space back... use canvas screenshot instead
    octx.restore();

    // Use the crop canvas pixels around the handle for magnifier
    const hx = corners[idx].x * canvas.width;
    const hy = corners[idx].y * canvas.height;
    const srcSize = size / zoom;
    try {
      const sample = ctx.getImageData(
        Math.max(0, hx - srcSize / 2),
        Math.max(0, hy - srcSize / 2),
        Math.min(srcSize, canvas.width),
        Math.min(srcSize, canvas.height)
      );
      // rebuild without handles for cleaner zoom - just use image draw
    } catch (_) {}

    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d');
    tctx.translate(w / 2, h / 2);
    tctx.rotate((rotation * Math.PI) / 180);
    tctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    const cx = corners[idx].x * w;
    const cy = corners[idx].y * h;
    const crop = Math.max(40, size / zoom);
    octx.drawImage(tmp, cx - crop / 2, cy - crop / 2, crop, crop, 0, 0, size, size);
    mag.style.backgroundImage = `url(${offCanvas.toDataURL()})`;
    mag.style.backgroundSize = 'cover';
  }

  function hideMagnifier() {
    if (CropTool.magnifier) CropTool.magnifier.classList.add('hidden');
  }

  function rotate(dir) {
    rotation = (rotation + (dir === 'l' ? -90 : 90) + 360) % 360;
    resetCorners();
    draw();
  }

  function autoDetect() {
    // Simple edge heuristic: sample brightness near borders and pull corners inward from dark edges
    if (!img) return;
    const { w, h } = getRotatedSize();
    const tmp = document.createElement('canvas');
    tmp.width = Math.min(400, w);
    tmp.height = Math.round(tmp.width * (h / w));
    const tctx = tmp.getContext('2d');
    tctx.translate(tmp.width / 2, tmp.height / 2);
    tctx.rotate((rotation * Math.PI) / 180);
    const sw = rotation % 180 === 0 ? tmp.width : tmp.height;
    const sh = rotation % 180 === 0 ? tmp.height : tmp.width;
    tctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
    const id = tctx.getImageData(0, 0, tmp.width, tmp.height);
    const gray = (x, y) => {
      const i = (y * tmp.width + x) * 4;
      return 0.299 * id.data[i] + 0.587 * id.data[i + 1] + 0.114 * id.data[i + 2];
    };

    function findEdge(fromX, fromY, dx, dy, steps) {
      let best = 0;
      let maxDiff = 0;
      for (let s = 2; s < steps - 2; s++) {
        const x = Math.round(fromX + dx * s);
        const y = Math.round(fromY + dy * s);
        const x2 = Math.round(fromX + dx * (s + 1));
        const y2 = Math.round(fromY + dy * (s + 1));
        if (x < 1 || y < 1 || x >= tmp.width - 1 || y >= tmp.height - 1) continue;
        const diff = Math.abs(gray(x, y) - gray(x2, y2));
        if (diff > maxDiff) {
          maxDiff = diff;
          best = s / steps;
        }
      }
      return Math.max(0.02, Math.min(0.25, best || 0.06));
    }

    const tw = tmp.width, th = tmp.height;
    const tl = findEdge(0, 0, 1, 1, Math.min(tw, th) * 0.4);
    const tr = findEdge(tw - 1, 0, -1, 1, Math.min(tw, th) * 0.4);
    const br = findEdge(tw - 1, th - 1, -1, -1, Math.min(tw, th) * 0.4);
    const bl = findEdge(0, th - 1, 1, -1, Math.min(tw, th) * 0.4);

    corners = [
      { x: tl, y: tl },
      { x: 1 - tr, y: tr },
      { x: 1 - br, y: 1 - br },
      { x: bl, y: 1 - bl }
    ];
    draw();
  }

  // Perspective warp using bilinear-ish mesh transform on destination grid
  function applyPerspective() {
    return new Promise(resolve => {
      const { w, h } = getRotatedSize();
      const src = document.createElement('canvas');
      src.width = w;
      src.height = h;
      const sctx = src.getContext('2d');
      sctx.translate(w / 2, h / 2);
      sctx.rotate((rotation * Math.PI) / 180);
      sctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      const tl = { x: corners[0].x * w, y: corners[0].y * h };
      const tr = { x: corners[1].x * w, y: corners[1].y * h };
      const br = { x: corners[2].x * w, y: corners[2].y * h };
      const bl = { x: corners[3].x * w, y: corners[3].y * h };

      const dstW = Math.round(Math.max(dist(tl, tr), dist(bl, br)));
      const dstH = Math.round(Math.max(dist(tl, bl), dist(tr, br)));
      const outW = Math.max(200, Math.min(1600, dstW));
      const outH = Math.max(200, Math.min(2200, Math.round(outW * (dstH / dstW))));

      const out = document.createElement('canvas');
      out.width = outW;
      out.height = outH;
      const octx = out.getContext('2d');
      const srcData = sctx.getImageData(0, 0, w, h);
      const outData = octx.createImageData(outW, outH);

      for (let y = 0; y < outH; y++) {
        const v = y / (outH - 1);
        for (let x = 0; x < outW; x++) {
          const u = x / (outW - 1);
          const topX = tl.x + (tr.x - tl.x) * u;
          const topY = tl.y + (tr.y - tl.y) * u;
          const botX = bl.x + (br.x - bl.x) * u;
          const botY = bl.y + (br.y - bl.y) * u;
          const sx = topX + (botX - topX) * v;
          const sy = topY + (botY - topY) * v;
          const color = sampleBilinear(srcData, sx, sy);
          const i = (y * outW + x) * 4;
          outData.data[i] = color[0];
          outData.data[i + 1] = color[1];
          outData.data[i + 2] = color[2];
          outData.data[i + 3] = 255;
        }
      }
      octx.putImageData(outData, 0, 0);
      resolve(out.toDataURL('image/jpeg', 0.92));
    });
  }

  function sampleBilinear(imageData, x, y) {
    const w = imageData.width;
    const h = imageData.height;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
    if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return [255, 255, 255];
    const dx = x - x0, dy = y - y0;
    const i00 = (y0 * w + x0) * 4;
    const i10 = (y0 * w + x1) * 4;
    const i01 = (y1 * w + x0) * 4;
    const i11 = (y1 * w + x1) * 4;
    const d = imageData.data;
    const r = d[i00] * (1 - dx) * (1 - dy) + d[i10] * dx * (1 - dy) + d[i01] * (1 - dx) * dy + d[i11] * dx * dy;
    const g = d[i00 + 1] * (1 - dx) * (1 - dy) + d[i10 + 1] * dx * (1 - dy) + d[i01 + 1] * (1 - dx) * dy + d[i11 + 1] * dx * dy;
    const b = d[i00 + 2] * (1 - dx) * (1 - dy) + d[i10 + 2] * dx * (1 - dy) + d[i01 + 2] * (1 - dx) * dy + d[i11 + 2] * dx * dy;
    return [r, g, b];
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function resize() {
    draw();
  }

  return {
    init, load, draw, resetCorners, rotate, autoDetect, applyPerspective, resize,
    getCorners: () => corners,
    getSource: () => sourceDataUrl
  };
})();
