"use client";

import React, { useState } from 'react';
import {
    Box,
    Chip,
    IconButton,
    Paper,
    Stack,
    Tab,
    Tabs,
    Tooltip,
    Typography,
    Button,
    Switch,
    FormControlLabel,
} from '@mui/material';
import {
    CenterFocusStrong,
    ContentCopy,
    ZoomIn,
    ZoomOut,
    RestartAlt,
    TouchApp,
    TextSnippetOutlined,
    ViewModuleOutlined,
} from '@mui/icons-material';

export const LENS_TARGET_FIELDS = [
    { key: '', label: 'Copy Mode' },
    { key: 'invoice_no', label: 'Invoice No' },
    { key: 'invoice_date', label: 'Date' },
    { key: 'gst_no', label: 'GSTIN' },
    { key: 'company_name', label: 'Company' },
    { key: 'customer_name', label: 'Customer' },
    { key: 'state', label: 'State' },
    { key: 'sub_total', label: 'Sub Total' },
    { key: 'cgst', label: 'CGST' },
    { key: 'sgst', label: 'SGST' },
    { key: 'igst', label: 'IGST' },
    { key: 'total', label: 'Total' },
];

export default function LensImageViewer({
    imageSrc,
    ocrResult,
    activeTargetField = '',
    onTargetFieldChange,
    onPickText,
    onNotify,
}) {
    const [tab, setTab] = useState(0);
    const [zoom, setZoom] = useState(1);
    const [showOverlay, setShowOverlay] = useState(true);
    const [boxGranularity, setBoxGranularity] = useState('words'); // 'words' | 'lines'
    const [hoveredId, setHoveredId] = useState(null);

    if (!imageSrc) return null;

    const boxes = boxGranularity === 'lines'
        ? (ocrResult?.lines || [])
        : (ocrResult?.words || []);

    const handleBoxClick = async (text) => {
        if (!text) return;
        if (activeTargetField && onPickText) {
            onPickText(activeTargetField, text);
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            onNotify?.(`Copied "${text}" to clipboard`);
        } catch {
            onNotify?.(`Selected: ${text}`);
        }
    };

    const handleCopyFullText = async () => {
        const fullText = ocrResult?.text || '';
        if (!fullText) return;
        try {
            await navigator.clipboard.writeText(fullText);
            onNotify?.('Copied full OCR text to clipboard');
        } catch {
            onNotify?.('Unable to copy text');
        }
    };

    return (
        <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', bgcolor: '#fff' }}>
            {/* Top Toolbar */}
            <Box
                sx={{
                    px: 2,
                    py: 1,
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 1,
                    bgcolor: '#f8fafc',
                }}
            >
                <Tabs
                    value={tab}
                    onChange={(_, v) => setTab(v)}
                    sx={{ minHeight: 36, '& .MuiTab-root': { minHeight: 36, py: 0.5, fontSize: 13 } }}
                >
                    <Tab icon={<CenterFocusStrong sx={{ fontSize: 16 }} />} iconPosition="start" label="Lens View" />
                    <Tab
                        icon={<TextSnippetOutlined sx={{ fontSize: 16 }} />}
                        iconPosition="start"
                        label={`OCR Text${ocrResult?.lines?.length ? ` (${ocrResult.lines.length})` : ''}`}
                    />
                </Tabs>

                {tab === 0 && (
                    <Stack direction="row" alignItems="center" spacing={0.5}>
                        {boxes.length > 0 && (
                            <>
                                <FormControlLabel
                                    control={
                                        <Switch
                                            size="small"
                                            checked={showOverlay}
                                            onChange={(e) => setShowOverlay(e.target.checked)}
                                        />
                                    }
                                    label={<Typography variant="caption" fontWeight={600}>Lens Boxes</Typography>}
                                    sx={{ mr: 1 }}
                                />
                                <Tooltip title={boxGranularity === 'words' ? 'Switch to Line boxes' : 'Switch to Word boxes'}>
                                    <Chip
                                        size="small"
                                        icon={<ViewModuleOutlined sx={{ fontSize: 14 }} />}
                                        label={boxGranularity === 'words' ? 'Words' : 'Lines'}
                                        onClick={() => setBoxGranularity((g) => (g === 'words' ? 'lines' : 'words'))}
                                        variant="outlined"
                                        sx={{ cursor: 'pointer', fontSize: 11 }}
                                    />
                                </Tooltip>
                            </>
                        )}
                        <Tooltip title="Zoom Out">
                            <span>
                                <IconButton size="small" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}>
                                    <ZoomOut fontSize="small" />
                                </IconButton>
                            </span>
                        </Tooltip>
                        <Typography variant="caption" sx={{ minWidth: 38, textAlign: 'center', fontWeight: 600 }}>
                            {Math.round(zoom * 100)}%
                        </Typography>
                        <Tooltip title="Zoom In">
                            <span>
                                <IconButton size="small" disabled={zoom >= 2.5} onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}>
                                    <ZoomIn fontSize="small" />
                                </IconButton>
                            </span>
                        </Tooltip>
                        {zoom > 1 && (
                            <Tooltip title="Reset Zoom">
                                <IconButton size="small" onClick={() => setZoom(1)}>
                                    <RestartAlt fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        )}
                    </Stack>
                )}
            </Box>

            {/* Google Lens Click-to-Fill Bar */}
            {ocrResult && (boxes.length > 0 || ocrResult.lines?.length > 0) && (
                <Box
                    sx={{
                        px: 2,
                        py: 1,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        bgcolor: activeTargetField ? 'rgba(79, 70, 229, 0.05)' : '#ffffff',
                    }}
                >
                    <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.75 }}>
                        <TouchApp sx={{ fontSize: 16, color: 'primary.main' }} />
                        <Typography variant="caption" color="text.secondary" fontWeight={600}>
                            {activeTargetField
                                ? `Lens Tap-to-Fill active: Click any highlighted text on the invoice to fill "${LENS_TARGET_FIELDS.find((f) => f.key === activeTargetField)?.label}"`
                                : 'Google Lens Mode: Select a field below, then tap text on the invoice to fill it'}
                        </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                        {LENS_TARGET_FIELDS.map((field) => {
                            const selected = activeTargetField === field.key;
                            return (
                                <Chip
                                    key={field.key || 'copy'}
                                    label={field.label}
                                    size="small"
                                    color={selected ? 'primary' : 'default'}
                                    variant={selected ? 'filled' : 'outlined'}
                                    onClick={() => onTargetFieldChange?.(field.key)}
                                    sx={{ fontSize: 11, height: 24, cursor: 'pointer' }}
                                />
                            );
                        })}
                    </Stack>
                </Box>
            )}

            {/* Tab 0: Interactive Lens Image */}
            {tab === 0 && (
                <Box
                    sx={{
                        p: 1.5,
                        maxHeight: 620,
                        overflow: 'auto',
                        bgcolor: '#f1f5f9',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'flex-start',
                    }}
                >
                    <Box
                        sx={{
                            position: 'relative',
                            width: `${zoom * 100}%`,
                            maxWidth: zoom === 1 ? '100%' : 'none',
                            transition: 'width 0.15s ease',
                            borderRadius: 1.5,
                            overflow: 'hidden',
                            boxShadow: '0 2px 10px rgba(15, 23, 42, 0.1)',
                            bgcolor: '#fff',
                        }}
                    >
                        <Box
                            component="img"
                            src={imageSrc}
                            alt="Scanned invoice"
                            sx={{
                                display: 'block',
                                width: '100%',
                                height: 'auto',
                                userSelect: 'none',
                            }}
                        />

                        {showOverlay && boxes.map((item) => (
                            <Tooltip
                                key={item.id}
                                title={
                                    <Box>
                                        <Typography variant="caption" display="block" fontWeight={700}>
                                            {item.text}
                                        </Typography>
                                        <Typography variant="caption" sx={{ opacity: 0.85 }}>
                                            {activeTargetField ? 'Click to fill field' : 'Click to copy'} • {item.confidence}% conf
                                        </Typography>
                                    </Box>
                                }
                                arrow
                                placement="top"
                            >
                                <Box
                                    onClick={() => handleBoxClick(item.text)}
                                    onMouseEnter={() => setHoveredId(item.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    sx={{
                                        position: 'absolute',
                                        left: `${item.normBox.xPct}%`,
                                        top: `${item.normBox.yPct}%`,
                                        width: `${Math.max(item.normBox.wPct, 0.8)}%`,
                                        height: `${Math.max(item.normBox.hPct, 0.8)}%`,
                                        cursor: 'pointer',
                                        borderRadius: '3px',
                                        border: hoveredId === item.id
                                            ? '1.5px solid #4f46e5'
                                            : '1px solid rgba(79, 70, 229, 0.45)',
                                        bgcolor: hoveredId === item.id
                                            ? 'rgba(79, 70, 229, 0.25)'
                                            : 'rgba(56, 189, 248, 0.14)',
                                        transition: 'all 0.1s ease',
                                    }}
                                />
                            </Tooltip>
                        ))}
                    </Box>
                </Box>
            )}

            {/* Tab 1: Raw / Spatial Extracted OCR Text */}
            {tab === 1 && (
                <Box sx={{ p: 2, maxHeight: 580, overflow: 'auto' }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                        <Typography variant="subtitle2" fontWeight={700}>
                            Extracted OCR Lines {ocrResult?.confidence ? `(Avg. Confidence: ${ocrResult.confidence}%)` : ''}
                        </Typography>
                        <Button
                            size="small"
                            variant="outlined"
                            startIcon={<ContentCopy fontSize="small" />}
                            onClick={handleCopyFullText}
                            disabled={!ocrResult?.text}
                        >
                            Copy All
                        </Button>
                    </Stack>

                    {ocrResult?.spatialLines?.length > 0 ? (
                        <Stack spacing={0.75}>
                            {ocrResult.spatialLines.map((line, idx) => (
                                <Paper
                                    key={idx}
                                    variant="outlined"
                                    onClick={() => handleBoxClick(line)}
                                    sx={{
                                        px: 1.5,
                                        py: 0.75,
                                        cursor: 'pointer',
                                        fontFamily: 'var(--font-geist-mono), monospace',
                                        fontSize: 12.5,
                                        bgcolor: '#f8fafc',
                                        '&:hover': {
                                            bgcolor: 'rgba(79, 70, 229, 0.08)',
                                            borderColor: 'primary.main',
                                        },
                                    }}
                                >
                                    {line}
                                </Paper>
                            ))}
                        </Stack>
                    ) : (
                        <Typography variant="body2" color="text.secondary">
                            {ocrResult?.text || 'No OCR text extracted yet. Upload an invoice image and run extraction.'}
                        </Typography>
                    )}
                </Box>
            )}
        </Paper>
    );
}
