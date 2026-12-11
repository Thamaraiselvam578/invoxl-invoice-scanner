"use client";

import { extractInvoiceWithPatterns } from './invoice-pattern-parser';
import { runTesseractLensOCR } from './tesseract-lens';

/**
 * Render a PDF page onto an HTML5 canvas and extract text items + normalized Google Lens boxes.
 */
async function processPdfPage(pdfjsLib, pdf, pageNumber, onProgress) {
    const page = await pdf.getPage(pageNumber);
    const scale = 2.0;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    const pageDataUrl = canvas.toDataURL('image/png');

    const textContent = await page.getTextContent();
    const rawItems = (textContent?.items || []).filter((it) => it.str && it.str.trim());

    const words = [];
    const lineBuckets = [];

    for (const item of rawItems) {
        // Transform PDF coordinates (bottom-left) into viewport pixels (top-left)
        const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
        const fontHeight = Math.max(8, Math.hypot(tx[2], tx[3]) || (item.height * scale) || 12);
        const x0 = Math.max(0, tx[4]);
        const y1 = Math.min(canvas.height, tx[5]);
        const y0 = Math.max(0, y1 - fontHeight);
        const widthPx = Math.max(4, (item.width || 0) * scale);
        const x1 = Math.min(canvas.width, x0 + widthPx);

        const textStr = item.str.trim();
        const normBox = {
            xPct: (x0 / canvas.width) * 100,
            yPct: (y0 / canvas.height) * 100,
            wPct: ((x1 - x0) / canvas.width) * 100,
            hPct: ((y1 - y0) / canvas.height) * 100,
        };

        words.push({
            id: `pdf-p${pageNumber}-w-${words.length}`,
            text: textStr,
            confidence: 99,
            bbox: { x0, y0, x1, y1 },
            normBox,
        });

        // Bucket into horizontal visual lines
        const yMid = (y0 + y1) / 2;
        const tolerance = Math.max(6, fontHeight * 0.6);
        const bucket = lineBuckets.find((b) => Math.abs(b.yMid - yMid) <= tolerance);
        if (bucket) {
            bucket.items.push({ text: textStr, x0, y0, x1, y1 });
            bucket.yMid = bucket.items.reduce((a, b) => a + (b.y0 + b.y1) / 2, 0) / bucket.items.length;
        } else {
            lineBuckets.push({ yMid, items: [{ text: textStr, x0, y0, x1, y1 }] });
        }
    }

    lineBuckets.sort((a, b) => a.yMid - b.yMid);
    const lines = lineBuckets.map((bucket, idx) => {
        bucket.items.sort((a, b) => a.x0 - b.x0);
        const x0 = Math.min(...bucket.items.map((i) => i.x0));
        const y0 = Math.min(...bucket.items.map((i) => i.y0));
        const x1 = Math.max(...bucket.items.map((i) => i.x1));
        const y1 = Math.max(...bucket.items.map((i) => i.y1));
        const joined = bucket.items.map((i) => i.text).join(' ');
        return {
            id: `pdf-p${pageNumber}-l-${idx}`,
            text: joined,
            confidence: 99,
            bbox: { x0, y0, x1, y1 },
            normBox: {
                xPct: (x0 / canvas.width) * 100,
                yPct: (y0 / canvas.height) * 100,
                wPct: ((x1 - x0) / canvas.width) * 100,
                hPct: ((y1 - y0) / canvas.height) * 100,
            },
        };
    });

    // If PDF page is a scanned image with virtually no embedded text, fall back to Tesseract OCR!
    const embeddedText = lines.map((l) => l.text).join('\n').trim();
    if (embeddedText.length < 15) {
        const ocrRes = await runTesseractLensOCR(pageDataUrl, {
            enhance: true,
            onProgress: (pct, status) => onProgress?.(pct, `Page ${pageNumber} OCR: ${status}`),
        });
        return {
            pageNumber,
            dataUrl: pageDataUrl,
            text: ocrRes.text,
            lines: ocrRes.lines,
            words: ocrRes.words,
            confidence: ocrRes.confidence,
            usedTesseract: true,
            width: canvas.width,
            height: canvas.height,
        };
    }

    return {
        pageNumber,
        dataUrl: pageDataUrl,
        text: embeddedText,
        lines,
        words,
        confidence: 99,
        usedTesseract: false,
        width: canvas.width,
        height: canvas.height,
    };
}

/**
 * Extract text, Google Lens bounding boxes, and rendered page preview(s) from a PDF File.
 */
export async function runPdfLensExtraction(pdfFile, { onProgress, maxPages = 5 } = {}) {
    onProgress?.(8, 'Loading PDF engine...');
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

    const buffer = await pdfFile.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;

    const totalPages = Math.min(pdf.numPages || 1, maxPages);
    const pages = [];

    for (let p = 1; p <= totalPages; p++) {
        onProgress?.(15 + Math.round(((p - 1) / totalPages) * 60), `Reading PDF page ${p} of ${totalPages}...`);
        const pageRes = await processPdfPage(pdfjsLib, pdf, p, onProgress);
        pages.push(pageRes);
    }

    const firstPage = pages[0];
    const combinedText = pages.map((p) => p.text).filter(Boolean).join('\n');
    const allLinesForParser = pages.flatMap((p) => p.lines);
    const patternResult = extractInvoiceWithPatterns(combinedText, allLinesForParser);

    const avgConfidence = Math.round(
        pages.reduce((acc, p) => acc + (p.confidence || 0), 0) / Math.max(1, pages.length)
    );

    return {
        text: combinedText,
        confidence: avgConfidence,
        lines: firstPage?.lines || [],
        words: firstPage?.words || [],
        pages,
        totalPdfPages: pdf.numPages || 1,
        previewDataUrl: firstPage?.dataUrl || '',
        usedTesseract: pages.some((p) => p.usedTesseract),
        spatialLines: patternResult.spatialLines,
        patternData: patternResult.data,
        matchScore: patternResult.matchScore,
        dimensions: {
            width: firstPage?.width || 0,
            height: firstPage?.height || 0,
        },
    };
}
