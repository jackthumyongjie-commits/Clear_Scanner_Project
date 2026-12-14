const ExportUtil = (() => {
  const PAGE_SIZES = {
    a4: { w: 210, h: 297, label: 'A4 (210 x 297 mm)' },
    letter: { w: 215.9, h: 279.4, label: 'Letter (8.5 x 11 in)' },
    legal: { w: 215.9, h: 355.6, label: 'Legal (8.5 x 14 in)' },
    a3: { w: 297, h: 420, label: 'A3 (297 x 420 mm)' }
  };

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function createPdf(pages, opts = {}) {
    const { jsPDF } = window.jspdf;
    const sizeKey = opts.pageSize || 'a4';
    const size = PAGE_SIZES[sizeKey] || PAGE_SIZES.a4;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [size.w, size.h] });

    for (let i = 0; i < pages.length; i++) {
      if (i > 0) pdf.addPage([size.w, size.h]);
      const img = await loadImage(pages[i]);
      const margin = 0;
      const pw = size.w - margin * 2;
      const ph = size.h - margin * 2;
      const ratio = Math.min(pw / img.width, ph / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      const x = (size.w - dw) / 2;
      const y = (size.h - dh) / 2;
      pdf.addImage(img, 'JPEG', x, y, dw, dh);
    }
    return pdf;
  }

  async function downloadPdf(pages, filename, pageSize) {
    const pdf = await createPdf(pages, { pageSize });
    const name = (filename || 'scan').replace(/[\\/:*?"<>|]/g, '_') + '.pdf';
    pdf.save(name);
    return name;
  }

  async function pdfBlob(pages, pageSize) {
    const pdf = await createPdf(pages, { pageSize });
    return pdf.output('blob');
  }

  async function downloadJpgs(pages, quality, selectedIndexes, baseName) {
    const q = (quality || 92) / 100;
    const idxs = selectedIndexes || pages.map((_, i) => i);
    for (let n = 0; n < idxs.length; n++) {
      const i = idxs[n];
      const img = await loadImage(pages[i]);
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      const dataUrl = c.toDataURL('image/jpeg', q);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${(baseName || 'page').replace(/[\\/:*?"<>|]/g, '_')}_page_${i + 1}.jpg`;
      a.click();
      await new Promise(r => setTimeout(r, 200));
    }
  }

  async function backupZip(state) {
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      folders: state.folders,
      documents: state.documents.map(d => ({
        id: d.id,
        name: d.name,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        folderId: d.folderId || null,
        pageCount: d.pages.length,
        ocrText: d.ocrText || {}
      }))
    }, null, 2));

    for (const doc of state.documents) {
      const folder = zip.folder('documents/' + doc.id);
      folder.file('meta.json', JSON.stringify({
        id: doc.id,
        name: doc.name,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        folderId: doc.folderId || null,
        filters: doc.filters || [],
        ocrText: doc.ocrText || {}
      }, null, 2));
      for (let i = 0; i < doc.pages.length; i++) {
        const b64 = doc.pages[i].split(',')[1];
        folder.file(`page_${String(i + 1).padStart(3, '0')}.jpg`, b64, { base64: true });
      }
    }

    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ClearScanner_Backup_${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
  }

  async function restoreZip(file, mode, state) {
    const zip = await JSZip.loadAsync(file);
    const manifestRaw = await zip.file('manifest.json').async('string');
    const manifest = JSON.parse(manifestRaw);
    const imported = [];

    for (const docMeta of manifest.documents) {
      const metaFile = zip.file(`documents/${docMeta.id}/meta.json`);
      const meta = metaFile ? JSON.parse(await metaFile.async('string')) : docMeta;
      const pages = [];
      for (let i = 1; i <= (docMeta.pageCount || 50); i++) {
        const f = zip.file(`documents/${docMeta.id}/page_${String(i).padStart(3, '0')}.jpg`);
        if (!f) break;
        const b64 = await f.async('base64');
        pages.push('data:image/jpeg;base64,' + b64);
      }
      if (!pages.length) continue;
      imported.push({
        id: Storage.uid(),
        name: meta.name || docMeta.name,
        createdAt: meta.createdAt || Date.now(),
        updatedAt: Date.now(),
        folderId: null,
        pages,
        filters: meta.filters || pages.map(() => 'photo'),
        ocrText: meta.ocrText || {}
      });
    }

    if (mode === 'replace') {
      state.documents = imported;
      state.folders = manifest.folders || [];
    } else {
      state.documents = state.documents.concat(imported);
      const existing = new Set(state.folders.map(f => f.name));
      (manifest.folders || []).forEach(f => {
        if (!existing.has(f.name)) state.folders.push({ id: Storage.uid(), name: f.name });
      });
    }
    return imported.length;
  }

  async function pdfToImages(file) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const images = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1.5 });
      const c = document.createElement('canvas');
      c.width = viewport.width;
      c.height = viewport.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
      images.push(c.toDataURL('image/jpeg', 0.92));
    }
    return images;
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  return {
    PAGE_SIZES, createPdf, downloadPdf, pdfBlob, downloadJpgs,
    backupZip, restoreZip, pdfToImages, fileToDataUrl, loadImage
  };
})();
