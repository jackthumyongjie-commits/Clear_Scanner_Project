const UI = (() => {
  function toast(message, ms = 2800) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${escapeHtml(message)}</span><button aria-label="Close">&times;</button>`;
    el.querySelector('button').onclick = () => el.remove();
    root.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    root.innerHTML = '';
  }

  function openModal(html, { size = '' } = {}) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal ${size}">${html}</div></div>`;
    root.querySelector('.modal-backdrop').addEventListener('click', e => {
      if (e.target.classList.contains('modal-backdrop')) closeModal();
    });
    return root.querySelector('.modal');
  }

  function promptRename(current, onSave) {
    openModal(`
      <div class="modal-header">
        <h3><span class="material-icons">edit</span> Rename Document</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>Name</label>
          <input type="text" id="rename-input" value="${escapeHtml(current)}" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" id="m-cancel">Cancel</button>
        <button class="btn-primary" id="m-save">Save</button>
      </div>
    `, { size: 'modal-sm' });
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-save').onclick = () => {
      const v = document.getElementById('rename-input').value.trim();
      if (v) onSave(v);
      closeModal();
    };
    document.getElementById('rename-input').focus();
  }

  function promptFolder(folders, onCreate) {
    openModal(`
      <div class="modal-header">
        <h3><span class="material-icons">create_new_folder</span> New Folder</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>Folder name</label>
          <input type="text" id="folder-input" placeholder="e.g. Work, Receipts" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" id="m-cancel">Cancel</button>
        <button class="btn-primary" id="m-save">Create</button>
      </div>
    `, { size: 'modal-sm' });
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-save').onclick = () => {
      const v = document.getElementById('folder-input').value.trim();
      if (v) onCreate(v);
      closeModal();
    };
  }

  function showPdfExport(doc, pageSize, onGenerate) {
    const sizes = ExportUtil.PAGE_SIZES;
    const options = Object.entries(sizes).map(([k, v]) =>
      `<option value="${k}" ${k === pageSize ? 'selected' : ''}>${v.label}</option>`
    ).join('');

    openModal(`
      <div class="modal-header">
        <h3><span class="material-icons" style="color:#d32f2f">picture_as_pdf</span> PDF Export</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body">
        <div class="form-row">
          <div class="form-group">
            <label>Filename</label>
            <input type="text" id="pdf-name" value="${escapeHtml(doc.name.replace(/:/g, '_'))}" />
          </div>
          <div class="form-group">
            <label>Page Size</label>
            <select id="pdf-size">${options}</select>
          </div>
          <button class="btn-primary" id="pdf-generate">Generate</button>
        </div>
        <div class="pdf-preview-box" id="pdf-preview">
          <img src="${doc.pages[0]}" alt="preview" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" id="pdf-email"><span class="material-icons" style="font-size:18px;vertical-align:middle">email</span> Email</button>
        <button class="btn-secondary" id="pdf-print"><span class="material-icons" style="font-size:18px;vertical-align:middle">print</span> Print</button>
        <button class="btn-outline-blue" id="pdf-share"><span class="material-icons" style="font-size:18px">share</span> Share</button>
        <button class="btn-success" id="pdf-download"><span class="material-icons" style="font-size:18px">download</span> Download PDF</button>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    const getOpts = () => ({
      name: document.getElementById('pdf-name').value.trim() || doc.name,
      pageSize: document.getElementById('pdf-size').value
    });

    document.getElementById('pdf-generate').onclick = () => onGenerate('preview', getOpts());
    document.getElementById('pdf-download').onclick = () => onGenerate('download', getOpts());
    document.getElementById('pdf-print').onclick = () => onGenerate('print', getOpts());
    document.getElementById('pdf-email').onclick = () => onGenerate('email', getOpts());
    document.getElementById('pdf-share').onclick = () => onGenerate('share', getOpts());
  }

  function showJpgExport(doc, onDownload) {
    const checks = doc.pages.map((_, i) =>
      `<label class="page-check"><input type="checkbox" checked value="${i}" /> Page ${i + 1}</label>`
    ).join('');

    openModal(`
      <div class="modal-header">
        <h3><span class="material-icons" style="color:#2e7d32">image</span> Export JPG</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body">
        <div class="range-row">
          <label>JPEG Quality: <strong id="jpg-q-label">92%</strong></label>
          <input type="range" id="jpg-quality" min="50" max="100" value="92" />
        </div>
        <div>
          <label style="font-size:.8rem;color:#757575">Select Pages</label>
          <div id="jpg-pages">${checks}</div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-outline-blue" id="jpg-share"><span class="material-icons" style="font-size:18px">share</span> Share</button>
        <button class="btn-secondary" id="jpg-email"><span class="material-icons" style="font-size:18px;vertical-align:middle">email</span> Email</button>
        <button class="btn-success" id="jpg-download"><span class="material-icons" style="font-size:18px">download</span> Download JPG(s)</button>
      </div>
    `, { size: 'modal-sm' });

    document.getElementById('m-close').onclick = closeModal;
    const q = document.getElementById('jpg-quality');
    q.oninput = () => { document.getElementById('jpg-q-label').textContent = q.value + '%'; };
    const selected = () => [...document.querySelectorAll('#jpg-pages input:checked')].map(el => +el.value);
    document.getElementById('jpg-download').onclick = () => onDownload('download', +q.value, selected());
    document.getElementById('jpg-share').onclick = () => onDownload('share', +q.value, selected());
    document.getElementById('jpg-email').onclick = () => onDownload('email', +q.value, selected());
  }

  function showOcr(doc, pageIndex, onRecognize, onSave) {
    const pageOpts = doc.pages.map((_, i) =>
      `<option value="${i}" ${i === pageIndex ? 'selected' : ''}>Page ${i + 1}</option>`
    ).join('');
    const existing = (doc.ocrText && doc.ocrText[pageIndex]) || '';

    openModal(`
      <div class="modal-header">
        <h3><span class="material-icons" style="color:#1976d2">text_fields</span> OCR Text Recognition</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body">
        <div class="form-row">
          <div class="form-group">
            <label>Page</label>
            <select id="ocr-page">${pageOpts}</select>
          </div>
          <div class="form-group">
            <label>Language</label>
            <select id="ocr-lang">
              <option value="eng">English</option>
              <option value="chi_sim">Chinese (Simplified)</option>
              <option value="chi_tra">Chinese (Traditional)</option>
              <option value="msa">Malay</option>
            </select>
          </div>
          <button class="btn-primary" id="ocr-run"><span class="material-icons" style="font-size:18px">play_arrow</span> Recognize</button>
          <button class="btn-secondary" id="ocr-all"><span class="material-icons" style="font-size:18px">layers</span> All</button>
        </div>
        <p style="font-size:.8rem;color:#757575;margin-bottom:8px">Select a page and click Recognize to extract text.</p>
        <div class="progress-wrap hidden" id="ocr-progress-wrap">
          <div class="progress-bar"><div class="progress-fill" id="ocr-progress" style="width:0%">0%</div></div>
          <div class="progress-label" id="ocr-status">recognizing text</div>
        </div>
        <div class="form-group">
          <textarea id="ocr-text" placeholder="Recognized text will appear here...">${escapeHtml(existing)}</textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" id="ocr-close">Close</button>
        <button class="btn-outline-blue" id="ocr-copy"><span class="material-icons" style="font-size:18px">content_copy</span> Copy Text</button>
        <button class="btn-success" id="ocr-save"><span class="material-icons" style="font-size:18px">save</span> Save Text</button>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('ocr-close').onclick = closeModal;
    document.getElementById('ocr-run').onclick = () => onRecognize(false);
    document.getElementById('ocr-all').onclick = () => onRecognize(true);
    document.getElementById('ocr-copy').onclick = async () => {
      const t = document.getElementById('ocr-text').value;
      await navigator.clipboard.writeText(t);
      toast('Text copied.');
    };
    document.getElementById('ocr-save').onclick = () => {
      onSave(document.getElementById('ocr-text').value, +document.getElementById('ocr-page').value);
    };
  }

  function showBackup(onBackup, onRestoreBrowse) {
    openModal(`
      <div class="modal-header">
        <h3><span class="material-icons">storage</span> Backup &amp; Restore</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body">
        <div class="backup-box">
          <h4><span class="material-icons" style="color:#1976d2">cloud_download</span> Create Backup</h4>
          <p>Export all documents, pages, folder hierarchy, and OCR text into a portable ZIP archive.</p>
          <button class="btn-primary" id="btn-do-backup"><span class="material-icons" style="font-size:18px">description</span> Download Backup (.zip)</button>
        </div>
        <div class="backup-box">
          <h4><span class="material-icons" style="color:#2e7d32">cloud_upload</span> Restore from Backup</h4>
          <p>Select a previously exported Clear Scanner backup ZIP file.</p>
          <div class="file-pick">
            <button class="browse" id="btn-browse-backup">Browse...</button>
            <span id="backup-file-label">No file selected.</span>
          </div>
          <div class="form-group" style="margin-bottom:12px">
            <select id="restore-mode">
              <option value="merge">Merge with existing documents</option>
              <option value="replace">Replace all documents</option>
            </select>
          </div>
          <button class="btn-success" id="btn-do-restore"><span class="material-icons" style="font-size:18px">restart_alt</span> Restore Backup</button>
        </div>
      </div>
    `, { size: 'modal-sm' });

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('btn-do-backup').onclick = onBackup;
    document.getElementById('btn-browse-backup').onclick = onRestoreBrowse;
  }

  function showAbout() {
    openModal(`
      <div class="modal-header">
        <h3><span class="material-icons">info</span> About Clear Scanner</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body">
        <p style="line-height:1.6;margin-bottom:12px">
          <strong>Clear Scanner</strong> is a browser-based document scanner.
          Capture or import pages, adjust corners, enhance with filters, run OCR, and export PDF/JPG.
        </p>
        <p style="color:#757575;font-size:.9rem">Version 1.0 · Data stored locally in your browser</p>
      </div>
      <div class="modal-footer">
        <button class="btn-primary" id="m-ok">OK</button>
      </div>
    `, { size: 'modal-sm' });
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-ok').onclick = closeModal;
  }

  function confirmDialog(message, onYes, confirmLabel = 'Delete') {
    openModal(`
      <div class="modal-header"><h3>Confirm</h3>
        <button class="icon-btn" id="m-close" style="color:#666"><span class="material-icons">close</span></button>
      </div>
      <div class="modal-body"><p>${escapeHtml(message)}</p></div>
      <div class="modal-footer">
        <button class="btn-secondary" id="m-cancel">Cancel</button>
        <button class="btn-primary" id="m-yes" style="background:#c43c2c">${escapeHtml(confirmLabel)}</button>
      </div>
    `, { size: 'modal-sm' });
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    document.getElementById('m-yes').onclick = () => { closeModal(); onYes(); };
  }

  return {
    toast, closeModal, openModal, promptRename, promptFolder,
    showPdfExport, showJpgExport, showOcr, showBackup, showAbout, confirmDialog, escapeHtml
  };
})();
