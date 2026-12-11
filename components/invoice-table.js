"use client";

import * as React from 'react';
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Grid,
    IconButton,
    Paper,
    Snackbar,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableFooter,
    TableHead,
    TablePagination,
    TableRow,
    Tooltip,
    Typography,
} from '@mui/material';
import Link from 'next/link';
import {
    Add,
    DeleteOutline,
    DocumentScannerOutlined,
    DownloadOutlined,
    EditOutlined,
    PictureAsPdfOutlined,
    PrintOutlined,
    ReceiptLongOutlined,
    VerifiedOutlined,
    AccountBalanceWalletOutlined,
    PercentOutlined,
} from '@mui/icons-material';
import SearchBar from './search-bar';
import InvoicePreviewDialog from './invoice-preview-dialog';
import { downloadInvoicePdf } from '@/utils/pdf-generator';
import moment from 'moment';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import axios from 'axios';

const formatCurrency = (val) => {
    const num = Number(val) || 0;
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const METHOD_LABELS = {
    pattern: { label: 'Pattern OCR', color: 'primary' },
    tesseract_ai: { label: 'OCR + AI', color: 'secondary' },
    vision_ai: { label: 'AI Vision', color: 'info' },
    manual: { label: 'Manual', color: 'default' },
};

const InvoiceTable = ({ data }) => {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const page = searchParams.get('page') ? Math.max(0, Number(searchParams.get('page')) - 1) : 0;
    const activeType = searchParams.get('type') || 'all';

    const [previewInvoice, setPreviewInvoice] = React.useState(null);
    const [deleteTarget, setDeleteTarget] = React.useState(null);
    const [deleting, setDeleting] = React.useState(false);
    const [toast, setToast] = React.useState({ open: false, severity: 'success', message: '' });

    const invoices = data?.invoices || [];
    const stats = data?.stats || {
        totalCount: data?.total || 0,
        totalAmount: 0,
        totalTax: 0,
        registeredCount: 0,
    };

    const handlePageChange = (_, newPage) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', String(newPage + 1));
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleTypeFilter = (typeVal) => {
        const params = new URLSearchParams(searchParams.toString());
        if (typeVal === 'all') {
            params.delete('type');
        } else {
            params.set('type', typeVal);
        }
        params.set('page', '1');
        const qs = params.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname);
    };

    const handleDeleteConfirm = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await axios.delete(`/api/invoice/${deleteTarget.id}`);
            setToast({ open: true, severity: 'success', message: `Deleted invoice ${deleteTarget.invoice_no}` });
            setDeleteTarget(null);
            router.refresh();
        } catch (error) {
            setToast({
                open: true,
                severity: 'error',
                message: error.response?.data?.message || 'Failed to delete invoice',
            });
        } finally {
            setDeleting(false);
        }
    };

    const handleExportCsv = () => {
        if (!invoices.length) return;
        const headers = ['Invoice No', 'Date', 'Company', 'GSTIN', 'Type', 'State', 'Sub Total', 'CGST', 'SGST', 'IGST', 'CESS', 'Total'];
        const rows = invoices.map((inv) => [
            inv.invoice_no || '',
            inv.invoice_date && moment(inv.invoice_date).isValid() ? moment(inv.invoice_date).format('YYYY-MM-DD') : '',
            inv.company_name || '',
            inv.gst_no || '',
            inv.invoice_type || '',
            inv.state || '',
            Number(inv.sub_total) || 0,
            Number(inv.cgst) || 0,
            Number(inv.sgst) || 0,
            Number(inv.igst) || 0,
            Number(inv.cess) || 0,
            Number(inv.total) || 0,
        ]);
        const csv = [headers, ...rows]
            .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `invoices-export-${moment().format('YYYYMMDD')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const renderTaxCell = (amount, subTotal) => {
        const amt = Number(amount) || 0;
        const sub = Number(subTotal) || 0;
        if (amt === 0) {
            return <Typography variant="caption" color="text.disabled">-</Typography>;
        }
        return (
            <Box>
                <Typography variant="body2" fontWeight={600} fontSize={12.5}>
                    {formatCurrency(amt)}
                </Typography>
                {sub > 0 && (
                    <Typography variant="caption" color="text.secondary" fontSize={10.5}>
                        {((amt / sub) * 100).toFixed(1)}%
                    </Typography>
                )}
            </Box>
        );
    };

    return (
        <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
            {/* Summary KPI Cards */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                {[
                    {
                        label: 'Total Invoices',
                        value: stats.totalCount,
                        icon: <ReceiptLongOutlined />,
                        color: '#4f46e5',
                        bg: 'rgba(79, 70, 229, 0.1)',
                    },
                    {
                        label: 'Total Invoice Value',
                        value: formatCurrency(stats.totalAmount),
                        icon: <AccountBalanceWalletOutlined />,
                        color: '#10b981',
                        bg: 'rgba(16, 185, 129, 0.1)',
                    },
                    {
                        label: 'Total GST Collected',
                        value: formatCurrency(stats.totalTax),
                        icon: <PercentOutlined />,
                        color: '#0ea5e9',
                        bg: 'rgba(14, 165, 233, 0.1)',
                    },
                    {
                        label: 'GST Registered',
                        value: `${stats.registeredCount} / ${stats.totalCount}`,
                        icon: <VerifiedOutlined />,
                        color: '#f59e0b',
                        bg: 'rgba(245, 158, 11, 0.12)',
                    },
                ].map((stat) => (
                    <Grid key={stat.label} size={{ xs: 12, sm: 6, md: 3 }}>
                        <Card>
                            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2, '&:last-child': { pb: 2 } }}>
                                <Box
                                    sx={{
                                        width: 44,
                                        height: 44,
                                        borderRadius: 2.5,
                                        bgcolor: stat.bg,
                                        color: stat.color,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexShrink: 0,
                                    }}
                                >
                                    {stat.icon}
                                </Box>
                                <Box>
                                    <Typography variant="caption" color="text.secondary" fontWeight={600}>
                                        {stat.label}
                                    </Typography>
                                    <Typography variant="h6" fontWeight={800}>
                                        {stat.value}
                                    </Typography>
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                ))}
            </Grid>

            {/* Main Table Card */}
            <Card>
                <Box
                    sx={{
                        display: 'flex',
                        gap: 1.5,
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        borderBottom: 1,
                        borderColor: 'divider',
                        p: 2,
                    }}
                >
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ flexGrow: 1 }}>
                        <SearchBar />
                        <Stack direction="row" spacing={0.75}>
                            {[
                                { key: 'all', label: 'All' },
                                { key: 'registered', label: 'Registered' },
                                { key: 'unregistered', label: 'Unregistered' },
                            ].map((tab) => (
                                <Chip
                                    key={tab.key}
                                    label={tab.label}
                                    size="small"
                                    color={activeType === tab.key ? 'primary' : 'default'}
                                    variant={activeType === tab.key ? 'filled' : 'outlined'}
                                    onClick={() => handleTypeFilter(tab.key)}
                                    sx={{ cursor: 'pointer', fontWeight: 600 }}
                                />
                            ))}
                        </Stack>
                    </Stack>

                    <Stack direction="row" spacing={1}>
                        <Button
                            variant="outlined"
                            size="small"
                            color="inherit"
                            disabled={!invoices.length}
                            onClick={handleExportCsv}
                            startIcon={<DownloadOutlined />}
                        >
                            Export CSV
                        </Button>
                        <Button
                            variant="contained"
                            color="primary"
                            LinkComponent={Link}
                            href="/invoice/create"
                            startIcon={<Add />}
                        >
                            Create / Scan Invoice
                        </Button>
                    </Stack>
                </Box>

                <TableContainer sx={{ maxHeight: { xs: 'calc(100vh - 340px)', md: 'calc(100vh - 290px)' } }}>
                    <Table stickyHeader sx={tableStyle}>
                        <TableHead>
                            <TableRow sx={tableHeadStyle}>
                                <TableCell>Invoice</TableCell>
                                <TableCell>Company / Customer</TableCell>
                                <TableCell>GSTIN & State</TableCell>
                                <TableCell align="center">Type</TableCell>
                                <TableCell align="right">CGST</TableCell>
                                <TableCell align="right">SGST</TableCell>
                                <TableCell align="right">IGST</TableCell>
                                <TableCell align="right">Sub Total</TableCell>
                                <TableCell align="right">Total</TableCell>
                                <TableCell>Created</TableCell>
                                <TableCell align="center">Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {invoices.length > 0 ? (
                                invoices.map((invoice) => {
                                    const invDate = invoice.invoice_date && moment(invoice.invoice_date).isValid()
                                        ? moment(invoice.invoice_date).format('DD MMM YYYY')
                                        : 'No date';
                                    const createdDate = invoice.created_at && moment(invoice.created_at).isValid()
                                        ? moment(invoice.created_at).format('DD MMM YYYY')
                                        : '-';
                                    const methodInfo = METHOD_LABELS[invoice.extraction_method] || null;

                                    return (
                                        <TableRow key={invoice.id} hover>
                                            <TableCell>
                                                <Typography variant="body2" fontWeight={700} fontSize={13}>
                                                    {invoice.invoice_no || '-'}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {invDate}
                                                </Typography>
                                            </TableCell>

                                            <TableCell sx={{ maxWidth: 220 }}>
                                                <Typography variant="body2" fontWeight={600} fontSize={13} noWrap>
                                                    {invoice.company_name || '-'}
                                                </Typography>
                                                {invoice.customer_name && (
                                                    <Typography variant="caption" color="text.secondary" noWrap display="block">
                                                        To: {invoice.customer_name}
                                                    </Typography>
                                                )}
                                            </TableCell>

                                            <TableCell>
                                                <Typography variant="body2" fontSize={12.5} fontFamily="var(--font-geist-mono), monospace">
                                                    {invoice.gst_no || '-'}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {invoice.state || '-'}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center">
                                                <Stack spacing={0.5} alignItems="center">
                                                    <Chip
                                                        sx={{ textTransform: 'capitalize', height: 22, fontSize: 11, fontWeight: 600 }}
                                                        label={invoice.invoice_type || 'unregistered'}
                                                        size="small"
                                                        color={invoice.invoice_type === 'registered' ? 'success' : 'default'}
                                                        variant={invoice.invoice_type === 'registered' ? 'filled' : 'outlined'}
                                                    />
                                                    {methodInfo && (
                                                        <Typography variant="caption" color="text.secondary" fontSize={10}>
                                                            {methodInfo.label}
                                                        </Typography>
                                                    )}
                                                </Stack>
                                            </TableCell>

                                            <TableCell align="right">{renderTaxCell(invoice.cgst, invoice.sub_total)}</TableCell>
                                            <TableCell align="right">{renderTaxCell(invoice.sgst, invoice.sub_total)}</TableCell>
                                            <TableCell align="right">{renderTaxCell(invoice.igst, invoice.sub_total)}</TableCell>

                                            <TableCell align="right">
                                                <Typography variant="body2" fontSize={13}>
                                                    {formatCurrency(invoice.sub_total)}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="right">
                                                <Typography variant="body2" fontWeight={700} color="primary" fontSize={13.5}>
                                                    {formatCurrency(invoice.total)}
                                                </Typography>
                                            </TableCell>

                                            <TableCell>
                                                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                                                    {createdDate}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center">
                                                <Stack direction="row" spacing={0.25} justifyContent="center">
                                                    <Tooltip title="Download PDF">
                                                        <IconButton size="small" color="secondary" onClick={() => downloadInvoicePdf(invoice)}>
                                                            <PictureAsPdfOutlined fontSize="small" />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Preview & Print Invoice">
                                                        <IconButton size="small" color="primary" onClick={() => setPreviewInvoice(invoice)}>
                                                            <PrintOutlined fontSize="small" />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Edit / Lens Inspect">
                                                        <IconButton size="small" color="info" href={`/invoice/edit/${invoice.id}`} LinkComponent={Link}>
                                                            <EditOutlined fontSize="small" />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Delete Invoice">
                                                        <IconButton size="small" color="error" onClick={() => setDeleteTarget(invoice)}>
                                                            <DeleteOutline fontSize="small" />
                                                        </IconButton>
                                                    </Tooltip>
                                                </Stack>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={11} align="center" sx={{ py: 8, bgcolor: '#fff' }}>
                                        <Box sx={{ maxWidth: 420, mx: 'auto', textAlign: 'center' }}>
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
                                                    mx: 'auto',
                                                    mb: 2,
                                                }}
                                            >
                                                <DocumentScannerOutlined fontSize="large" />
                                            </Box>
                                            <Typography variant="h6" gutterBottom>
                                                No Invoices Found
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                                                Upload an invoice image to extract data with Tesseract.js, Google Lens Tap-to-Fill, or AI — or build a new invoice manually.
                                            </Typography>
                                            <Button variant="contained" component={Link} href="/invoice/create" startIcon={<Add />}>
                                                Scan or Create First Invoice
                                            </Button>
                                        </Box>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                        <TableFooter>
                            <TableRow>
                                <TablePagination
                                    page={page}
                                    showLastButton
                                    showFirstButton
                                    count={data?.total || 0}
                                    rowsPerPage={10}
                                    rowsPerPageOptions={[10]}
                                    sx={{ p: 0, borderBottom: 0, borderTop: '1px solid #e2e8f0', bgcolor: '#fff' }}
                                    onPageChange={handlePageChange}
                                />
                            </TableRow>
                        </TableFooter>
                    </Table>
                </TableContainer>
            </Card>

            {/* Preview & Print Dialog */}
            <InvoicePreviewDialog
                open={Boolean(previewInvoice)}
                onClose={() => setPreviewInvoice(null)}
                invoice={previewInvoice}
            />

            {/* Delete Confirmation Dialog */}
            <Dialog open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} maxWidth="xs" fullWidth>
                <DialogTitle>Delete Invoice?</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary">
                        Are you sure you want to delete invoice <strong>{deleteTarget?.invoice_no}</strong>
                        {deleteTarget?.company_name ? ` (${deleteTarget.company_name})` : ''}? This action cannot be undone.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setDeleteTarget(null)} disabled={deleting} color="inherit">
                        Cancel
                    </Button>
                    <Button onClick={handleDeleteConfirm} disabled={deleting} color="error" variant="contained">
                        {deleting ? 'Deleting...' : 'Delete'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Snackbar
                open={toast.open}
                autoHideDuration={3500}
                onClose={() => setToast((t) => ({ ...t, open: false }))}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            >
                <Alert onClose={() => setToast((t) => ({ ...t, open: false }))} severity={toast.severity} variant="filled">
                    {toast.message}
                </Alert>
            </Snackbar>
        </Box>
    );
};

export default InvoiceTable;

const tableStyle = {
    '& thead th': {
        position: 'sticky',
        top: 0,
        zIndex: 2,
    },
    '& tfoot td': {
        position: 'sticky',
        bottom: 0,
        zIndex: 2,
    },
    '& tbody tr td': {
        borderBottom: '1px solid #f1f5f9',
    },
};

const tableHeadStyle = {
    '& th': {
        border: 0,
        fontWeight: 700,
        fontSize: 12,
        color: '#475569',
        backgroundColor: '#f8fafc',
        borderBottom: '1px solid #e2e8f0',
        whiteSpace: 'nowrap',
    },
};
