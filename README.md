# InvoXL — Smart Invoice Scanner, Lens & Builder

**InvoXL** is a Next.js + Material UI invoice extraction and billing assistant powered by **Tesseract.js**, **PDF.js**, an **offline Invoice Pattern & Spatial Layout Engine**, a **Google Lens-style interactive Tap-to-Fill overlay**, and optional **Gemini AI** extraction.

---

## Features

- **Multi-Engine Invoice Extraction**
  - **Pattern OCR (Offline):** Runs `tesseract.js` (with optional canvas grayscale/contrast enhancement and upscaling) plus a rule-based & spatial bounding-box parser to extract invoice numbers, dates, seller/customer names, 15-character Indian GSTINs (with OCR repair and automatic GST state lookup), `CGST`, `SGST`, `IGST`, `CESS`, `Sub Total`, `Grand Total`, and line items.
  - **OCR + AI:** Sends Tesseract/PDF extracted text and spatial lines to Gemini (`gemini-2.0-flash`) for structured JSON extraction, with automatic fallback to the local Pattern Engine if the API key is missing or AI is unavailable.
  - **AI Vision Lens:** Sends the invoice image (or rendered PDF page) directly to Gemini multimodal Vision alongside Tesseract bounding boxes for complex or skewed bills, with automatic pattern fallback.
- **Google Lens Interactive Viewer**
  - Displays word-level and line-level OCR/PDF bounding boxes directly over the uploaded invoice image.
  - Select any target field (`Invoice No`, `Date`, `GSTIN`, `Company`, `Customer`, `State`, `Sub Total`, `CGST`, `SGST`, `IGST`, `Total`) and click highlighted text on the invoice to populate it immediately, or click in Copy Mode to copy text.
  - Includes zoom controls, raw/spatial OCR line inspection, and multi-page PDF page switching.
- **Image & PDF Support**
  - Upload **JPG / PNG / WEBP** images (via browse, drag & drop, or `Ctrl+V` clipboard paste) or **PDF** files (`pdfjs-dist` extracts embedded text & coordinates from digital PDFs and automatically falls back to Tesseract OCR for scanned PDFs).
- **Create, Edit, Print & Download PDF Invoices**
  - Create invoices from scanned documents or manually without uploading an image.
  - Interactive **Line Items** builder with automatic `CGST + SGST` or `IGST` tax calculation.
  - Live **Print Preview**, **Download PDF** (`jspdf`), **Export JSON**, and **Export CSV** from the dashboard.
- **Invoice Dashboard**
  - Summary KPI cards (Total Invoices, Total Value, Total GST Collected, GST Registered count), search across invoice number/company/GSTIN/customer/state, filter by `All` / `Registered` / `Unregistered`, pagination, edit, preview, PDF download, and delete.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19
- **UI:** Material UI (`@mui/material` v7), Emotion, Formik + Yup
- **OCR & PDF:** `tesseract.js` v6, `pdfjs-dist`, `jspdf`
- **AI (Optional):** `@google/genai` (`gemini-2.0-flash`)
- **Database:** SQLite via Prisma ORM (`@prisma/client` v6)

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
DATABASE_URL="file:./dev.db"
# Optional: enables "OCR + AI" and "AI Vision Lens" modes
GOOGLE_GENAI_API_KEY="your-gemini-api-key"
```

> **Note:** If `GOOGLE_GENAI_API_KEY` is omitted, **Pattern OCR** works completely offline and AI modes automatically fall back to the local Invoice Pattern Engine.

### 3. Sync database & generate Prisma Client

```bash
npx prisma db push
npx prisma generate
```

### 4. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint (`next lint`) |

---

## Project Structure

```text
app/
├── page.js                         # Dashboard (KPIs & invoice table)
├── layout.js                       # Root layout & MUI theme provider
├── globals.css                     # Global & @media print invoice styles
├── invoice/
│   ├── create/page.js              # Scan / Create invoice page
│   └── edit/[id]/
│       ├── page.js                 # Server loader for edit page
│       └── InvoiceForm.js          # Edit invoice studio wrapper
└── api/
    ├── get_extracted_data/route.js # Pattern / OCR+AI / Vision AI extraction API
    ├── invoice/route.js            # GET (list/search/stats) & POST (create)
    ├── invoice/[id]/route.js       # GET, PUT, DELETE invoice by ID
    └── media/[...slug]/route.js    # Serves uploaded invoice images from public/media
components/
├── invoice-editor.js               # Unified Scan, Lens, Line Items & Invoice Form UI
├── invoice-preview-dialog.js       # Printable & PDF/JSON export invoice modal
├── invoice-table.js                # Dashboard KPIs, filters & table
├── lens-image-viewer.js            # Google Lens-style bounding-box overlay & OCR inspector
├── search-bar.js                   # Debounced URL search input
└── sidebar-layout.js               # AppBar & collapsible navigation drawer
hooks/
└── use-images-extraction.js        # Unified Image & PDF extraction hook
utils/
├── invoice-pattern-parser.js       # Regex, GSTIN state code, spatial & tax parser
├── tesseract-lens.js               # Canvas preprocessing & Tesseract.js v6 word/line OCR
├── pdf-extractor.js                # PDF.js page renderer, text/box extractor & OCR fallback
├── pdf-generator.js                # jsPDF A4 invoice PDF generator
└── helper.js                       # File/base64 conversion helpers
prisma/
└── schema.prisma                   # SQLite Invoices model
```
