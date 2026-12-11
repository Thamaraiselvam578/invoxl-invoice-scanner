"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    ButtonGroup,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    Container,
    Divider,
    FormControlLabel,
    FormLabel,
    Grid,
    IconButton,
    MenuItem,
    Paper,
    Snackbar,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import {
    Add,
    AutoAwesome,
    AutoFixHigh,
    CenterFocusStrong,
    ContentPaste,
    DeleteOutline,
    DescriptionOutlined,
    DocumentScanner,
    PrintOutlined,
    PictureAsPdfOutlined,
    Refresh,
    SaveOutlined,
    UploadFile,
    ArrowBack,
} from '@mui/icons-material';
import { Formik, Field, Form, useFormikContext } from 'formik';
import { TextField as FormikTextField } from 'formik-mui';
import * as Yup from 'yup';
import axios from 'axios';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useImageExtraction from '@/hooks/use-images-extraction';
import LensImageViewer from './lens-image-viewer';
import InvoicePreviewDialog from './invoice-preview-dialog';
import {
    INDIAN_GST_STATE_CODES,
    normalizeInvoiceDate,
    parseAmountToken,
} from '@/utils/invoice-pattern-parser';
import { downloadInvoicePdf } from '@/utils/pdf-generator';

const validationSchema = Yup.object({
    invoice_no: Yup.string().trim().required('Invoice number is required'),
    cgst: Yup.number().min(0, 'Must be >= 0').nullable(),
    sgst: Yup.number().min(0, 'Must be >= 0').nullable(),
    igst: Yup.number().min(0, 'Must be >= 0').nullable(),
    cess: Yup.number().min(0, 'Must be >= 0').nullable(),
    sub_total: Yup.number().min(0, 'Must be >= 0').nullable(),
});

const STATE_OPTIONS = Array.from(new Set(Object.values(INDIAN_GST_STATE_CODES))).sort();

const EMPTY_FORM_VALUES = {
    invoice_no: '',
    invoice_date: '',
    gst_no: '',
    company_name: '',
    invoice_type: 'unregistered',
    customer_name: '',
    customer_address: '',
    state: '',
    cgst: 0,
    sgst: 0,
    cess: 0,
    igst: 0,
    sub_total: 0,
    total: 0,
    notes: '',
    items: [],
};

const formatInr = (val) => {
    const n = Number(val) || 0;
    return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/**
 * Helper component inside Formik to handle Lens click-to-fill and GSTIN auto-state detection.
 */
function FormikBridge({ lensPickRequest, onConsumedLensPick }) {
    const { values, setFieldValue } = useFormikContext();

    useEffect(() => {
        if (!lensPickRequest) return;
        const { field, text } = lensPickRequest;

        if (field === 'invoice_date') {
            const parsed = normalizeInvoiceDate(text);
            setFieldValue('invoice_date', parsed || text);
        } else if (['cgst', 'sgst', 'igst', 'cess', 'sub_total', 'total'].includes(field)) {
            const num = parseAmountToken(text);
            if (num !== null) {
                setFieldValue(field, num);
            }
        } else if (field === 'gst_no') {
            const cleanGst = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
            setFieldValue('gst_no', cleanGst);
            if (cleanGst.length >= 2 && INDIAN_GST_STATE_CODES[cleanGst.slice(0, 2)]) {
                setFieldValue('state', INDIAN_GST_STATE_CODES[cleanGst.slice(0, 2)]);
                setFieldValue('invoice_type', 'registered');
            }
        } else {
            setFieldValue(field, text.trim());
        }

        onConsumedLensPick?.();
    }, [lensPickRequest, setFieldValue, onConsumedLensPick]);

    // Auto-derive state & registered status when GSTIN is entered
    useEffect(() => {
        const clean = (values.gst_no || '').trim().toUpperCase();
        if (clean.length === 15 && INDIAN_GST_STATE_CODES[clean.slice(0, 2)]) {
            if (!values.state) {
                setFieldValue('state', INDIAN_GST_STATE_CODES[clean.slice(0, 2)]);
            }
            if (values.invoice_type !== 'registered') {
                setFieldValue('invoice_type', 'registered');
            }
        }
    }, [values.gst_no, values.state, values.invoice_type, setFieldValue]);

    return null;
}

export default function InvoiceEditor({ mode = 'create', initialInvoice = null }) {
    const router = useRouter();
    const { processing, statusText, loading: extracting, getImageData, extractFromDataUrl } = useImageExtraction();

    const initialImageSrc = initialInvoice?.image ? `/api/media/${initialInvoice.image}` : null;

    const [imageDataUrl, setImageDataUrl] = useState(initialImageSrc);
    const [uploadedBase64, setUploadedBase64] = useState(null);
    const [ocrResult, setOcrResult] = useState(null);
    const [extractionMode, setExtractionMode] = useState('tesseract_ai'); // 'pattern' | 'tesseract_ai' | 'vision_ai'
    const [enhanceImage, setEnhanceImage] = useState(true);
    const [manualMode, setManualMode] = useState(mode === 'create' ? false : !initialImageSrc);
    const [extractionMeta, setExtractionMeta] = useState(null);
    const [activeTargetField, setActiveTargetField] = useState('');
    const [activePdfPage, setActivePdfPage] = useState(0);
    const [lensPickRequest, setLensPickRequest] = useState(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [dragActive, setDragActive] = useState(false);
    const [taxSplitType, setTaxSplitType] = useState('cgst_sgst'); // 'cgst_sgst' | 'igst'
    const [toast, setToast] = useState({ open: false, severity: 'info', message: '' });

    const [formValues, setFormValues] = useState(() => {
        if (!initialInvoice) return EMPTY_FORM_VALUES;
        return {
            ...EMPTY_FORM_VALUES,
            ...initialInvoice,
            items: Array.isArray(initialInvoice.items) ? initialInvoice.items : [],
        };
    });

    const notify = useCallback((message, severity = 'info') => {
        setToast({ open: true, severity, message });
    }, []);

    const applyExtractionResult = useCallback((result) => {
        if (!result) return;
        const d = result.data || {};
        setImageDataUrl(result.url);
        setUploadedBase64(result.url.startsWith('data:') ? result.url : null);
        setOcrResult(result.ocrResult || null);
        setActivePdfPage(0);
        setExtractionMeta(result.meta || null);
        setManualMode(false);

        setFormValues((prev) => ({
            ...prev,
            invoice_no: d.invoice_no || prev.invoice_no || '',
            invoice_date: d.invoice_date || prev.invoice_date || '',
            gst_no: d.gst_no || prev.gst_no || '',
            company_name: d.company_name || prev.company_name || '',
            invoice_type: d.invoice_type || (d.gst_no ? 'registered' : 'unregistered'),
            customer_name: d.customer_name || prev.customer_name || '',
            customer_address: d.customer_address || prev.customer_address || '',
            state: d.state || prev.state || '',
            cgst: Number(d.cgst) || 0,
            sgst: Number(d.sgst) || 0,
            cess: Number(d.cess) || 0,
            igst: Number(d.igst) || 0,
            sub_total: Number(d.sub_total) || 0,
            total: Number(d.total) || 0,
            items: Array.isArray(d.items) && d.items.length > 0 ? d.items : (prev.items || []),
            extraction_method: result.meta?.modeUsed || extractionMode,
        }));

        if (result.meta?.fallbackReason) {
            notify(result.meta.fallbackReason, 'warning');
        } else if (result.meta?.aiUsed) {
            notify('Extracted invoice fields with AI & Tesseract Lens!', 'success');
        } else {
            notify(`Extracted invoice fields using Pattern OCR (${result.meta?.matchScore || 0}% fields matched)`, 'success');
        }
    }, [extractionMode, notify]);

    const processUploadedFile = useCallback(async (file) => {
        if (!file) return;
        const isImage = file.type.startsWith('image/');
        const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf');
        if (!isImage && !isPdf) {
            notify('Please upload an image (JPG, PNG, WEBP) or a PDF invoice.', 'warning');
            return;
        }
        try {
            const result = await getImageData(file, {
                mode: extractionMode,
                enhance: enhanceImage,
            });
            applyExtractionResult(result);
        } catch (error) {
            console.error('OCR extraction failed:', error);
            notify('Could not extract invoice text. You can still fill details manually.', 'error');
        }
    }, [applyExtractionResult, enhanceImage, extractionMode, getImageData, notify]);

    const handleReExtract = async (targetMode = extractionMode) => {
        if (!imageDataUrl) return;
        setExtractionMode(targetMode);
        try {
            // If imageDataUrl is /api/media/..., fetch as DataURL once so vision_ai & canvas work cleanly
            let sourceDataUrl = imageDataUrl;
            if (!imageDataUrl.startsWith('data:')) {
                const resp = await fetch(imageDataUrl);
                const blob = await resp.blob();
                sourceDataUrl = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(blob);
                });
            }
            const result = await extractFromDataUrl(sourceDataUrl, {
                mode: targetMode,
                enhance: enhanceImage,
                cachedOcr: ocrResult,
            });
            applyExtractionResult(result);
        } catch (error) {
            console.error('Re-extract error:', error);
            notify('Re-extraction failed. Please check the image and try again.', 'error');
        }
    };

    // Support Ctrl+V clipboard image paste on Create page
    useEffect(() => {
        if (mode !== 'create') return;
        const onPaste = (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    const pastedFile = item.getAsFile();
                    if (pastedFile) {
                        processUploadedFile(pastedFile);
                        break;
                    }
                }
            }
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [mode, processUploadedFile]);

    const handleDrop = (e) => {
        e.preventDefault();
        setDragActive(false);
        const droppedFile = e.dataTransfer?.files?.[0];
        if (droppedFile) {
            processUploadedFile(droppedFile);
        }
    };

    const handleLensPick = useCallback((field, text) => {
        setLensPickRequest({ field, text, ts: Date.now() });
        const labelMap = {
            invoice_no: 'Invoice No',
            invoice_date: 'Date',
            gst_no: 'GSTIN',
            company_name: 'Company Name',
            customer_name: 'Customer',
            state: 'State',
            sub_total: 'Sub Total',
            cgst: 'CGST',
            sgst: 'SGST',
            igst: 'IGST',
            total: 'Total',
        };
        notify(`Filled ${labelMap[field] || field} with "${text}"`, 'success');
    }, [notify]);

    const taxRatePct = (taxAmt, subTotal) => {
        const sub = Number(subTotal) || 0;
        const tax = Number(taxAmt) || 0;
        if (sub <= 0) return '0.0';
        return ((tax / sub) * 100).toFixed(1);
    };

    const modeDescription = useMemo(() => {
        if (extractionMode === 'pattern') return 'Offline & fast: Tesseract.js OCR + Indian GST & invoice regex/spatial patterns.';
        if (extractionMode === 'tesseract_ai') return 'Best balance: Tesseract.js OCR + Gemini AI structuring (auto-fallback to patterns).';
        return 'Highest accuracy: Gemini Vision reads complex/skewed bills directly + Tesseract Lens boxes.';
    }, [extractionMode]);

    return (
        <Container maxWidth="xl" sx={{ pb: 5 }}>
            {/* Page Header */}
            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={2}
                sx={{ mb: 3 }}
            >
                <Box>
                    <Stack direction="row" alignItems="center" spacing={1}>
                        <IconButton component={Link} href="/" size="small" sx={{ bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                            <ArrowBack fontSize="small" />
                        </IconButton>
                        <Typography variant="h5">
                            {mode === 'edit' ? `Edit Invoice #${initialInvoice?.invoice_no || ''}` : 'Scan & Create Invoice'}
                        </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, ml: 5 }}>
                        Extract fields using Tesseract.js Invoice Patterns, Google Lens Tap-to-Fill, or AI — or build an invoice from scratch.
                    </Typography>
                </Box>

                {mode === 'create' && (
                    <Stack direction="row" spacing={1}>
                        <Button
                            variant={manualMode && !imageDataUrl ? 'contained' : 'outlined'}
                            size="small"
                            startIcon={<DescriptionOutlined />}
                            onClick={() => {
                                setManualMode((m) => !m);
                            }}
                        >
                            {manualMode && !imageDataUrl ? 'Show Scanner' : 'Create Manually (No Image)'}
                        </Button>
                    </Stack>
                )}
            </Stack>

            {/* Extraction Engine Selector Bar */}
            {(!manualMode || imageDataUrl) && (
                <Card sx={{ mb: 3 }}>
                    <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
                        <Stack
                            direction={{ xs: 'column', md: 'row' }}
                            justifyContent="space-between"
                            alignItems={{ xs: 'flex-start', md: 'center' }}
                            spacing={2}
                        >
                            <Box>
                                <Typography variant="subtitle2" fontWeight={700}>
                                    Extraction Engine
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {modeDescription}
                                </Typography>
                            </Box>

                            <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={2}>
                                <FormControlLabel
                                    control={
                                        <Switch
                                            size="small"
                                            checked={enhanceImage}
                                            onChange={(e) => setEnhanceImage(e.target.checked)}
                                        />
                                    }
                                    label={<Typography variant="caption" fontWeight={600}>Enhance Contrast</Typography>}
                                />

                                <ToggleButtonGroup
                                    value={extractionMode}
                                    exclusive
                                    size="small"
                                    color="primary"
                                    onChange={(_, val) => {
                                        if (val) setExtractionMode(val);
                                    }}
                                >
                                    <ToggleButton value="pattern">
                                        <DocumentScanner sx={{ fontSize: 16, mr: 0.75 }} />
                                        Pattern OCR
                                    </ToggleButton>
                                    <ToggleButton value="tesseract_ai">
                                        <AutoFixHigh sx={{ fontSize: 16, mr: 0.75 }} />
                                        OCR + AI
                                    </ToggleButton>
                                    <ToggleButton value="vision_ai">
                                        <AutoAwesome sx={{ fontSize: 16, mr: 0.75 }} />
                                        AI Vision Lens
                                    </ToggleButton>
                                </ToggleButtonGroup>

                                {imageDataUrl && !extracting && (
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        startIcon={<Refresh />}
                                        onClick={() => handleReExtract(extractionMode)}
                                    >
                                        Re-Extract
                                    </Button>
                                )}
                            </Stack>
                        </Stack>

                        {extractionMeta && (
                            <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', gap: 0.75 }}>
                                <Chip
                                    size="small"
                                    color={extractionMeta.aiUsed ? 'secondary' : 'primary'}
                                    label={
                                        extractionMeta.modeUsed === 'vision_ai'
                                            ? 'Engine: AI Vision Lens'
                                            : extractionMeta.modeUsed === 'tesseract_ai'
                                                ? 'Engine: Tesseract + AI'
                                                : 'Engine: Tesseract Pattern Parser'
                                    }
                                />
                                {typeof extractionMeta.confidence === 'number' && extractionMeta.confidence > 0 && (
                                    <Chip size="small" variant="outlined" label={`OCR Confidence: ${extractionMeta.confidence}%`} />
                                )}
                                {typeof extractionMeta.matchScore === 'number' && (
                                    <Chip size="small" variant="outlined" label={`Pattern Match: ${extractionMeta.matchScore}%`} />
                                )}
                                {extractionMeta.fallbackReason && (
                                    <Chip size="small" color="warning" variant="outlined" label={extractionMeta.fallbackReason} />
                                )}
                            </Stack>
                        )}
                    </CardContent>
                </Card>
            )}

            <Formik
                initialValues={formValues}
                validationSchema={validationSchema}
                enableReinitialize
                onSubmit={async (values, { setSubmitting }) => {
                    try {
                        const computedTotal =
                            Number(values.sub_total || 0) +
                            Number(values.cgst || 0) +
                            Number(values.sgst || 0) +
                            Number(values.igst || 0) +
                            Number(values.cess || 0);

                        const payload = {
                            ...values,
                            total: Math.round(computedTotal * 100) / 100,
                            extraction_method: extractionMeta?.modeUsed || (imageDataUrl ? extractionMode : 'manual'),
                        };

                        if (mode === 'edit' && initialInvoice?.id) {
                            const res = await axios.put(`/api/invoice/${initialInvoice.id}`, payload);
                            notify(res.data?.message || 'Invoice updated!', 'success');
                            setTimeout(() => router.push('/'), 700);
                        } else {
                            payload.image = uploadedBase64 || null;
                            const res = await axios.post('/api/invoice', payload);
                            notify(res.data?.message || 'Invoice saved!', 'success');
                            setTimeout(() => router.push('/'), 700);
                        }
                    } catch (error) {
                        console.error('Save invoice error:', error);
                        notify(error.response?.data?.message || 'Failed to save invoice', 'error');
                    } finally {
                        setSubmitting(false);
                    }
                }}
            >
                {({ values, isSubmitting, setFieldValue }) => {
                    const computedTotal =
                        Number(values.sub_total || 0) +
                        Number(values.cgst || 0) +
                        Number(values.sgst || 0) +
                        Number(values.igst || 0) +
                        Number(values.cess || 0);

                    const addLineItem = () => {
                        const next = [
                            ...(values.items || []),
                            { description: '', hsn: '', qty: 1, rate: 0, tax_rate: 18, amount: 0 },
                        ];
                        setFieldValue('items', next);
                    };

                    const updateLineItem = (idx, key, rawVal) => {
                        const next = [...(values.items || [])];
                        const item = { ...next[idx], [key]: rawVal };
                        if (key === 'qty' || key === 'rate') {
                            const q = Number(item.qty) || 0;
                            const r = Number(item.rate) || 0;
                            item.amount = Math.round(q * r * 100) / 100;
                        }
                        next[idx] = item;
                        setFieldValue('items', next);
                    };

                    const removeLineItem = (idx) => {
                        const next = (values.items || []).filter((_, i) => i !== idx);
                        setFieldValue('items', next);
                    };

                    const applyItemsToTotals = () => {
                        const items = values.items || [];
                        const subTotal = items.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
                        const totalTax = items.reduce(
                            (acc, it) => acc + ((Number(it.amount) || 0) * (Number(it.tax_rate) || 0)) / 100,
                            0
                        );
                        setFieldValue('sub_total', Math.round(subTotal * 100) / 100);
                        if (taxSplitType === 'igst') {
                            setFieldValue('igst', Math.round(totalTax * 100) / 100);
                            setFieldValue('cgst', 0);
                            setFieldValue('sgst', 0);
                        } else {
                            const half = Math.round((totalTax / 2) * 100) / 100;
                            setFieldValue('cgst', half);
                            setFieldValue('sgst', half);
                            setFieldValue('igst', 0);
                        }
                        notify('Applied line items & GST to invoice totals', 'success');
                    };

                    return (
                        <Form style={{ width: '100%' }}>
                            <FormikBridge
                                lensPickRequest={lensPickRequest}
                                onConsumedLensPick={() => setLensPickRequest(null)}
                            />

                            <Grid container spacing={3}>
                                {/* Left Column: Scanner & Google Lens Viewer */}
                                {(!manualMode || imageDataUrl) && (
                                    <Grid size={{ xs: 12, lg: 5 }}>
                                        <Card sx={{ height: '100%' }}>
                                            <CardContent sx={{ p: 2.5 }}>
                                                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                                                    <Stack direction="row" alignItems="center" spacing={1}>
                                                        <CenterFocusStrong color="primary" fontSize="small" />
                                                        <Typography variant="subtitle1" fontWeight={700}>
                                                            Invoice Scanner & Lens
                                                        </Typography>
                                                    </Stack>
                                                    {imageDataUrl && mode === 'create' && (
                                                        <Button
                                                            size="small"
                                                            color="error"
                                                            onClick={() => {
                                                                setImageDataUrl(null);
                                                                setUploadedBase64(null);
                                                                setOcrResult(null);
                                                                setExtractionMeta(null);
                                                            }}
                                                        >
                                                            Clear Image
                                                        </Button>
                                                    )}
                                                </Stack>

                                                {extracting ? (
                                                    <Box
                                                        sx={{
                                                            minHeight: 380,
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            justifyContent: 'center',
                                                            alignItems: 'center',
                                                            gap: 2,
                                                            p: 4,
                                                            borderRadius: 3,
                                                            bgcolor: '#f8fafc',
                                                            border: '1px dashed #cbd5e1',
                                                        }}
                                                    >
                                                        <Box sx={{ position: 'relative', display: 'inline-flex' }}>
                                                            <CircularProgress variant="determinate" value={100} size={76} sx={{ color: '#e2e8f0' }} />
                                                            <CircularProgress variant="determinate" value={processing} size={76} sx={{ position: 'absolute', left: 0 }} />
                                                            <Box
                                                                sx={{
                                                                    position: 'absolute',
                                                                    inset: 0,
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                }}
                                                            >
                                                                <Typography variant="subtitle2" fontWeight={700}>
                                                                    {processing}%
                                                                </Typography>
                                                            </Box>
                                                        </Box>
                                                        <Typography variant="body2" fontWeight={600} textAlign="center">
                                                            {statusText || 'Scanning invoice...'}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary" textAlign="center">
                                                            Building Google Lens text map & extracting invoice fields
                                                        </Typography>
                                                    </Box>
                                                ) : !imageDataUrl ? (
                                                    <Box
                                                        component="label"
                                                        onDrop={handleDrop}
                                                        onDragOver={(e) => {
                                                            e.preventDefault();
                                                            setDragActive(true);
                                                        }}
                                                        onDragLeave={() => setDragActive(false)}
                                                        sx={{
                                                            minHeight: 380,
                                                            border: '2px dashed',
                                                            borderColor: dragActive ? 'primary.main' : '#cbd5e1',
                                                            borderRadius: 3,
                                                            p: 4,
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            justifyContent: 'center',
                                                            alignItems: 'center',
                                                            textAlign: 'center',
                                                            cursor: 'pointer',
                                                            bgcolor: dragActive ? 'rgba(79, 70, 229, 0.06)' : '#f8fafc',
                                                            transition: 'all 0.2s ease',
                                                            '&:hover': {
                                                                borderColor: 'primary.main',
                                                                bgcolor: 'rgba(79, 70, 229, 0.04)',
                                                            },
                                                        }}
                                                    >
                                                        <input
                                                            type="file"
                                                            accept="image/*,application/pdf,.pdf"
                                                            hidden
                                                            onChange={(e) => processUploadedFile(e.target.files?.[0])}
                                                        />
                                                        <Box
                                                            sx={{
                                                                width: 64,
                                                                height: 64,
                                                                borderRadius: '50%',
                                                                bgcolor: 'rgba(79, 70, 229, 0.1)',
                                                                color: 'primary.main',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                mb: 2,
                                                            }}
                                                        >
                                                            <UploadFile fontSize="large" />
                                                        </Box>
                                                        <Typography variant="h6" gutterBottom>
                                                            Drop invoice image or PDF here
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 340, mb: 2 }}>
                                                            Upload an image or PDF invoice, drag & drop, or press <strong>Ctrl+V</strong> to paste a screenshot.
                                                        </Typography>
                                                        <Stack direction="row" spacing={1} flexWrap="wrap" justifyContent="center" gap={1}>
                                                            <Chip icon={<ContentPaste fontSize="small" />} label="Ctrl+V Paste" size="small" variant="outlined" />
                                                            <Chip label="PDF (Digital & Scanned)" size="small" color="primary" variant="outlined" />
                                                            <Chip label="JPG / PNG / WEBP" size="small" variant="outlined" />
                                                        </Stack>
                                                    </Box>
                                                ) : (
                                                    <Stack spacing={1.5}>
                                                        {ocrResult?.pages?.length > 1 && (
                                                            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                                                                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                                                                    PDF Pages ({ocrResult.totalPdfPages}):
                                                                </Typography>
                                                                {ocrResult.pages.map((pg, idx) => (
                                                                    <Chip
                                                                        key={pg.pageNumber}
                                                                        label={`Page ${pg.pageNumber}`}
                                                                        size="small"
                                                                        color={activePdfPage === idx ? 'primary' : 'default'}
                                                                        variant={activePdfPage === idx ? 'filled' : 'outlined'}
                                                                        onClick={() => setActivePdfPage(idx)}
                                                                        sx={{ cursor: 'pointer', fontSize: 11 }}
                                                                    />
                                                                ))}
                                                            </Stack>
                                                        )}
                                                        <LensImageViewer
                                                            imageSrc={ocrResult?.pages?.[activePdfPage]?.dataUrl || imageDataUrl}
                                                            ocrResult={
                                                                ocrResult?.pages?.[activePdfPage]
                                                                    ? {
                                                                        ...ocrResult,
                                                                        lines: ocrResult.pages[activePdfPage].lines,
                                                                        words: ocrResult.pages[activePdfPage].words,
                                                                    }
                                                                    : ocrResult
                                                            }
                                                            activeTargetField={activeTargetField}
                                                            onTargetFieldChange={setActiveTargetField}
                                                            onPickText={handleLensPick}
                                                            onNotify={(msg) => notify(msg, 'info')}
                                                        />

                                                        {!ocrResult && (
                                                            <Alert
                                                                severity="info"
                                                                action={
                                                                    <Button size="small" color="inherit" onClick={() => handleReExtract(extractionMode)}>
                                                                        Scan Now
                                                                    </Button>
                                                                }
                                                            >
                                                                Run OCR / Lens scan on this saved image to enable interactive Tap-to-Fill boxes.
                                                            </Alert>
                                                        )}
                                                    </Stack>
                                                )}
                                            </CardContent>
                                        </Card>
                                    </Grid>
                                )}

                                {/* Right Column: Invoice Details & Line Items Builder */}
                                <Grid size={{ xs: 12, lg: !manualMode || imageDataUrl ? 7 : 12 }}>
                                    <Card>
                                        <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                                            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2.5 }} flexWrap="wrap" gap={1}>
                                                <Box>
                                                    <Typography variant="h6">Invoice Details</Typography>
                                                    <Typography variant="caption" color="text.secondary">
                                                        Review extracted fields or fill them manually to generate your invoice
                                                    </Typography>
                                                </Box>
                                                <Stack direction="row" spacing={1}>
                                                    <Button
                                                        size="small"
                                                        variant="outlined"
                                                        startIcon={<PrintOutlined />}
                                                        onClick={() => setPreviewOpen(true)}
                                                    >
                                                        Preview / Print
                                                    </Button>
                                                </Stack>
                                            </Stack>

                                            <Grid
                                                container
                                                spacing={2}
                                                sx={{
                                                    '& .MuiFormLabel-root': {
                                                        fontSize: 12.5,
                                                        fontWeight: 600,
                                                        color: 'text.secondary',
                                                        mb: 0.5,
                                                        display: 'block',
                                                    },
                                                }}
                                            >
                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="invoice_no">Invoice Number *</FormLabel>
                                                    <Stack direction="row" spacing={1}>
                                                        <Field
                                                            component={FormikTextField}
                                                            name="invoice_no"
                                                            fullWidth
                                                            placeholder="e.g. INV-2026-001"
                                                            size="small"
                                                        />
                                                        <Tooltip title="Auto-generate Invoice Number">
                                                            <Button
                                                                size="small"
                                                                variant="outlined"
                                                                onClick={() => setFieldValue('invoice_no', `INV-${Date.now().toString().slice(-6)}`)}
                                                                sx={{ whiteSpace: 'nowrap', px: 1.5 }}
                                                            >
                                                                Auto
                                                            </Button>
                                                        </Tooltip>
                                                    </Stack>
                                                </Grid>

                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="invoice_date">Invoice Date</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        size="small"
                                                        type="date"
                                                        name="invoice_date"
                                                        fullWidth
                                                    />
                                                </Grid>

                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="company_name">Seller / Company Name</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="company_name"
                                                        placeholder="e.g. Gujarat Freight Tools"
                                                        size="small"
                                                        fullWidth
                                                    />
                                                </Grid>

                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="gst_no">Seller GSTIN (15 chars)</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="gst_no"
                                                        placeholder="e.g. 29AABCU9603R1ZM"
                                                        size="small"
                                                        fullWidth
                                                    />
                                                </Grid>

                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="invoice_type">Invoice Type</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="invoice_type"
                                                        size="small"
                                                        fullWidth
                                                        select
                                                    >
                                                        <MenuItem value="registered">Registered (GST)</MenuItem>
                                                        <MenuItem value="unregistered">Unregistered</MenuItem>
                                                    </Field>
                                                </Grid>

                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="state">State / Place of Supply</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="state"
                                                        size="small"
                                                        placeholder="Select or type state"
                                                        fullWidth
                                                        slotProps={{ htmlInput: { list: 'indian-states-list' } }}
                                                    />
                                                    <datalist id="indian-states-list">
                                                        {STATE_OPTIONS.map((st) => (
                                                            <option key={st} value={st} />
                                                        ))}
                                                    </datalist>
                                                </Grid>

                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="customer_name">Customer / Billed To</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="customer_name"
                                                        placeholder="Customer or buyer name"
                                                        size="small"
                                                        fullWidth
                                                    />
                                                </Grid>

                                                <Grid size={{ xs: 12, sm: 6 }}>
                                                    <FormLabel htmlFor="customer_address">Customer Address</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="customer_address"
                                                        placeholder="City, address, pincode"
                                                        size="small"
                                                        fullWidth
                                                    />
                                                </Grid>
                                            </Grid>

                                            <Divider sx={{ my: 3 }} />

                                            {/* Line Items Builder */}
                                            <Box sx={{ mb: 3 }}>
                                                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
                                                    <Box>
                                                        <Typography variant="subtitle1" fontWeight={700}>
                                                            Line Items ({(values.items || []).length})
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            Add items to build an invoice & auto-calculate GST, or leave empty for summary-only entry
                                                        </Typography>
                                                    </Box>
                                                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                        {(values.items || []).length > 0 && (
                                                            <>
                                                                <ToggleButtonGroup
                                                                    size="small"
                                                                    exclusive
                                                                    value={taxSplitType}
                                                                    onChange={(_, v) => v && setTaxSplitType(v)}
                                                                >
                                                                    <ToggleButton value="cgst_sgst" sx={{ py: 0.4, px: 1, fontSize: 11 }}>
                                                                        CGST + SGST
                                                                    </ToggleButton>
                                                                    <ToggleButton value="igst" sx={{ py: 0.4, px: 1, fontSize: 11 }}>
                                                                        IGST
                                                                    </ToggleButton>
                                                                </ToggleButtonGroup>
                                                                <Button size="small" variant="outlined" color="secondary" onClick={applyItemsToTotals}>
                                                                    Sync to Totals
                                                                </Button>
                                                            </>
                                                        )}
                                                        <Button size="small" variant="outlined" startIcon={<Add />} onClick={addLineItem}>
                                                            Add Item
                                                        </Button>
                                                    </Stack>
                                                </Stack>

                                                {(values.items || []).length > 0 && (
                                                    <Paper variant="outlined" sx={{ overflowX: 'auto', borderRadius: 2 }}>
                                                        <Table size="small">
                                                            <TableHead sx={{ bgcolor: '#f8fafc' }}>
                                                                <TableRow>
                                                                    <TableCell>Description</TableCell>
                                                                    <TableCell width={95}>HSN</TableCell>
                                                                    <TableCell width={80}>Qty</TableCell>
                                                                    <TableCell width={105}>Rate (₹)</TableCell>
                                                                    <TableCell width={85}>Tax %</TableCell>
                                                                    <TableCell width={110} align="right">Amount</TableCell>
                                                                    <TableCell width={44} />
                                                                </TableRow>
                                                            </TableHead>
                                                            <TableBody>
                                                                {values.items.map((item, idx) => (
                                                                    <TableRow key={idx}>
                                                                        <TableCell>
                                                                            <TextField
                                                                                size="small"
                                                                                fullWidth
                                                                                placeholder="Item or service"
                                                                                value={item.description || ''}
                                                                                onChange={(e) => updateLineItem(idx, 'description', e.target.value)}
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            <TextField
                                                                                size="small"
                                                                                fullWidth
                                                                                placeholder="HSN"
                                                                                value={item.hsn || ''}
                                                                                onChange={(e) => updateLineItem(idx, 'hsn', e.target.value)}
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            <TextField
                                                                                size="small"
                                                                                type="number"
                                                                                value={item.qty ?? 1}
                                                                                slotProps={{ htmlInput: { min: 0, step: 'any' } }}
                                                                                onChange={(e) => updateLineItem(idx, 'qty', e.target.value)}
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            <TextField
                                                                                size="small"
                                                                                type="number"
                                                                                value={item.rate ?? 0}
                                                                                slotProps={{ htmlInput: { min: 0, step: 'any' } }}
                                                                                onChange={(e) => updateLineItem(idx, 'rate', e.target.value)}
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            <TextField
                                                                                size="small"
                                                                                type="number"
                                                                                value={item.tax_rate ?? 0}
                                                                                slotProps={{ htmlInput: { min: 0, step: 'any' } }}
                                                                                onChange={(e) => updateLineItem(idx, 'tax_rate', e.target.value)}
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                                                            {formatInr(item.amount)}
                                                                        </TableCell>
                                                                        <TableCell align="center">
                                                                            <IconButton size="small" color="error" onClick={() => removeLineItem(idx)}>
                                                                                <DeleteOutline fontSize="small" />
                                                                            </IconButton>
                                                                        </TableCell>
                                                                    </TableRow>
                                                                ))}
                                                            </TableBody>
                                                        </Table>
                                                    </Paper>
                                                )}
                                            </Box>

                                            <Divider sx={{ my: 3 }} />

                                            {/* Tax & Amounts */}
                                            <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
                                                Tax & Amount Summary
                                            </Typography>

                                            <Grid
                                                container
                                                spacing={2}
                                                sx={{
                                                    '& .MuiFormLabel-root': {
                                                        fontSize: 12.5,
                                                        fontWeight: 600,
                                                        color: 'text.secondary',
                                                        mb: 0.5,
                                                        display: 'block',
                                                    },
                                                }}
                                            >
                                                <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                                                    <FormLabel htmlFor="sub_total">Sub Total (Taxable ₹)</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="sub_total"
                                                        placeholder="0.00"
                                                        size="small"
                                                        type="number"
                                                        slotProps={{ htmlInput: { min: 0, step: 'any' } }}
                                                        fullWidth
                                                    />
                                                </Grid>

                                                {[
                                                    { name: 'cgst', label: 'CGST (₹)' },
                                                    { name: 'sgst', label: 'SGST (₹)' },
                                                    { name: 'igst', label: 'IGST (₹)' },
                                                    { name: 'cess', label: 'CESS (₹)' },
                                                ].map((tax) => (
                                                    <Grid key={tax.name} size={{ xs: 12, sm: 6, md: 4 }}>
                                                        <FormLabel htmlFor={tax.name}>{tax.label}</FormLabel>
                                                        <ButtonGroup variant="outlined" size="small" sx={{ width: 1 }}>
                                                            <Field
                                                                component={FormikTextField}
                                                                name={tax.name}
                                                                placeholder="0.00"
                                                                size="small"
                                                                type="number"
                                                                slotProps={{ htmlInput: { min: 0, step: 'any' } }}
                                                                sx={{
                                                                    '& .MuiInputBase-root > fieldset': { borderRadius: '8px 0 0 8px !important' },
                                                                }}
                                                                fullWidth
                                                            />
                                                            <Button disabled sx={{ whiteSpace: 'nowrap', minWidth: 62, fontSize: 12 }}>
                                                                {taxRatePct(values[tax.name], values.sub_total)}%
                                                            </Button>
                                                        </ButtonGroup>
                                                    </Grid>
                                                ))}

                                                <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                                                    <FormLabel>Grand Total (₹)</FormLabel>
                                                    <Paper
                                                        variant="outlined"
                                                        sx={{
                                                            px: 1.5,
                                                            py: 0.85,
                                                            bgcolor: 'rgba(79, 70, 229, 0.06)',
                                                            borderColor: 'primary.light',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between',
                                                        }}
                                                    >
                                                        <Typography variant="subtitle1" fontWeight={800} color="primary">
                                                            {formatInr(computedTotal)}
                                                        </Typography>
                                                        <Chip label="Auto" size="small" color="primary" sx={{ height: 20, fontSize: 10 }} />
                                                    </Paper>
                                                </Grid>

                                                <Grid size={{ xs: 12 }}>
                                                    <FormLabel htmlFor="notes">Notes / Remarks</FormLabel>
                                                    <Field
                                                        component={FormikTextField}
                                                        name="notes"
                                                        placeholder="Optional payment terms, bank details, or notes..."
                                                        size="small"
                                                        multiline
                                                        rows={2}
                                                        fullWidth
                                                    />
                                                </Grid>
                                            </Grid>

                                            <Stack
                                                direction={{ xs: 'column', sm: 'row' }}
                                                justifyContent="flex-end"
                                                spacing={1.5}
                                                sx={{ mt: 3.5 }}
                                            >
                                                <Button component={Link} href="/" color="inherit" variant="outlined">
                                                    Cancel
                                                </Button>
                                                <Button
                                                    variant="outlined"
                                                    startIcon={<PictureAsPdfOutlined />}
                                                    onClick={() => downloadInvoicePdf({ ...values, total: computedTotal })}
                                                >
                                                    Download PDF
                                                </Button>
                                                <Button
                                                    variant="outlined"
                                                    startIcon={<PrintOutlined />}
                                                    onClick={() => setPreviewOpen(true)}
                                                >
                                                    Preview Invoice
                                                </Button>
                                                <Button
                                                    variant="contained"
                                                    color="primary"
                                                    type="submit"
                                                    disabled={isSubmitting}
                                                    startIcon={<SaveOutlined />}
                                                    sx={{ px: 3 }}
                                                >
                                                    {isSubmitting
                                                        ? 'Saving...'
                                                        : mode === 'edit'
                                                            ? 'Update Invoice'
                                                            : 'Save Invoice'}
                                                </Button>
                                            </Stack>
                                        </CardContent>
                                    </Card>
                                </Grid>
                            </Grid>

                            <InvoicePreviewDialog
                                open={previewOpen}
                                onClose={() => setPreviewOpen(false)}
                                invoice={{ ...values, total: computedTotal }}
                            />
                        </Form>
                    );
                }}
            </Formik>

            <Snackbar
                open={toast.open}
                autoHideDuration={4500}
                onClose={() => setToast((t) => ({ ...t, open: false }))}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            >
                <Alert
                    onClose={() => setToast((t) => ({ ...t, open: false }))}
                    severity={toast.severity}
                    variant="filled"
                    sx={{ width: '100%' }}
                >
                    {toast.message}
                </Alert>
            </Snackbar>
        </Container>
    );
}
