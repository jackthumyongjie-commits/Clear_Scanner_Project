(() => {
  const state = Storage.load();
  let currentView = 'home';
  let currentDocId = null;
  let currentPage = 0;
  let listMode = 'grid';
  let folderFilter = null;
  let searchQuery = '';
  let showTrash = false;

  // Scan session
  let scanPages = []; // raw data URLs before crop/enhance
  let sessionPages = []; // after crop
  let sessionFilters = [];
  let sessionIdx = 0;
  let sessionEditDocId = null; // null = new doc
  let cameraStream = null;
  let facingMode = 'environment';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  function persist() {
    Storage.save(state);
  }

  function showView(name) {
    $$('.view').forEach(v => v.classList.remove('active'));
    const el = document.getElementById('view-' + name);
    if (el) el.classList.add('active');
    currentView = name;
    hideMenus();
  }

  function hideMenus() {
    $('#doc-more-menu')?.classList.add('hidden');
    $('#home-more-menu')?.classList.add('hidden');
  }

  function openDrawer(open) {
    $('#drawer').classList.toggle('open', open);
    $('#drawer-overlay').classList.toggle('hidden', !open);
  }

  /* ---------- HOME ---------- */
  function isInTrash(id) {
    return state.trash.some(d => d.id === id);
  }

  function restoreDocument(id) {
    const idx = state.trash.findIndex(d => d.id === id);
    if (idx < 0) return false;
    const [doc] = state.trash.splice(idx, 1);
    doc.updatedAt = Date.now();
    state.documents.unshift(doc);
    persist();
    return true;
  }

  function purgeDocument(id) {
    state.trash = state.trash.filter(d => d.id !== id);
    persist();
  }

  function updateHomeChrome() {
    const allBtn = $('#btn-all-docs');
    if (showTrash) {
      allBtn.innerHTML = '<span class="material-icons">delete</span> Trash';
      $('#toolbar-normal').classList.add('hidden');
      $('#toolbar-trash').classList.remove('hidden');
      $('.fab-stack')?.classList.add('hidden');
    } else {
      allBtn.innerHTML = '<span class="material-icons">home</span> All Documents';
      $('#toolbar-normal').classList.remove('hidden');
      $('#toolbar-trash').classList.add('hidden');
      $('.fab-stack')?.classList.remove('hidden');
    }
  }

  function renderHome() {
    showView('home');
    updateHomeChrome();
    const list = $('#doc-list');
    list.classList.toggle('list-mode', listMode === 'list');

    let docs = showTrash ? state.trash.slice() : state.documents.slice();
    if (!showTrash && folderFilter) {
      docs = docs.filter(d => d.folderId === folderFilter);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      docs = docs.filter(d => d.name.toLowerCase().includes(q));
    }

    const sort = $('#sort-select').value;
    docs.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'oldest') return a.createdAt - b.createdAt;
      return b.updatedAt - a.updatedAt;
    });

    if (!docs.length) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-mark"><span class="material-icons">${showTrash ? 'delete_outline' : 'document_scanner'}</span></div>
          <h2>${showTrash ? 'Trash is Empty' : 'Nothing scanned yet'}</h2>
          <p>${showTrash ? 'Documents you delete will appear here so you can restore them.' : 'Capture a page or import an image / PDF — Clear keeps everything on this device.'}</p>
          ${showTrash ? '' : `
          <div class="empty-actions">
            <button class="btn-primary" id="empty-scan"><span class="material-icons">photo_camera</span> Scan Document</button>
            <button class="btn-outline" id="empty-import"><span class="material-icons">input</span> Import File</button>
          </div>`}
        </div>`;
      $('#empty-scan')?.addEventListener('click', startCamera);
      $('#empty-import')?.addEventListener('click', () => $('#file-input').click());
      return;
    }

    list.innerHTML = docs.map(d => `
      <article class="doc-card ${showTrash ? 'in-trash' : ''}" data-id="${d.id}" role="button" tabindex="0" aria-label="Open ${UI.escapeHtml(d.name)}">
        <img class="thumb" src="${d.pages[0]}" alt="" draggable="false" />
        <span class="pg-badge">${d.pages.length} pg</span>
        ${showTrash ? '<span class="trash-badge">In Trash</span>' : ''}
        <div class="meta">
          <div class="meta-text">
            <strong class="truncate">${UI.escapeHtml(d.name)}</strong>
            <small>${Storage.formatDate(d.updatedAt || d.createdAt)}</small>
          </div>
          ${showTrash ? `
          <div class="trash-card-actions">
            <button class="btn-restore-icon" type="button" data-restore="${d.id}" title="Restore"><span class="material-icons">restore</span></button>
            <button class="btn-purge-icon" type="button" data-purge="${d.id}" title="Delete forever"><span class="material-icons">delete_forever</span></button>
          </div>` : `
          <button class="card-more" type="button" data-id="${d.id}" title="Open"><span class="material-icons">more_vert</span></button>`}
        </div>
      </article>
    `).join('');
  }

  /* ---------- DOCUMENT VIEW ---------- */
  function openDocument(id) {
    const doc = state.documents.find(d => d.id === id) || state.trash.find(d => d.id === id);
    if (!doc) return;
    currentDocId = id;
    currentPage = 0;
    showView('document');
    renderDocument();
  }

  function getCurrentDoc() {
    return state.documents.find(d => d.id === currentDocId)
      || state.trash.find(d => d.id === currentDocId);
  }

  function renderDocument() {
    const doc = getCurrentDoc();
    if (!doc) { renderHome(); return; }
    const trashed = isInTrash(doc.id);
    $('#doc-title').textContent = trashed ? `${doc.name} (Trash)` : doc.name;
    currentPage = Math.max(0, Math.min(currentPage, doc.pages.length - 1));
    $('#page-preview').src = doc.pages[currentPage];
    $('#page-badge').textContent = String(currentPage + 1);

    $('#doc-actions-normal').classList.toggle('hidden', trashed);
    $('#doc-actions-trash').classList.toggle('hidden', !trashed);
    $('#trash-banner').classList.toggle('hidden', !trashed);
    $('#page-actions-normal').classList.toggle('hidden', trashed);
    $('#doc-more-menu').classList.add('hidden');
  }

  /* ---------- CAMERA ---------- */
  async function startCamera(addToSession = false) {
    if (!addToSession) {
      scanPages = [];
      sessionEditDocId = null;
    }
    showView('camera');
    $('#capture-count').textContent = String(scanPages.length);
    renderCameraThumbs();
    try {
      if (cameraStream) cameraStream.getTracks().forEach(t => t.stop());
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
      const video = $('#camera-video');
      video.srcObject = cameraStream;
      await video.play();
    } catch (err) {
      UI.toast('Camera permission denied. You can still import files.');
      console.warn(err);
    }
  }

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(t => t.stop());
      cameraStream = null;
    }
    const video = $('#camera-video');
    if (video) video.srcObject = null;
  }

  function renderCameraThumbs() {
    $('#camera-thumbs').innerHTML = scanPages.map(p => `<img src="${p}" alt="" />`).join('');
  }

  function captureFrame() {
    const video = $('#camera-video');
    if (!video.videoWidth) {
      UI.toast('Camera not ready.');
      return;
    }
    const c = $('#camera-canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    scanPages.push(c.toDataURL('image/jpeg', 0.92));
    $('#capture-count').textContent = String(scanPages.length);
    renderCameraThumbs();
  }

  /* ---------- IMPORT ---------- */
  async function handleFiles(files, append = false) {
    const images = [];
    for (const file of files) {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        try {
          const pages = await ExportUtil.pdfToImages(file);
          images.push(...pages);
        } catch (e) {
          UI.toast('Failed to read PDF: ' + file.name);
        }
      } else if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|tiff?)$/i.test(file.name)) {
        images.push(await ExportUtil.fileToDataUrl(file));
      }
    }
    if (!images.length) {
      UI.toast('No supported images found.');
      return;
    }
    if (append && sessionPages.length) {
      sessionPages.push(...images);
      sessionFilters.push(...images.map(() => 'photo'));
      sessionIdx = sessionPages.length - images.length;
      enterCrop();
    } else if (append && currentDocId) {
      // add pages to existing doc via crop flow
      scanPages = images;
      sessionEditDocId = currentDocId;
      enterCropFromScan();
    } else {
      scanPages = images;
      sessionEditDocId = null;
      enterCropFromScan();
    }
  }

  /* ---------- CROP FLOW ---------- */
  function enterCropFromScan() {
    stopCamera();
    sessionPages = scanPages.slice();
    sessionFilters = sessionPages.map(() => 'photo');
    sessionIdx = 0;
    enterCrop();
  }

  async function enterCrop() {
    showView('crop');
    $('#crop-loading').classList.remove('hidden');
    renderCropThumbs();
    await CropTool.load(sessionPages[sessionIdx]);
    CropTool.autoDetect();
    $('#crop-loading').classList.add('hidden');
  }

  function renderCropThumbs() {
    $('#crop-thumbs').innerHTML = sessionPages.map((p, i) =>
      `<img src="${p}" class="${i === sessionIdx ? 'active' : ''}" data-i="${i}" alt="" />`
    ).join('');
    $$('#crop-thumbs img').forEach(img => {
      img.onclick = async () => {
        sessionIdx = +img.dataset.i;
        $('#crop-loading').classList.remove('hidden');
        await CropTool.load(sessionPages[sessionIdx]);
        $('#crop-loading').classList.add('hidden');
        renderCropThumbs();
      };
    });
  }

  async function applyCurrentCrop() {
    $('#crop-loading').classList.remove('hidden');
    const cropped = await CropTool.applyPerspective();
    sessionPages[sessionIdx] = cropped;
    $('#crop-loading').classList.add('hidden');
    UI.toast('Crop applied.');
    renderCropThumbs();
    await CropTool.load(sessionPages[sessionIdx]);
  }

  async function saveCropAndEnhance() {
    // Apply crop on current page if not already, then go enhance
    $('#crop-loading').classList.remove('hidden');
    try {
      sessionPages[sessionIdx] = await CropTool.applyPerspective();
    } catch (_) {}
    $('#crop-loading').classList.add('hidden');
    enterEnhance();
  }

  /* ---------- ENHANCE ---------- */
  function enterEnhance() {
    showView('enhance');
    renderEnhanceThumbs();
    setActiveFilter(sessionFilters[sessionIdx] || 'photo');
    drawEnhance();
  }

  function renderEnhanceThumbs() {
    $('#enhance-thumbs').innerHTML = sessionPages.map((p, i) =>
      `<img src="${p}" class="${i === sessionIdx ? 'active' : ''}" data-i="${i}" alt="" />`
    ).join('');
    $$('#enhance-thumbs img').forEach(img => {
      img.onclick = () => {
        sessionIdx = +img.dataset.i;
        setActiveFilter(sessionFilters[sessionIdx] || 'photo');
        drawEnhance();
        renderEnhanceThumbs();
      };
    });
  }

  function setActiveFilter(name) {
    sessionFilters[sessionIdx] = name;
    $$('#filter-row .filter-chip').forEach(b => {
      b.classList.toggle('active', b.dataset.filter === name);
    });
  }

  async function drawEnhance() {
    const canvas = $('#enhance-canvas');
    const img = await ExportUtil.loadImage(sessionPages[sessionIdx]);
    const filter = sessionFilters[sessionIdx] || 'photo';
    const filtered = await Filters.processDataUrl(sessionPages[sessionIdx], filter);
    const fimg = await ExportUtil.loadImage(filtered);
    const stage = canvas.parentElement;
    const maxW = stage.clientWidth - 16;
    const maxH = stage.clientHeight - 16;
    const scale = Math.min(maxW / fimg.width, maxH / fimg.height, 1);
    canvas.width = Math.round(fimg.width * scale);
    canvas.height = Math.round(fimg.height * scale);
    canvas.getContext('2d').drawImage(fimg, 0, 0, canvas.width, canvas.height);
  }

  let patchPage = null; // { docId, page }

  async function finalizeSession() {
    const finalPages = [];
    for (let i = 0; i < sessionPages.length; i++) {
      finalPages.push(await Filters.processDataUrl(sessionPages[i], sessionFilters[i] || 'photo'));
    }

    if (patchPage) {
      const { docId, page } = patchPage;
      patchPage = null;
      const doc = state.documents.find(d => d.id === docId);
      if (doc) {
        doc.pages[page] = finalPages[0];
        if (!doc.filters) doc.filters = doc.pages.map(() => 'photo');
        doc.filters[page] = sessionFilters[0];
        doc.updatedAt = Date.now();
        persist();
        UI.toast('Page updated.');
        currentPage = page;
        openDocument(docId);
      }
      return;
    }

    if (sessionEditDocId) {
      const doc = state.documents.find(d => d.id === sessionEditDocId);
      if (doc) {
        doc.pages.push(...finalPages);
        doc.filters = (doc.filters || []).concat(sessionFilters);
        doc.updatedAt = Date.now();
        persist();
        UI.toast('Pages added.');
        openDocument(doc.id);
        return;
      }
    }

    const doc = {
      id: Storage.uid(),
      name: Storage.formatDocName(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      folderId: folderFilter,
      pages: finalPages,
      filters: sessionFilters.slice(),
      ocrText: {}
    };
    state.documents.unshift(doc);
    persist();
    UI.toast('Document saved.');
    openDocument(doc.id);
  }

  /* ---------- OCR ---------- */
  function openOcr() {
    const doc = getCurrentDoc();
    if (!doc) return;
    UI.showOcr(doc, currentPage, async (all) => {
      const lang = $('#ocr-lang').value;
      const wrap = $('#ocr-progress-wrap');
      const fill = $('#ocr-progress');
      const status = $('#ocr-status');
      wrap.classList.remove('hidden');

      const indices = all ? doc.pages.map((_, i) => i) : [+$('#ocr-page').value];
      let combined = '';

      for (let n = 0; n < indices.length; n++) {
        const idx = indices[n];
        status.textContent = `recognizing text (page ${idx + 1})`;
        try {
          const result = await Tesseract.recognize(doc.pages[idx], lang, {
            logger: m => {
              if (m.status === 'recognizing text' && m.progress != null) {
                const pct = Math.round(((n + m.progress) / indices.length) * 100);
                fill.style.width = pct + '%';
                fill.textContent = pct + '%';
              }
            }
          });
          const text = result.data.text || '';
          doc.ocrText = doc.ocrText || {};
          doc.ocrText[idx] = text;
          combined += (combined ? '\n\n--- Page ' + (idx + 1) + ' ---\n\n' : '') + text;
        } catch (e) {
          UI.toast('OCR failed on page ' + (idx + 1));
        }
      }
      fill.style.width = '100%';
      fill.textContent = '100%';
      status.textContent = 'OCR completed and saved.';
      $('#ocr-text').value = all ? combined : (doc.ocrText[indices[0]] || '');
      persist();
    }, (text, pageIdx) => {
      const d = getCurrentDoc();
      if (!d) return;
      d.ocrText = d.ocrText || {};
      d.ocrText[pageIdx] = text;
      d.updatedAt = Date.now();
      persist();
      UI.toast('OCR text saved.');
    });
  }

  /* ---------- PDF / JPG ---------- */
  function openPdfExport() {
    const doc = getCurrentDoc();
    if (!doc) return;
    UI.showPdfExport(doc, state.settings.pageSize || 'a4', async (action, opts) => {
      state.settings.pageSize = opts.pageSize;
      persist();
      try {
        if (action === 'download' || action === 'preview') {
          await ExportUtil.downloadPdf(doc.pages, opts.name, opts.pageSize);
          UI.toast('PDF downloaded.');
        } else if (action === 'print') {
          const blob = await ExportUtil.pdfBlob(doc.pages, opts.pageSize);
          const url = URL.createObjectURL(blob);
          const w = window.open(url);
          if (w) setTimeout(() => w.print(), 500);
        } else if (action === 'email') {
          const blob = await ExportUtil.pdfBlob(doc.pages, opts.pageSize);
          if (navigator.share && navigator.canShare) {
            const file = new File([blob], opts.name + '.pdf', { type: 'application/pdf' });
            try {
              await navigator.share({ files: [file], title: opts.name });
              return;
            } catch (_) {}
          }
          window.location.href = `mailto:?subject=${encodeURIComponent(opts.name)}&body=${encodeURIComponent('Please find the scanned document attached (download from Clear Scanner).')}`;
          UI.toast('Opening email client…');
        } else if (action === 'share') {
          const blob = await ExportUtil.pdfBlob(doc.pages, opts.pageSize);
          const file = new File([blob], opts.name + '.pdf', { type: 'application/pdf' });
          if (navigator.share) {
            await navigator.share({ files: [file], title: opts.name });
          } else {
            await ExportUtil.downloadPdf(doc.pages, opts.name, opts.pageSize);
            UI.toast('Share not supported; PDF downloaded.');
          }
        }
      } catch (e) {
        console.error(e);
        UI.toast('PDF export failed.');
      }
    });
  }

  function openJpgExport() {
    const doc = getCurrentDoc();
    if (!doc) return;
    UI.showJpgExport(doc, async (action, quality, selected) => {
      if (!selected.length) {
        UI.toast('Select at least one page.');
        return;
      }
      await ExportUtil.downloadJpgs(doc.pages, quality, selected, doc.name.replace(/:/g, '_'));
      UI.toast('JPG export started.');
      if (action === 'email') {
        window.location.href = `mailto:?subject=${encodeURIComponent(doc.name)}`;
      }
    });
  }

  /* ---------- BACKUP ---------- */
  function openBackup() {
    UI.showBackup(
      async () => {
        await ExportUtil.backupZip(state);
        UI.toast('Backup downloaded.');
      },
      () => $('#backup-input').click()
    );
  }

  /* ---------- EVENTS ---------- */
  function bindEvents() {
    // Document cards — event delegation
    $('#doc-list').addEventListener('click', e => {
      const restoreBtn = e.target.closest('[data-restore]');
      if (restoreBtn) {
        e.stopPropagation();
        const id = restoreBtn.dataset.restore;
        if (restoreDocument(id)) {
          UI.toast('Document restored.');
          showTrash = false;
          openDocument(id);
        }
        return;
      }
      const purgeBtn = e.target.closest('[data-purge]');
      if (purgeBtn) {
        e.stopPropagation();
        const id = purgeBtn.dataset.purge;
        UI.confirmDialog('Permanently delete this document? This cannot be undone.', () => {
          purgeDocument(id);
          UI.toast('Deleted forever.');
          renderHome();
        }, 'Delete Forever');
        return;
      }
      const more = e.target.closest('.card-more');
      if (more) {
        e.stopPropagation();
        const id = more.dataset.id;
        if (id) openDocument(id);
        return;
      }
      const card = e.target.closest('.doc-card');
      if (!card) return;
      e.preventDefault();
      openDocument(card.dataset.id);
    });
    $('#doc-list').addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.doc-card');
      if (!card) return;
      e.preventDefault();
      openDocument(card.dataset.id);
    });

    // Home
    $('#btn-menu').onclick = () => openDrawer(true);
    $('#drawer-overlay').onclick = () => openDrawer(false);
    $('#btn-search').onclick = () => {
      $('#search-bar').classList.toggle('hidden');
      $('#search-input').focus();
    };
    $('#btn-search-close').onclick = () => {
      $('#search-bar').classList.add('hidden');
      searchQuery = '';
      $('#search-input').value = '';
      renderHome();
    };
    $('#search-input').oninput = e => {
      searchQuery = e.target.value;
      renderHome();
    };
    $('#btn-view-toggle').onclick = () => {
      listMode = listMode === 'grid' ? 'list' : 'grid';
      $('#btn-view-toggle .material-icons').textContent = listMode === 'grid' ? 'view_list' : 'grid_view';
      renderHome();
    };
    $('#btn-home-more').onclick = e => {
      e.stopPropagation();
      $('#home-more-menu').classList.toggle('hidden');
    };
    $$('#home-more-menu button').forEach(b => {
      b.onclick = () => {
        hideMenus();
        const a = b.dataset.home;
        if (a === 'backup') openBackup();
        if (a === 'settings') UI.toast('Settings: data is stored locally in this browser.');
        if (a === 'select') UI.toast('Long-press or use document menus to manage items.');
      };
    });
    $('#sort-select').onchange = renderHome;
    $('#btn-all-docs').onclick = () => {
      folderFilter = null;
      showTrash = false;
      renderHome();
    };
    $('#btn-empty-trash').onclick = () => {
      if (!state.trash.length) {
        UI.toast('Trash is already empty.');
        return;
      }
      UI.confirmDialog(`Permanently delete all ${state.trash.length} item(s) in Trash? This cannot be undone.`, () => {
        state.trash = [];
        persist();
        UI.toast('Trash emptied.');
        renderHome();
      }, 'Empty Trash');
    };
    $('#btn-folders').onclick = () => {
      if (!state.folders.length) {
        UI.toast('No folders yet. Create one with + Folder.');
        return;
      }
      const names = state.folders.map(f => f.name).join(', ');
      UI.toast('Folders: ' + names);
    };
    $('#btn-add-folder').onclick = () => {
      UI.promptFolder(state.folders, name => {
        state.folders.push({ id: Storage.uid(), name });
        persist();
        UI.toast('Folder created.');
      });
    };
    $('#fab-camera').onclick = () => startCamera(false);
    $('#fab-gallery').onclick = () => $('#file-input').click();
    $('#file-input').onchange = async e => {
      const files = [...e.target.files];
      e.target.value = '';
      if (files.length) await handleFiles(files, currentView === 'document' || currentView === 'crop' || currentView === 'enhance');
    };
    $('#backup-input').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const label = $('#backup-file-label');
      if (label) label.textContent = file.name;
      const mode = $('#restore-mode')?.value || 'merge';
      try {
        const n = await ExportUtil.restoreZip(file, mode, state);
        persist();
        UI.closeModal();
        UI.toast(`Restored ${n} document(s).`);
        renderHome();
      } catch (err) {
        console.error(err);
        UI.toast('Restore failed. Invalid backup file.');
      }
    };

    // Drawer
    $$('#drawer [data-nav]').forEach(btn => {
      btn.onclick = () => {
        openDrawer(false);
        const nav = btn.dataset.nav;
        if (nav === 'all') { showTrash = false; folderFilter = null; renderHome(); }
        if (nav === 'folders') $('#btn-folders').click();
        if (nav === 'trash') { showTrash = true; renderHome(); }
        if (nav === 'backup') openBackup();
        if (nav === 'settings') UI.toast('All data stays in localStorage on this device.');
        if (nav === 'about') UI.showAbout();
      };
    });

    // Camera
    $('#btn-camera-cancel').onclick = () => { stopCamera(); renderHome(); };
    $('#btn-shutter').onclick = captureFrame;
    $('#btn-camera-gallery').onclick = () => $('#file-input').click();
    $('#btn-camera-next').onclick = () => {
      if (!scanPages.length) {
        UI.toast('Capture at least one page.');
        return;
      }
      enterCropFromScan();
    };
    $('#btn-switch-camera').onclick = async () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      await startCamera(true);
    };

    // Crop
    CropTool.init($('#crop-canvas'), $('#magnifier'));
    $('#btn-crop-cancel').onclick = () => {
      if (sessionEditDocId) openDocument(sessionEditDocId);
      else renderHome();
    };
    $('#btn-crop-save').onclick = saveCropAndEnhance;
    $('#btn-rotate-l').onclick = () => CropTool.rotate('l');
    $('#btn-rotate-r').onclick = () => CropTool.rotate('r');
    $('#btn-apply-crop').onclick = applyCurrentCrop;
    $('#btn-auto-detect').onclick = () => { CropTool.autoDetect(); UI.toast('Auto detect applied.'); };
    $('#btn-crop-reset').onclick = () => { CropTool.resetCorners(); CropTool.draw(); };
    $('#btn-crop-add-camera').onclick = () => startCamera(true);
    $('#btn-crop-add-import').onclick = () => $('#file-input').click();
    window.addEventListener('resize', () => {
      if (currentView === 'crop') CropTool.resize();
      if (currentView === 'enhance') drawEnhance();
    });

    // Enhance
    $('#btn-enhance-cancel').onclick = () => enterCrop();
    $('#btn-enhance-save').onclick = finalizeSession;
    $('#btn-enhance-done').onclick = finalizeSession;
    $('#btn-enhance-crop').onclick = enterCrop;
    $('#btn-enhance-rot-l').onclick = async () => {
      sessionPages[sessionIdx] = await rotateDataUrl(sessionPages[sessionIdx], -90);
      drawEnhance();
      renderEnhanceThumbs();
    };
    $('#btn-enhance-rot-r').onclick = async () => {
      sessionPages[sessionIdx] = await rotateDataUrl(sessionPages[sessionIdx], 90);
      drawEnhance();
      renderEnhanceThumbs();
    };
    $$('#filter-row .filter-chip').forEach(chip => {
      chip.onclick = () => {
        setActiveFilter(chip.dataset.filter);
        drawEnhance();
      };
    });
    $('#btn-enhance-add-camera').onclick = () => startCamera(true);
    $('#btn-enhance-add-import').onclick = () => $('#file-input').click();

    // Document
    $('#btn-doc-back').onclick = () => {
      if (isInTrash(currentDocId)) showTrash = true;
      renderHome();
    };
    $('#btn-doc-restore').onclick = () => {
      const id = currentDocId;
      if (!restoreDocument(id)) return;
      showTrash = false;
      UI.toast('Document restored.');
      openDocument(id);
    };
    $('#btn-doc-purge').onclick = () => {
      UI.confirmDialog('Permanently delete this document? This cannot be undone.', () => {
        purgeDocument(currentDocId);
        currentDocId = null;
        showTrash = true;
        UI.toast('Deleted forever.');
        renderHome();
      }, 'Delete Forever');
    };
    $('#btn-doc-rename').onclick = () => {
      const doc = getCurrentDoc();
      if (!doc) return;
      UI.promptRename(doc.name, name => {
        doc.name = name;
        doc.updatedAt = Date.now();
        persist();
        renderDocument();
        UI.toast('Renamed.');
      });
    };
    $('#btn-doc-ocr').onclick = openOcr;
    $('#btn-doc-pdf').onclick = openPdfExport;
    $('#btn-doc-more').onclick = e => {
      e.stopPropagation();
      $('#doc-more-menu').classList.toggle('hidden');
    };
    $$('#doc-more-menu button').forEach(btn => {
      btn.onclick = () => {
        hideMenus();
        const a = btn.dataset.action;
        const doc = getCurrentDoc();
        if (!doc) return;
        if (a === 'add-camera') { sessionEditDocId = doc.id; scanPages = []; startCamera(true); }
        if (a === 'add-import') { sessionEditDocId = doc.id; $('#file-input').click(); }
        if (a === 'export-jpg') openJpgExport();
        if (a === 'split') {
          if (doc.pages.length < 2) { UI.toast('Need 2+ pages to split.'); return; }
          const rest = doc.pages.slice(1);
          doc.pages = [doc.pages[0]];
          doc.filters = [(doc.filters || [])[0] || 'photo'];
          const neu = {
            id: Storage.uid(),
            name: doc.name + ' (split)',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            folderId: doc.folderId,
            pages: rest,
            filters: rest.map(() => 'photo'),
            ocrText: {}
          };
          state.documents.unshift(neu);
          persist();
          UI.toast('Pages split into new document.');
          renderDocument();
        }
        if (a === 'move-folder') {
          if (!state.folders.length) {
            UI.promptFolder(state.folders, name => {
              const f = { id: Storage.uid(), name };
              state.folders.push(f);
              doc.folderId = f.id;
              persist();
              UI.toast('Moved to ' + name);
            });
          } else {
            const f = state.folders[0];
            doc.folderId = f.id;
            persist();
            UI.toast('Moved to ' + f.name);
          }
        }
        if (a === 'email') {
          window.location.href = `mailto:?subject=${encodeURIComponent(doc.name)}`;
        }
        if (a === 'print') {
          ExportUtil.pdfBlob(doc.pages, state.settings.pageSize || 'a4').then(blob => {
            const url = URL.createObjectURL(blob);
            const w = window.open(url);
            if (w) setTimeout(() => w.print(), 500);
          });
        }
        if (a === 'delete') {
          if (isInTrash(doc.id)) {
            UI.confirmDialog('Permanently delete this document? This cannot be undone.', () => {
              purgeDocument(doc.id);
              showTrash = true;
              UI.toast('Deleted forever.');
              renderHome();
            }, 'Delete Forever');
            return;
          }
          UI.confirmDialog('Move this document to Trash?', () => {
            state.trash.unshift(doc);
            state.documents = state.documents.filter(d => d.id !== doc.id);
            persist();
            UI.toast('Moved to Trash. You can restore it later.');
            showTrash = false;
            renderHome();
          }, 'Move to Trash');
        }
      };
    });
    $('#btn-page-prev').onclick = () => {
      const doc = getCurrentDoc();
      if (!doc) return;
      currentPage = (currentPage - 1 + doc.pages.length) % doc.pages.length;
      renderDocument();
    };
    $('#btn-page-next').onclick = () => {
      const doc = getCurrentDoc();
      if (!doc) return;
      currentPage = (currentPage + 1) % doc.pages.length;
      renderDocument();
    };
    $('#btn-page-enhance').onclick = async () => {
      const doc = getCurrentDoc();
      if (!doc || isInTrash(doc.id)) {
        UI.toast('Restore the document before editing.');
        return;
      }
      sessionEditDocId = null;
      sessionPages = [doc.pages[currentPage]];
      sessionFilters = [(doc.filters && doc.filters[currentPage]) || 'photo'];
      sessionIdx = 0;
      patchPage = { docId: doc.id, page: currentPage };
      enterEnhance();
    };
    $('#btn-page-delete').onclick = () => {
      const doc = getCurrentDoc();
      if (!doc || isInTrash(doc.id)) {
        UI.toast('Restore the document before editing.');
        return;
      }
      if (doc.pages.length <= 1) {
        UI.confirmDialog('Delete the only page (and document)?', () => {
          state.trash.unshift(doc);
          state.documents = state.documents.filter(d => d.id !== doc.id);
          persist();
          renderHome();
        });
        return;
      }
      doc.pages.splice(currentPage, 1);
      if (doc.filters) doc.filters.splice(currentPage, 1);
      doc.updatedAt = Date.now();
      currentPage = Math.min(currentPage, doc.pages.length - 1);
      persist();
      renderDocument();
      UI.toast('Page deleted.');
    };

    document.addEventListener('click', () => hideMenus());
  }

  async function rotateDataUrl(dataUrl, deg) {
    const img = await ExportUtil.loadImage(dataUrl);
    const c = document.createElement('canvas');
    if (Math.abs(deg) % 180 === 90) {
      c.width = img.height;
      c.height = img.width;
    } else {
      c.width = img.width;
      c.height = img.height;
    }
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    return c.toDataURL('image/jpeg', 0.92);
  }

  // boot
  bindEvents();
  renderHome();
})();
