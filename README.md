# Clear Scanner - Document Scanner

Browser-based document scanner. Capture or import pages, crop corners, enhance with filters, run OCR, and export PDF / JPG. Everything stays on the device - no API key and no backend database.

## Quick start (XAMPP)

1. Place the project under your XAMPP `htdocs` folder, for example:

   `C:\xampp\htdocs\project\Clear_Scanner_Project`

2. Start **Apache** in XAMPP
3. Open: http://localhost/ClearScanner/
4. Tap **Scan Document** (camera) or **Import File** (image / PDF)
5. Adjust corners -> pick a filter -> **Save**

No MySQL, no config file, and no API key required.

## Screenshots

| Home (empty state) |
|:---:|
| ![Clear Scanner home](docs/screenshots/01-home.jpg) |

## Features

- Camera scan with multi-page capture
- Import images and PDF pages
- 4-corner crop with auto-detect, rotate, and perspective correction
- Enhance filters: Original / Photo / Document / Clear / Color / Black & White
- Document library with search, sort, and folders
- On-device OCR (Tesseract.js)
- Export PDF (page size options) and JPG
- Backup & Restore as ZIP
- Trash with **Restore** / **Delete Forever**
- Glass-style UI
- Local-only storage (`localStorage`)

## Folder structure

```
Clear_Scanner_Project/
├── index.html                 Main single-page app
├── .htaccess                  Apache index + no directory listing
├── LICENSE                    MIT License
├── README.md
├── css/
│   └── styles.css             Theme + glass UI
├── docs/
│   └── screenshots/           README images
└── js/
    ├── app.js                 Screens, events, trash / restore
    ├── storage.js             localStorage load / save
    ├── crop.js                Corner crop + perspective
    ├── filters.js             Image filters
    ├── export.js              PDF / JPG / ZIP backup
    └── ui.js                  Modals, toast, dialogs
```

Runtime CDN libraries: jsPDF, JSZip, Tesseract.js, PDF.js, Material Icons, Google Fonts.

## 1. XAMPP setup

1. Copy this folder into `htdocs`
2. Start **Apache**
3. Open http://localhost/ClearScanner/
4. Allow camera access when the browser asks (`localhost` or HTTPS is required for camera)

Optional Windows junction for a shorter local URL:

```bat
mklink /J C:\xampp\htdocs\ClearScanner C:\xampp\htdocs\project\Clear_Scanner_Project
```

Then open: http://localhost/ClearScanner/

## 2. Scan flow

1. **Home** -> **Scan Document** or **Import File**
2. **Adjust Document Corners** - drag handles, Auto Detect, Rotate, Apply Crop
3. **Enhance & Filter** - choose a filter, then **Save** / **Done**
4. Open a document to rename, run OCR, export PDF / JPG, or add pages
5. Delete moves items to **Trash**; restore them from Trash when needed

Tips:

- **Save** / **Restore** = confirm or recover
- **Delete Forever** / **Empty Trash** = permanent removal
- Normal delete only moves items into Trash

## 3. OCR

1. Open a document -> tap the text (**A**) button
2. Select page and language -> **Recognize**
3. **Copy Text** or **Save Text**

OCR runs in the browser. The first run may download language data and take longer.

## 4. Backup & Restore

1. Open the menu -> **Backup & Restore**
2. **Download Backup (.zip)** exports documents, pages, folders, and OCR text
3. To restore: choose a ZIP -> Merge or Replace -> **Restore Backup**

## 5. Deploy to shared hosting (cPanel / Apache)

1. Upload the **contents** of this folder so `index.html` is at the folder root
2. Example public path:

   `https://example.com/Clear_Scanner_Project/`

3. Required files on the server:

   - `index.html`
   - `css/`
   - `js/`
   - `.htaccess` (recommended on Apache)

4. **403 Forbidden** usually means there is no `index.html` in that folder root
5. Disk quota errors mean the hosting account is full - free space or upload files individually

Typical permissions: folders `755`, files `644`.

Camera on a public site needs HTTPS. Import, OCR, and export work without a camera.

## 6. Tech notes

- Pure front-end SPA (HTML / CSS / JavaScript)
- No PHP, no Node build step, no database
- Persistence: browser `localStorage`
- Clearing site data removes saved scans (use Backup first)

## System flow

1. User opens the app
2. Captures or imports page images
3. Crops and enhances pages
4. Saves a multi-page document locally
5. Optionally runs OCR and exports PDF / JPG
6. Can back up to ZIP, or recover items via Trash -> Restore

## Privacy notes

- Scans stay on the device unless the user exports or shares them
- No cloud account and no API key
- Host only static files
- Anyone with the public URL can use the app in **their** browser (their own local storage)

## License

This project is licensed under the [MIT License](LICENSE).