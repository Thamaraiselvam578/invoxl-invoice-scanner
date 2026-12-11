/**
 * Pure JavaScript Invoice Pattern & Layout Parser.
 * Works offline on Tesseract.js OCR text + spatial bounding-box lines,
 * and also normalizes/reconciles AI-extracted invoice payloads.
 */

export const INDIAN_GST_STATE_CODES = {
    '01': 'Jammu and Kashmir',
    '02': 'Himachal Pradesh',
    '03': 'Punjab',
    '04': 'Chandigarh',
    '05': 'Uttarakhand',
    '06': 'Haryana',
    '07': 'Delhi',
    '08': 'Rajasthan',
    '09': 'Uttar Pradesh',
    '10': 'Bihar',
    '11': 'Sikkim',
    '12': 'Arunachal Pradesh',
    '13': 'Nagaland',
    '14': 'Manipur',
    '15': 'Mizoram',
    '16': 'Tripura',
    '17': 'Meghalaya',
    '18': 'Assam',
    '19': 'West Bengal',
    '20': 'Jharkhand',
    '21': 'Odisha',
    '22': 'Chhattisgarh',
    '23': 'Madhya Pradesh',
    '24': 'Gujarat',
    '25': 'Daman and Diu',
    '26': 'Dadra and Nagar Haveli and Daman and Diu',
    '27': 'Maharashtra',
    '28': 'Andhra Pradesh',
    '29': 'Karnataka',
    '30': 'Goa',
    '31': 'Lakshadweep',
    '32': 'Kerala',
    '33': 'Tamil Nadu',
    '34': 'Puducherry',
    '35': 'Andaman and Nicobar Islands',
    '36': 'Telangana',
    '37': 'Andhra Pradesh',
    '38': 'Ladakh',
    '97': 'Other Territory',
};

const STATE_NAMES = Array.from(new Set(Object.values(INDIAN_GST_STATE_CODES)));

const GENERIC_HEADER_PATTERNS = [
    /^(tax\s+invoice|invoice|bill\s+of\s+supply|retail\s+invoice|cash\s+memo|proforma\s+invoice|credit\s+note|debit\s+note|estimate|quotation)$/i,
    /original\s+for\s+(recipient|buyer|transporter)/i,
    /duplicate\s+for/i,
    /triplicate\s+for/i,
    /^gstin\b/i,
    /^ph(one)?[\s:]/i,
    /^mob(ile)?[\s:]/i,
    /^tel[\s:]/i,
    /^email[\s:]/i,
    /^www\./i,
    /^http/i,
    /^page\s+\d+/i,
];

const COMPANY_SUFFIX_RE = /\b(pvt\.?\s*ltd\.?|private\s+limited|limited|ltd\.?|llp|inc\.?|corp\.?|industries|enterprises|traders|hardwares|hardware|tools|solutions|services|technologies|tech|agency|agencies|associates|exports|imports|distributors|suppliers|motors|electronics|pharma|stores|mart|works|co\.?)\b/i;

/**
 * Normalize a numeric currency string into a finite float or null.
 */
export function parseAmountToken(raw) {
    if (raw === null || raw === undefined) return null;
    const cleaned = String(raw)
        .replace(/[₹$€£,]/g, '')
        .replace(/\b(?:INR|RS|USD)\.?/gi, '')
        .trim();
    if (!cleaned || /%$/.test(cleaned)) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.round(num * 100) / 100;
}

/**
 * Extract all non-percentage monetary amounts from a line of text.
 * Useful when a line reads e.g. "CGST @ 9% : 315.00" or "SGST 9.00% 315.00".
 */
function extractAmountsFromLine(line) {
    if (!line) return [];
    // Remove percentage tokens like "9%", "9.0%", "@ 18%", "(9%)"
    const withoutPercentages = line
        .replace(/@\s*\d+(?:\.\d+)?\s*%?/gi, ' ')
        .replace(/\(?\b\d+(?:\.\d+)?\s*%\)?/g, ' ');

    // Match comma-formatted numbers (e.g. 1,25,000.50) or plain numbers (e.g. 1000.00)
    const matches = withoutPercentages.match(/(?:₹|Rs\.?|INR)?\s*(?:\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi) || [];
    const results = [];
    for (const token of matches) {
        const val = parseAmountToken(token);
        if (val !== null) {
            results.push(val);
        }
    }
    return results;
}

/**
 * Normalize OCR characters in a potential 15-char Indian GSTIN.
 */
function repairGstinCandidate(raw) {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 15) return null;

    const toDigit = (ch) => ({ O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' }[ch] || ch);
    const toAlpha = (ch) => ({ '0': 'O', '1': 'I', '5': 'S', '8': 'B', '2': 'Z', '6': 'G' }[ch] || ch);

    const chars = clean.split('');
    // Positions 0-1: state code digits
    chars[0] = toDigit(chars[0]);
    chars[1] = toDigit(chars[1]);
    // Positions 2-6: PAN letters
    for (let i = 2; i <= 6; i++) chars[i] = toAlpha(chars[i]);
    // Positions 7-10: PAN digits
    for (let i = 7; i <= 10; i++) chars[i] = toDigit(chars[i]);
    // Position 11: PAN check letter
    chars[11] = toAlpha(chars[11]);
    // Position 13: usually 'Z'
    if (chars[13] === '2') chars[13] = 'Z';

    const repaired = chars.join('');
    if (/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(repaired)) {
        const stateCode = repaired.slice(0, 2);
        if (INDIAN_GST_STATE_CODES[stateCode] || Number(stateCode) <= 38) {
            return repaired;
        }
    }
    return null;
}

/**
 * Parse a date string into YYYY-MM-DD, preferring DD/MM/YYYY for Indian invoices.
 */
export function normalizeInvoiceDate(raw) {
    if (!raw) return '';
    const s = String(raw).trim();

    // Already YYYY-MM-DD
    const isoMatch = s.match(/\b(20\d{2}|19\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (isoMatch) {
        const [, y, m, d] = isoMatch;
        if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
            return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        }
    }

    // DD MMM YYYY or DD-MMM-YYYY (e.g., 12 Apr 2025 or 12-Apr-25)
    const months = {
        jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
        jul: '07', aug: '08', sep: '09', sept: '09', oct: '10', nov: '11', dec: '12'
    };
    const namedMatch = s.match(/\b(\d{1,2})[\s,/-]+([A-Za-z]{3,9})[\s,/-]+(\d{2,4})\b/);
    if (namedMatch) {
        const d = namedMatch[1].padStart(2, '0');
        const mKey = namedMatch[2].toLowerCase().slice(0, 4);
        const m = months[mKey] || months[mKey.slice(0, 3)];
        let y = namedMatch[3];
        if (y.length === 2) y = `20${y}`;
        if (m && Number(d) >= 1 && Number(d) <= 31) {
            return `${y}-${m}-${d}`;
        }
    }

    // MMM DD, YYYY
    const mdyNamedMatch = s.match(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/);
    if (mdyNamedMatch) {
        const mKey = mdyNamedMatch[1].toLowerCase().slice(0, 3);
        const m = months[mKey];
        const d = mdyNamedMatch[2].padStart(2, '0');
        const y = mdyNamedMatch[3];
        if (m && Number(d) >= 1 && Number(d) <= 31) {
            return `${y}-${m}-${d}`;
        }
    }

    // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YY
    const dmyMatch = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
    if (dmyMatch) {
        let p1 = Number(dmyMatch[1]);
        let p2 = Number(dmyMatch[2]);
        let y = dmyMatch[3];
        if (y.length === 2) y = Number(y) > 50 ? `19${y}` : `20${y}`;

        // Default DD/MM/YYYY unless month > 12 (then MM/DD/YYYY)
        let day = p1;
        let month = p2;
        if (month > 12 && day <= 12) {
            day = p2;
            month = p1;
        }
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
    }

    return '';
}

/**
 * Reconstruct spatially grouped lines from Tesseract bounding boxes
 * (Google Lens-style horizontal row grouping).
 */
export function buildSpatialLines(layoutLines = []) {
    if (!Array.isArray(layoutLines) || layoutLines.length === 0) return [];

    const sorted = [...layoutLines]
        .filter((l) => l && l.text && l.text.trim())
        .sort((a, b) => (a.bbox?.y0 || 0) - (b.bbox?.y0 || 0));

    const rows = [];
    for (const line of sorted) {
        const yMid = ((line.bbox?.y0 || 0) + (line.bbox?.y1 || 0)) / 2;
        const height = Math.max(10, (line.bbox?.y1 || 0) - (line.bbox?.y0 || 0));
        const tolerance = height * 0.55;

        const existingRow = rows.find((r) => Math.abs(r.yMid - yMid) <= tolerance);
        if (existingRow) {
            existingRow.items.push(line);
            existingRow.yMid = existingRow.items.reduce((acc, it) => acc + (((it.bbox?.y0 || 0) + (it.bbox?.y1 || 0)) / 2), 0) / existingRow.items.length;
        } else {
            rows.push({ yMid, items: [line] });
        }
    }

    return rows.map((row) => {
        row.items.sort((a, b) => (a.bbox?.x0 || 0) - (b.bbox?.x0 || 0));
        return row.items.map((it) => it.text.trim()).join('   ');
    });
}

function extractGstin(lines) {
    const strictRegex = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/gi;
    const candidates = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const isBuyerLine = /buyer|bill\s*to|ship\s*to|customer|consignee|recipient/i.test(line);
        const isSellerContext = /gstin|gst\s*no|gst\s*in|seller|supplier|from/i.test(line);

        const directMatches = line.match(strictRegex) || [];
        for (const m of directMatches) {
            const repaired = repairGstinCandidate(m);
            if (repaired) {
                candidates.push({
                    value: repaired,
                    score: (isSellerContext ? 3 : 1) + (i < lines.length * 0.45 ? 2 : 0) - (isBuyerLine ? 3 : 0),
                    lineIndex: i,
                });
            }
        }

        // Also check spaced / noisy 15-char tokens near GSTIN label
        if (/gst/i.test(line)) {
            const afterLabel = line.replace(/.*gst(?:in|\s*no|\s*id|\s*#)?[\s:.-]*/i, '');
            const compact = afterLabel.replace(/\s+/g, '');
            const chunkMatch = compact.match(/[A-Z0-9]{15}/i);
            if (chunkMatch) {
                const repaired = repairGstinCandidate(chunkMatch[0]);
                if (repaired) {
                    candidates.push({
                        value: repaired,
                        score: 4 + (i < lines.length * 0.45 ? 2 : 0) - (isBuyerLine ? 3 : 0),
                        lineIndex: i,
                    });
                }
            }
        }
    }

    if (candidates.length === 0) return '';
    candidates.sort((a, b) => b.score - a.score || a.lineIndex - b.lineIndex);
    return candidates[0].value;
}

function extractInvoiceNo(lines) {
    const labelPatterns = [
        /(?:tax\s*)?invoice\s*(?:no\.?|number|num|#)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9/\-_]{1,28})/i,
        /\binv\.?\s*(?:no\.?|number|#)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9/\-_]{1,28})/i,
        /\bbill\s*(?:no\.?|number|#)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9/\-_]{1,28})/i,
        /\breceipt\s*(?:no\.?|number|#)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9/\-_]{1,28})/i,
        /\bvoucher\s*(?:no\.?|number|#)\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9/\-_]{1,28})/i,
        /\binvoice\s*#\s*([A-Z0-9][A-Z0-9/\-_]{1,28})/i,
    ];

    const invalidTokens = /^(date|dated|gst|gstin|no|number|original|copy|page|total|amount|tax|invoice|bill|amt)$/i;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const regex of labelPatterns) {
            const match = line.match(regex);
            if (match && match[1]) {
                const candidate = match[1].replace(/[.,;:]$/, '').trim();
                if (candidate.length >= 2 && !invalidTokens.test(candidate) && /\d/.test(candidate)) {
                    return candidate;
                }
            }
        }

        // Check if label is at end of line and value is on the next line
        if (/(?:invoice|inv|bill)\s*(?:no\.?|number|#)\s*[:.\-]?\s*$/i.test(line) && lines[i + 1]) {
            const nextToken = lines[i + 1].trim().split(/\s+/)[0];
            if (nextToken && /^[A-Z0-9][A-Z0-9/\-_]{1,28}$/i.test(nextToken) && /\d/.test(nextToken) && !invalidTokens.test(nextToken)) {
                return nextToken;
            }
        }
    }

    // Secondary fallback: look for standalone invoice-like code near top (e.g. SHB/456/20 or INV-1024)
    for (let i = 0; i < Math.min(lines.length, 15); i++) {
        const match = lines[i].match(/\b(?:INV|GST|BILL|TI|SI|SHB)[/\-]?[A-Z0-9/\-]{2,20}\b/i);
        if (match && /\d/.test(match[0])) {
            return match[0];
        }
    }

    return '';
}

function extractInvoiceDate(lines) {
    // Pass 1: Look specifically on lines mentioning Invoice Date / Bill Date / Date
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/(?:invoice|inv|bill|order|receipt)?\s*date(?:d)?\b/i.test(line) && !/due\s*date/i.test(line)) {
            const afterLabel = line.replace(/.*date(?:d)?[\s:.-]*/i, '');
            const parsed = normalizeInvoiceDate(afterLabel) || normalizeInvoiceDate(line);
            if (parsed) return parsed;
            if (lines[i + 1]) {
                const nextParsed = normalizeInvoiceDate(lines[i + 1]);
                if (nextParsed) return nextParsed;
            }
        }
    }

    // Pass 2: Any valid date in the top half of the invoice
    for (let i = 0; i < Math.min(lines.length, 25); i++) {
        if (/due\s*date/i.test(lines[i])) continue;
        const parsed = normalizeInvoiceDate(lines[i]);
        if (parsed) return parsed;
    }

    return '';
}

function extractCompanyName(lines) {
    // Check explicit seller labels first
    for (let i = 0; i < Math.min(lines.length, 15); i++) {
        const explicit = lines[i].match(/(?:sold\s*by|from|seller|billed\s*by|company)\s*[:\-]\s*(.+)/i);
        if (explicit && explicit[1]) {
            const cleaned = explicit[1].trim();
            if (cleaned.length >= 3 && !GENERIC_HEADER_PATTERNS.some((re) => re.test(cleaned))) {
                return cleaned.slice(0, 80);
            }
        }
    }

    // Score top header lines
    let best = { name: '', score: -1 };
    const scanLimit = Math.min(lines.length, 12);

    for (let i = 0; i < scanLimit; i++) {
        const line = lines[i].replace(/\s{2,}/g, ' ').trim();
        if (line.length < 3 || line.length > 85) continue;
        if (GENERIC_HEADER_PATTERNS.some((re) => re.test(line))) continue;
        if (/^(bill\s*to|ship\s*to|buyer|customer|invoice\s*no|date|sl\.?\s*no|sr\.?\s*no|description)/i.test(line)) continue;
        if (/^\d[\d\s/\-.:]+$/.test(line)) continue;
        // Skip lines that look mostly like addresses with pin codes
        if (/\b\d{6}\b/.test(line) && /,/.test(line) && !COMPANY_SUFFIX_RE.test(line)) continue;

        let score = 0;
        if (i <= 4) score += 3;
        if (COMPANY_SUFFIX_RE.test(line)) score += 6;
        if (/^[A-Z][A-Z0-9\s&.,'-]+$/.test(line)) score += 2;
        if (!/\d{4,}/.test(line)) score += 1;
        if (/[,&]/.test(line) && line.split(/\s+/).length <= 6) score += 1;

        if (score > best.score) {
            best = { name: line.replace(/^M\/s\.?\s*/i, '').trim(), score };
        }
    }

    return best.name;
}

function extractCustomerInfo(lines) {
    let customerName = '';
    let customerAddress = '';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const match = line.match(/(?:bill\s*to|billed\s*to|buyer|customer(?:\s*name)?|sold\s*to|consignee)\s*[:\-]?\s*(.*)/i);
        if (match) {
            const inlineVal = (match[1] || '').replace(/^M\/s\.?\s*/i, '').trim();
            if (inlineVal && !/^(details|address|name|info)$/i.test(inlineVal)) {
                customerName = inlineVal.split(/\s{3,}/)[0].trim();
                if (lines[i + 1] && !/gst|invoice|date|sl\.?\s*no/i.test(lines[i + 1])) {
                    customerAddress = lines[i + 1].trim();
                }
            } else if (lines[i + 1]) {
                customerName = lines[i + 1].replace(/^M\/s\.?\s*/i, '').trim();
                if (lines[i + 2] && !/gst|invoice|date|sl\.?\s*no/i.test(lines[i + 2])) {
                    customerAddress = lines[i + 2].trim();
                }
            }
            break;
        }
    }

    return { customerName, customerAddress };
}

function extractState(lines, gstNo) {
    // 1. Explicit Place of Supply / State line
    for (const line of lines) {
        if (/(?:place\s*of\s*supply|state(?:\s*name)?)\b/i.test(line)) {
            for (const stateName of STATE_NAMES) {
                if (new RegExp(`\\b${stateName}\\b`, 'i').test(line)) {
                    return stateName;
                }
            }
            const codeMatch = line.match(/(?:code|state)\s*[:\-]?\s*(\d{2})\b/i);
            if (codeMatch && INDIAN_GST_STATE_CODES[codeMatch[1]]) {
                return INDIAN_GST_STATE_CODES[codeMatch[1]];
            }
        }
    }

    // 2. Derived from GSTIN first 2 digits (most reliable in India)
    if (gstNo && gstNo.length >= 2) {
        const code = gstNo.slice(0, 2);
        if (INDIAN_GST_STATE_CODES[code]) {
            return INDIAN_GST_STATE_CODES[code];
        }
    }

    // 3. Any Indian state name mentioned in header/address lines
    for (const line of lines) {
        for (const stateName of STATE_NAMES) {
            if (new RegExp(`\\b${stateName}\\b`, 'i').test(line)) {
                return stateName;
            }
        }
    }

    return '';
}

function extractTaxOrAmount(lines, labelRegex, excludeRegex = null) {
    const matches = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!labelRegex.test(line)) continue;
        if (excludeRegex && excludeRegex.test(line)) continue;

        const afterMatch = line.split(labelRegex).pop() || line;
        let amounts = extractAmountsFromLine(afterMatch);
        if (amounts.length === 0) {
            amounts = extractAmountsFromLine(line);
        }
        if (amounts.length === 0 && lines[i + 1]) {
            amounts = extractAmountsFromLine(lines[i + 1]);
        }
        if (amounts.length > 0) {
            // Usually the rightmost number on the line is the tax/total amount
            matches.push(amounts[amounts.length - 1]);
        }
    }
    return matches;
}

function extractLineItems(lines) {
    const items = [];
    // Match rows like: "1  Steel Bolt M10   10   45.00   450.00" or "Widget Pro   2 x 150.00   300.00"
    for (const line of lines) {
        if (/(sub\s*total|grand\s*total|cgst|sgst|igst|cess|taxable|round\s*off|amount\s*in\s*words|invoice\s*no|gstin)/i.test(line)) {
            continue;
        }
        // Row with optional serial number, description, qty, rate, total
        const rowMatch = line.match(/^(?:\d{1,2}[.)]?\s+)?([A-Za-z][A-Za-z0-9\s\-/,().]{2,45}?)\s+(\d+(?:\.\d{1,2})?)\s+(?:pcs|nos|kg|units|hrs|qty|x)?\s*₹?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?)\s+₹?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?)$/i);
        if (rowMatch) {
            const description = rowMatch[1].trim();
            const qty = parseAmountToken(rowMatch[2]);
            const rate = parseAmountToken(rowMatch[3]);
            const amount = parseAmountToken(rowMatch[4]);
            if (qty > 0 && rate >= 0 && amount > 0 && Math.abs(qty * rate - amount) <= Math.max(2, amount * 0.25)) {
                items.push({ description, hsn: '', qty, rate, tax_rate: 0, amount });
            }
        }
    }
    return items.slice(0, 20);
}

/**
 * Reconcile and clean an extracted invoice object (works for both Pattern Engine & AI output).
 */
export function reconcileInvoiceData(raw = {}, method = 'pattern') {
    const gst_no = repairGstinCandidate(String(raw.gst_no || '')) || String(raw.gst_no || '').trim();
    const stateFromGst = gst_no.length >= 2 ? INDIAN_GST_STATE_CODES[gst_no.slice(0, 2)] || '' : '';
    const state = String(raw.state || '').trim() || stateFromGst;

    let cgst = parseAmountToken(raw.cgst) ?? 0;
    let sgst = parseAmountToken(raw.sgst) ?? 0;
    let igst = parseAmountToken(raw.igst) ?? 0;
    let cess = parseAmountToken(raw.cess) ?? 0;
    let sub_total = parseAmountToken(raw.sub_total) ?? 0;
    let total = parseAmountToken(raw.total) ?? 0;

    const taxSum = Math.round((cgst + sgst + igst + cess) * 100) / 100;

    if (sub_total === 0 && total > 0 && taxSum > 0 && total >= taxSum) {
        sub_total = Math.round((total - taxSum) * 100) / 100;
    }
    if (total === 0 && sub_total > 0) {
        total = Math.round((sub_total + taxSum) * 100) / 100;
    }

    const invoice_date = normalizeInvoiceDate(raw.invoice_date) || '';
    const invoice_type = raw.invoice_type === 'registered' || raw.invoice_type === 'unregistered'
        ? raw.invoice_type
        : (gst_no ? 'registered' : 'unregistered');

    return {
        invoice_no: String(raw.invoice_no || '').trim(),
        invoice_date,
        gst_no,
        company_name: String(raw.company_name || '').trim(),
        invoice_type,
        customer_name: String(raw.customer_name || '').trim(),
        customer_address: String(raw.customer_address || '').trim(),
        state,
        cgst,
        sgst,
        cess,
        igst,
        sub_total,
        total,
        items: Array.isArray(raw.items) ? raw.items : [],
        notes: String(raw.notes || '').trim(),
        extraction_method: method,
    };
}

/**
 * Main Pattern Extraction entry point.
 */
export function extractInvoiceWithPatterns(text = '', layoutLines = []) {
    const rawLines = String(text || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    const spatialLines = buildSpatialLines(layoutLines);
    const combinedLines = spatialLines.length > 0 ? spatialLines : rawLines;

    const gst_no = extractGstin(combinedLines) || extractGstin(rawLines);
    const invoice_no = extractInvoiceNo(combinedLines) || extractInvoiceNo(rawLines);
    const invoice_date = extractInvoiceDate(combinedLines) || extractInvoiceDate(rawLines);
    const company_name = extractCompanyName(rawLines.length > 0 ? rawLines : combinedLines);
    const { customerName, customerAddress } = extractCustomerInfo(combinedLines);
    const state = extractState(combinedLines, gst_no);

    const cgstMatches = extractTaxOrAmount(combinedLines, /\bc\.?g\.?s\.?t\.?\b/i);
    const sgstMatches = extractTaxOrAmount(combinedLines, /\bs\.?g\.?s\.?t\.?\b|\bu\.?t\.?g\.?s\.?t\.?\b/i);
    const igstMatches = extractTaxOrAmount(combinedLines, /\bi\.?g\.?s\.?t\.?\b/i);
    const cessMatches = extractTaxOrAmount(combinedLines, /\bcess\b/i);

    const subTotalMatches = extractTaxOrAmount(
        combinedLines,
        /\b(?:sub\s*[-]?\s*total|taxable\s*(?:value|amount|amt)|total\s*before\s*tax|basic\s*amount|net\s*amount)\b/i
    );
    const grandTotalMatches = extractTaxOrAmount(
        combinedLines,
        /\b(?:grand\s*total|total\s*amount|net\s*payable|amount\s*payable|invoice\s*total|total\s*(?:incl|after)\s*tax|total)\b/i,
        /\b(?:sub\s*[-]?\s*total|total\s*qty|total\s*quantity|total\s*items|total\s*tax|before\s*tax)\b/i
    );

    const cgst = cgstMatches[0] ?? 0;
    const sgst = sgstMatches[0] ?? 0;
    const igst = igstMatches[0] ?? 0;
    const cess = cessMatches[0] ?? 0;

    // Pick largest plausible sub_total / grand_total if multiple lines matched
    const sub_total = subTotalMatches.length > 0 ? subTotalMatches[subTotalMatches.length - 1] : 0;
    const total = grandTotalMatches.length > 0 ? grandTotalMatches[grandTotalMatches.length - 1] : 0;
    const items = extractLineItems(combinedLines);

    const reconciled = reconcileInvoiceData({
        invoice_no,
        invoice_date,
        gst_no,
        company_name,
        customer_name: customerName,
        customer_address: customerAddress,
        state,
        cgst,
        sgst,
        igst,
        cess,
        sub_total,
        total,
        items,
    }, 'pattern');

    const detectedCount = [
        reconciled.invoice_no,
        reconciled.invoice_date,
        reconciled.gst_no,
        reconciled.company_name,
        reconciled.state,
        reconciled.sub_total > 0,
        reconciled.total > 0,
    ].filter(Boolean).length;

    return {
        data: reconciled,
        spatialLines: combinedLines,
        matchScore: Math.round((detectedCount / 7) * 100),
    };
}
