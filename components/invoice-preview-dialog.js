"use client";

import React from 'react';
import {
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Grid,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import { PrintOutlined, Close, DownloadOutlined, PictureAsPdfOutlined } from '@mui/icons-material';
import moment from 'moment';
import { downloadInvoicePdf } from '@/utils/pdf-generator';

const formatCurrency = (val) => {
    const num = Number(val) || 0;
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function InvoicePreviewDialog({ open, onClose, invoice }) {
    if (!invoice) return null;

    const subTotal = Number(invoice.sub_total) || 0;
    const cgst = Number(invoice.cgst) || 0;
    const sgst = Number(invoice.sgst) || 0;
    const igst = Number(invoice.igst) || 0;
    const cess = Number(invoice.cess) || 0;
    const computedTotal = subTotal + cgst + sgst + igst + cess;
    const items = Array.isArray(invoice.items) ? invoice.items : [];

    const handleDownloadJson = () => {
        const blob = new Blob([JSON.stringify(invoice, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${invoice.invoice_no || 'invoice'}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
            <DialogTitle className="no-print" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="h6" fontWeight={700}>Invoice Preview</Typography>
                <Chip
                    label={invoice.invoice_type === 'registered' ? 'GST Registered' : 'Unregistered'}
                    color={invoice.invoice_type === 'registered' ? 'success' : 'default'}
                    size="small"
                />
            </DialogTitle>

            <DialogContent dividers sx={{ bgcolor: '#f8fafc', p: { xs: 1.5, sm: 3 } }}>
                <Paper
                    className="printable-invoice-area"
                    elevation={0}
                    sx={{ p: { xs: 2, sm: 4 }, border: '1px solid #e2e8f0', borderRadius: 2, bgcolor: '#fff' }}
                >
                    {/* Invoice Header */}
                    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 3 }}>
                        <Box>
                            <Typography variant="overline" color="primary" fontWeight={700} letterSpacing={1.2}>
                                TAX INVOICE
                            </Typography>
                            <Typography variant="h5" fontWeight={800} sx={{ mt: 0.5 }}>
                                {invoice.company_name || 'Your Business Name'}
                            </Typography>
                            {invoice.gst_no && (
                                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                                    GSTIN: <strong>{invoice.gst_no}</strong>
                                </Typography>
                            )}
                            {invoice.state && (
                                <Typography variant="body2" color="text.secondary">
                                    State / Place of Supply: <strong>{invoice.state}</strong>
                                </Typography>
                            )}
                        </Box>

                        <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
                            <Typography variant="body2" color="text.secondary">Invoice Number</Typography>
                            <Typography variant="h6" fontWeight={700}>{invoice.invoice_no || '-'}</Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                Invoice Date:{' '}
                                <strong>
                                    {invoice.invoice_date && moment(invoice.invoice_date).isValid()
                                        ? moment(invoice.invoice_date).format('DD MMM YYYY')
                                        : '-'}
                                </strong>
                            </Typography>
                        </Box>
                    </Stack>

                    <Divider sx={{ my: 2.5 }} />

                    {/* Bill To */}
                    {(invoice.customer_name || invoice.customer_address) && (
                        <Box sx={{ mb: 3, p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <Typography variant="caption" color="text.secondary" fontWeight={700} textTransform="uppercase">
                                Billed To
                            </Typography>
                            <Typography variant="subtitle1" fontWeight={700} sx={{ mt: 0.25 }}>
                                {invoice.customer_name || 'Customer'}
                            </Typography>
                            {invoice.customer_address && (
                                <Typography variant="body2" color="text.secondary">
                                    {invoice.customer_address}
                                </Typography>
                            )}
                        </Box>
                    )}

                    {/* Line Items Table */}
                    <Table size="small" sx={{ mb: 3, '& th': { bgcolor: '#f1f5f9', fontWeight: 700 } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell>#</TableCell>
                                <TableCell>Description</TableCell>
                                <TableCell>HSN/SAC</TableCell>
                                <TableCell align="right">Qty</TableCell>
                                <TableCell align="right">Rate</TableCell>
                                <TableCell align="right">Amount</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {items.length > 0 ? (
                                items.map((item, idx) => (
                                    <TableRow key={idx}>
                                        <TableCell>{idx + 1}</TableCell>
                                        <TableCell>{item.description || 'Item'}</TableCell>
                                        <TableCell>{item.hsn || '-'}</TableCell>
                                        <TableCell align="right">{Number(item.qty) || 1}</TableCell>
                                        <TableCell align="right">{formatCurrency(item.rate)}</TableCell>
                                        <TableCell align="right">{formatCurrency(item.amount)}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell>1</TableCell>
                                    <TableCell>Invoice Goods / Services Summary</TableCell>
                                    <TableCell>-</TableCell>
                                    <TableCell align="right">1</TableCell>
                                    <TableCell align="right">{formatCurrency(subTotal)}</TableCell>
                                    <TableCell align="right">{formatCurrency(subTotal)}</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>

                    {/* Totals Summary */}
                    <Grid container justifyContent="flex-end">
                        <Grid size={{ xs: 12, sm: 6, md: 5 }}>
                            <Stack spacing={1} sx={{ p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <Stack direction="row" justifyContent="space-between">
                                    <Typography variant="body2" color="text.secondary">Sub Total (Taxable)</Typography>
                                    <Typography variant="body2" fontWeight={600}>{formatCurrency(subTotal)}</Typography>
                                </Stack>
                                {cgst > 0 && (
                                    <Stack direction="row" justifyContent="space-between">
                                        <Typography variant="body2" color="text.secondary">
                                            CGST {subTotal > 0 ? `(${((cgst / subTotal) * 100).toFixed(1)}%)` : ''}
                                        </Typography>
                                        <Typography variant="body2">{formatCurrency(cgst)}</Typography>
                                    </Stack>
                                )}
                                {sgst > 0 && (
                                    <Stack direction="row" justifyContent="space-between">
                                        <Typography variant="body2" color="text.secondary">
                                            SGST {subTotal > 0 ? `(${((sgst / subTotal) * 100).toFixed(1)}%)` : ''}
                                        </Typography>
                                        <Typography variant="body2">{formatCurrency(sgst)}</Typography>
                                    </Stack>
                                )}
                                {igst > 0 && (
                                    <Stack direction="row" justifyContent="space-between">
                                        <Typography variant="body2" color="text.secondary">
                                            IGST {subTotal > 0 ? `(${((igst / subTotal) * 100).toFixed(1)}%)` : ''}
                                        </Typography>
                                        <Typography variant="body2">{formatCurrency(igst)}</Typography>
                                    </Stack>
                                )}
                                {cess > 0 && (
                                    <Stack direction="row" justifyContent="space-between">
                                        <Typography variant="body2" color="text.secondary">CESS</Typography>
                                        <Typography variant="body2">{formatCurrency(cess)}</Typography>
                                    </Stack>
                                )}
                                <Divider />
                                <Stack direction="row" justifyContent="space-between" alignItems="center">
                                    <Typography variant="subtitle1" fontWeight={800}>Grand Total</Typography>
                                    <Typography variant="h6" fontWeight={800} color="primary">
                                        {formatCurrency(computedTotal)}
                                    </Typography>
                                </Stack>
                            </Stack>
                        </Grid>
                    </Grid>

                    {invoice.notes && (
                        <Box sx={{ mt: 3, pt: 2, borderTop: '1px dashed #cbd5e1' }}>
                            <Typography variant="caption" color="text.secondary" fontWeight={700}>Notes / Terms</Typography>
                            <Typography variant="body2" color="text.secondary">{invoice.notes}</Typography>
                        </Box>
                    )}
                </Paper>
            </DialogContent>

            <DialogActions className="no-print" sx={{ px: 3, py: 2, flexWrap: 'wrap', gap: 1 }}>
                <Button onClick={handleDownloadJson} startIcon={<DownloadOutlined />} color="inherit">
                    Export JSON
                </Button>
                <Button onClick={onClose} startIcon={<Close />} color="inherit">
                    Close
                </Button>
                <Button
                    onClick={() => downloadInvoicePdf(invoice)}
                    variant="outlined"
                    color="primary"
                    startIcon={<PictureAsPdfOutlined />}
                >
                    Download PDF
                </Button>
                <Button onClick={() => window.print()} variant="contained" startIcon={<PrintOutlined />}>
                    Print
                </Button>
            </DialogActions>
        </Dialog>
    );
}
