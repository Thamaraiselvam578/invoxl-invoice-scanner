"use client";

import { createWorker } from 'tesseract.js';
import { extractInvoiceWithPatterns } from './invoice-pattern-parser';

/**
 * Load an image File or DataURL into an HTMLImageElement.
 */
function loadHtmlImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = (err) => reject(err);
        img.src = src;
    });
}

/**
 * Read a File/Blob into a base64 DataURL.
 */
export function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

/**
 * Preprocess image on an offscreen canvas for sharper Tesseract.js OCR
 * (upscales small receipts and boosts contrast in grayscale) while keeping
 * normalized coordinates identical to the original image aspect ratio.
 */
export async function preprocessImageForOCR(sourceDataUrl, { enhance = true } = {}) {
    const img = await loadHtmlImage(sourceDataUrl);
    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;

    // Target at least ~1600px width for crisp OCR, cap at 2600px to keep Tesseract fast
    const minTargetW = 1600;
    const maxDim = 2600;
    let scale = origW < minTargetW ? Math.min(2.5, minTargetW / origW) : 1;
    if (Math.max(origW * scale, origH * scale) > maxDim) {
        scale = maxDim / Math.max(origW, origH);
    }

    const ocrW = Math.round(origW * scale);
    const ocrH = Math.round(origH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = ocrW;
    canvas.height = ocrH;
    const ctx = canvas.getContext('2d');

    if (enhance) {
        ctx.filter = 'grayscale(100%) contrast(135%) brightness(105%)';
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, ocrW, ocrH);
    ctx.drawImage(img, 0, 0, ocrW, ocrH);

    const ocrDataUrl = canvas.toDataURL('image/png');
    return {
        originalDataUrl: sourceDataUrl,
        ocrDataUrl,
        origWidth: origW,
        origHeight: origH,
        ocrWidth: ocrW,
        ocrHeight: ocrH,
    };
}

/**
 * Run Tesseract.js v6 with block/line/word bounding boxes for Google Lens-style
 * interactive overlay + spatial invoice pattern extraction.
 */
export async function runTesseractLensOCR(sourceDataUrl, { enhance = true, onProgress } = {}) {
    const pre = await preprocessImageForOCR(sourceDataUrl, { enhance });

    let worker = null;
    try {
        worker = await createWorker('eng', 1, {
            logger: (m) => {
                if (typeof onProgress === 'function' && typeof m.progress === 'number') {
                    const pct = Math.min(99, Math.max(5, Math.round(m.progress * 100)));
                    onProgress(pct, m.status || 'Recognizing text...');
                }
            }
        });

        const result = await worker.recognize(
            pre.ocrDataUrl,
            { rotateAuto: true },
            { text: true, blocks: true }
        );

        const page = result?.data || {};
        const text = page.text || '';
        const blocks = Array.isArray(page.blocks) ? page.blocks : [];

        const lines = [];
        const words = [];

        for (const block of blocks) {
            for (const para of block.paragraphs || []) {
                for (const line of para.lines || []) {
                    const cleanLineText = (line.text || '').trim();
                    if (!cleanLineText || !line.bbox) continue;

                    const { x0, y0, x1, y1 } = line.bbox;
                    lines.push({
                        id: `line-${lines.length}`,
                        text: cleanLineText,
                        confidence: Math.round(line.confidence || 0),
                        bbox: line.bbox,
                        normBox: {
                            xPct: (x0 / pre.ocrWidth) * 100,
                            yPct: (y0 / pre.ocrHeight) * 100,
                            wPct: ((x1 - x0) / pre.ocrWidth) * 100,
                            hPct: ((y1 - y0) / pre.ocrHeight) * 100,
                        }
                    });

                    for (const word of line.words || []) {
                        const cleanWord = (word.text || '').trim();
                        if (!cleanWord || !word.bbox) continue;
                        const wb = word.bbox;
                        words.push({
                            id: `word-${words.length}`,
                            text: cleanWord,
                            confidence: Math.round(word.confidence || 0),
                            bbox: wb,
                            normBox: {
                                xPct: (wb.x0 / pre.ocrWidth) * 100,
                                yPct: (wb.y0 / pre.ocrHeight) * 100,
                                wPct: ((wb.x1 - wb.x0) / pre.ocrWidth) * 100,
                                hPct: ((wb.y1 - wb.y0) / pre.ocrHeight) * 100,
                            }
                        });
                    }
                }
            }
        }

        const patternResult = extractInvoiceWithPatterns(text, lines);

        return {
            text,
            confidence: Math.round(page.confidence || 0),
            lines,
            words,
            spatialLines: patternResult.spatialLines,
            patternData: patternResult.data,
            matchScore: patternResult.matchScore,
            dimensions: {
                width: pre.origWidth,
                height: pre.origHeight,
            }
        };
    } finally {
        if (worker) {
            try {
                await worker.terminate();
            } catch {
                // Ignore terminate errors
            }
        }
    }
}
