"use client";

import React from 'react';
import axios from 'axios';
import { fileToDataUrl, runTesseractLensOCR } from '@/utils/tesseract-lens';
import { runPdfLensExtraction } from '@/utils/pdf-extractor';
import { extractInvoiceWithPatterns } from '@/utils/invoice-pattern-parser';

/**
 * Unified invoice extraction hook supporting Images & PDFs across three engines:
 * - 'pattern': 100% local Tesseract.js / PDF.js + Invoice Pattern & Spatial Parser
 * - 'tesseract_ai': Tesseract.js / PDF.js OCR + Gemini AI structuring (with pattern fallback)
 * - 'vision_ai': Tesseract / PDF Lens bounding boxes + Gemini Vision direct image analysis
 */
const useImageExtraction = () => {
    const [progress, setProgress] = React.useState(0);
    const [statusText, setStatusText] = React.useState('');
    const [loading, setLoading] = React.useState(false);

    const finalizeWithEngine = async (previewDataUrl, ocrResult, { mode = 'pattern', isPdf = false } = {}) => {
        if (mode === 'pattern') {
            const patternParsed = ocrResult.patternData
                ? { data: ocrResult.patternData, matchScore: ocrResult.matchScore }
                : extractInvoiceWithPatterns(ocrResult.text, ocrResult.lines);

            setProgress(100);
            setStatusText('Pattern extraction complete');
            return {
                url: previewDataUrl,
                data: patternParsed.data,
                ocrResult,
                meta: {
                    modeUsed: 'pattern',
                    aiUsed: false,
                    isPdf,
                    usedTesseract: isPdf ? Boolean(ocrResult.usedTesseract) : true,
                    confidence: ocrResult.confidence,
                    matchScore: patternParsed.matchScore,
                    fallbackReason: null,
                }
            };
        }

        setProgress(82);
        setStatusText(mode === 'vision_ai' ? 'Analyzing invoice with AI Vision...' : 'Structuring extracted text with AI...');

        const response = await axios.post('/api/get_extracted_data', {
            mode,
            text: ocrResult.text,
            spatialLines: ocrResult.spatialLines,
            image: mode === 'vision_ai' ? previewDataUrl : undefined,
        });

        setProgress(100);
        setStatusText('Extraction complete');

        return {
            url: previewDataUrl,
            data: response.data?.data || ocrResult.patternData,
            ocrResult,
            meta: {
                modeUsed: response.data?.modeUsed || mode,
                aiUsed: Boolean(response.data?.aiUsed),
                isPdf,
                usedTesseract: isPdf ? Boolean(ocrResult.usedTesseract) : true,
                fallbackReason: response.data?.fallbackReason || null,
                confidence: ocrResult.confidence,
                matchScore: response.data?.matchScore ?? ocrResult.matchScore,
            }
        };
    };

    const extractFromDataUrl = async (dataUrl, { mode = 'pattern', enhance = true, cachedOcr = null } = {}) => {
        setLoading(true);
        setProgress(5);
        setStatusText('Preparing image...');

        try {
            let ocrResult = cachedOcr;

            if (!ocrResult) {
                setStatusText(enhance ? 'Enhancing image & running Tesseract OCR...' : 'Running Tesseract OCR...');
                ocrResult = await runTesseractLensOCR(dataUrl, {
                    enhance,
                    onProgress: (pct, status) => {
                        setProgress(mode === 'pattern' ? pct : Math.min(75, Math.round(pct * 0.75)));
                        setStatusText(status ? `OCR: ${status}` : 'Recognizing text...');
                    }
                });
            }

            return await finalizeWithEngine(dataUrl, ocrResult, { mode, isPdf: Boolean(ocrResult?.pages) });
        } finally {
            setLoading(false);
        }
    };

    const extractFromPdfFile = async (pdfFile, { mode = 'pattern' } = {}) => {
        setLoading(true);
        setProgress(5);
        setStatusText('Reading PDF invoice...');

        try {
            const pdfResult = await runPdfLensExtraction(pdfFile, {
                onProgress: (pct, status) => {
                    setProgress(mode === 'pattern' ? pct : Math.min(78, Math.round(pct * 0.8)));
                    setStatusText(status || 'Extracting PDF...');
                }
            });

            return await finalizeWithEngine(pdfResult.previewDataUrl, pdfResult, { mode, isPdf: true });
        } finally {
            setLoading(false);
        }
    };

    const getImageData = async (file, options = {}) => {
        if (!file) return null;
        if (typeof file !== 'string') {
            const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
            if (isPdf) {
                return extractFromPdfFile(file, options);
            }
        }
        const dataUrl = typeof file === 'string' ? file : await fileToDataUrl(file);
        return extractFromDataUrl(dataUrl, options);
    };

    return {
        processing: progress,
        statusText,
        loading,
        getImageData,
        extractFromDataUrl,
        extractFromPdfFile,
    };
};

export default useImageExtraction;
