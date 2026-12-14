const Filters = (() => {
  function apply(imageData, type) {
    const data = imageData.data;
    const w = imageData.width;
    const h = imageData.height;

    if (type === 'original' || type === 'photo') {
      return imageData;
    }

    if (type === 'document' || type === 'clear') {
      // Increase contrast + slight whitening for paper look
      for (let i = 0; i < data.length; i += 4) {
        let r = data[i], g = data[i + 1], b = data[i + 2];
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        let v = (gray - 128) * 1.45 + 140;
        v = Math.max(0, Math.min(255, v));
        if (type === 'clear') {
          // stronger bleach for "Clear"
          v = v > 160 ? 255 : Math.max(0, (v - 40) * 1.2);
        }
        data[i] = data[i + 1] = data[i + 2] = v;
      }
      return imageData;
    }

    if (type === 'color') {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = clamp((data[i] - 128) * 1.25 + 128);
        data[i + 1] = clamp((data[i + 1] - 128) * 1.25 + 128);
        data[i + 2] = clamp((data[i + 2] - 128) * 1.25 + 128);
      }
      return imageData;
    }

    if (type === 'bw') {
      // Adaptive-ish threshold B&W
      let sum = 0;
      const step = Math.max(1, Math.floor((w * h) / 5000));
      for (let i = 0; i < data.length; i += 4 * step) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const samples = Math.ceil(data.length / (4 * step));
      const thresh = (sum / samples) * 0.92;
      for (let i = 0; i < data.length; i += 4) {
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const v = gray > thresh ? 255 : 0;
        data[i] = data[i + 1] = data[i + 2] = v;
      }
      return imageData;
    }

    return imageData;
  }

  function clamp(v) {
    return Math.max(0, Math.min(255, v));
  }

  function processImage(img, type) {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    if (type !== 'original' && type !== 'photo') {
      const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
      apply(id, type);
      ctx.putImageData(id, 0, 0);
    }
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  function processDataUrl(dataUrl, type) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(processImage(img, type));
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  return { apply, processImage, processDataUrl };
})();
