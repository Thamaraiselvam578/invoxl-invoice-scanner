import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { extractInvoiceWithPatterns, reconcileInvoiceData } from "@/utils/invoice-pattern-parser";

const EXTRACTION_PROMPT = `You are an expert invoice & GST document extraction engine.
Extract structured invoice data accurately.
Rules:
1. Return ONLY a valid JSON object matching the exact schema below.
2. "invoice_date" MUST be formatted as "YYYY-MM-DD" (or "" if not found). Note that Indian invoices typically use DD/MM/YYYY.
3. "cgst", "sgst", "igst", "cess", "sub_total", "total" must be numeric MONETARY AMOUNTS (never percentages like 9 or 18). Use 0 if absent.
4. "sub_total" is the taxable amount before GST/tax. "total" is the final payable grand total after tax.
5. "gst_no" is the seller/supplier 15-character GSTIN (not the buyer's if both exist).
6. "invoice_type" must be "registered" if gst_no is found, otherwise "unregistered".
7. "items" is an array of line items: [{"description": string, "hsn": string, "qty": number, "rate": number, "tax_rate": number, "amount": number}]. Return [] if no line items are clearly visible.

Schema:
{
  "gst_no": "",
  "invoice_no": "",
  "invoice_date": "",
  "company_name": "",
  "invoice_type": "unregistered",
  "customer_name": "",
  "customer_address": "",
  "state": "",
  "cgst": 0,
  "sgst": 0,
  "cess": 0,
  "igst": 0,
  "sub_total": 0,
  "total": 0,
  "items": []
}`;

function safeParseAiJson(rawText) {
    if (!rawText) return null;
    const cleaned = rawText
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

    try {
        return JSON.parse(cleaned);
    } catch {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (match) {
            return JSON.parse(match[0]);
        }
        return null;
    }
}

export async function POST(request) {
    let body = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const { text = '', spatialLines = [], image = null, mode = 'tesseract_ai' } = body;
    const combinedText = Array.isArray(spatialLines) && spatialLines.length > 0
        ? spatialLines.join('\n')
        : text;

    const patternResult = extractInvoiceWithPatterns(text || combinedText);
    const patternFallback = patternResult.data;

    if (mode === 'pattern') {
        return NextResponse.json({
            data: patternFallback,
            aiUsed: false,
            modeUsed: 'pattern',
            matchScore: patternResult.matchScore,
        }, { status: 200 });
    }

    const apiKey = process.env.GOOGLE_GENAI_API_KEY;
    if (!apiKey) {
        return NextResponse.json({
            data: patternFallback,
            aiUsed: false,
            modeUsed: 'pattern',
            fallbackReason: 'AI API key is not configured. Extracted using local Invoice Pattern Engine.',
            matchScore: patternResult.matchScore,
        }, { status: 200 });
    }

    try {
        const ai = new GoogleGenAI({ apiKey });
        const contents = [];

        if (mode === 'vision_ai' && typeof image === 'string' && image.startsWith('data:image/')) {
            const match = image.match(/^data:(image\/[a-zA-Z0-9+]+);base64,(.+)$/);
            if (match) {
                contents.push({
                    inlineData: {
                        mimeType: match[1],
                        data: match[2],
                    }
                });
                const hint = combinedText ? `\n\nOptional OCR reference text:\n"""\n${combinedText.slice(0, 6000)}\n"""` : '';
                contents.push(`${EXTRACTION_PROMPT}\n\nAnalyze this invoice image directly (Google Lens style) and extract all fields.${hint}`);
            }
        }

        if (contents.length === 0) {
            if (!combinedText || !combinedText.trim()) {
                return NextResponse.json({
                    data: patternFallback,
                    aiUsed: false,
                    modeUsed: 'pattern',
                    fallbackReason: 'No OCR text or image provided for AI extraction.',
                }, { status: 200 });
            }
            contents.push(`${EXTRACTION_PROMPT}\n\nExtract invoice data from this OCR text:\n"""\n${combinedText.slice(0, 12000)}\n"""`);
        }

        const response = await ai.models.generateContent({
            model: "gemini-2.0-flash",
            contents,
            config: {
                responseMimeType: "application/json",
                temperature: 0.1,
            }
        });

        const generatedText = response?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = safeParseAiJson(generatedText);

        if (!parsed) {
            throw new Error('AI returned unreadable JSON response');
        }

        // Merge with pattern fallback for any missing non-numeric identifiers
        const merged = {
            ...patternFallback,
            ...parsed,
            gst_no: parsed.gst_no || patternFallback.gst_no,
            invoice_no: parsed.invoice_no || patternFallback.invoice_no,
            invoice_date: parsed.invoice_date || patternFallback.invoice_date,
            company_name: parsed.company_name || patternFallback.company_name,
            state: parsed.state || patternFallback.state,
            items: Array.isArray(parsed.items) && parsed.items.length > 0 ? parsed.items : patternFallback.items,
        };

        const reconciled = reconcileInvoiceData(merged, mode);

        return NextResponse.json({
            data: reconciled,
            aiUsed: true,
            modeUsed: mode,
            matchScore: patternResult.matchScore,
        }, { status: 200 });
    } catch (error) {
        console.error('AI extraction error, falling back to pattern engine:', error);
        return NextResponse.json({
            data: patternFallback,
            aiUsed: false,
            modeUsed: 'pattern',
            fallbackReason: error instanceof Error ? `AI unavailable (${error.message}). Used local Invoice Pattern Engine.` : 'AI unavailable. Used local Invoice Pattern Engine.',
            matchScore: patternResult.matchScore,
        }, { status: 200 });
    }
}
