import React from 'react';
import { Alert, Container } from '@mui/material';
import moment from 'moment';
import prisma from '@/lib/primsa';
import InvoiceEditForm from './InvoiceForm';

export const dynamic = 'force-dynamic';

const parseItems = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export default async function InvoiceEditPage({ params }) {
    const rawId = (await params).id;
    const invoiceId = Number(rawId);

    if (!Number.isFinite(invoiceId)) {
        return (
            <Container maxWidth="md" sx={{ mt: 4 }}>
                <Alert severity="error">Invalid invoice ID.</Alert>
            </Container>
        );
    }

    try {
        const data = await prisma.invoices.findUnique({
            where: { id: invoiceId },
        });

        if (!data) {
            return (
                <Container maxWidth="md" sx={{ mt: 4 }}>
                    <Alert severity="warning">Invoice #{invoiceId} was not found.</Alert>
                </Container>
            );
        }

        const formattedDate = data.invoice_date && moment(data.invoice_date).isValid()
            ? moment(data.invoice_date).format('YYYY-MM-DD')
            : '';

        const invoice = {
            id: data.id,
            invoice_no: data.invoice_no || '',
            invoice_date: formattedDate,
            gst_no: data.gst_no || '',
            company_name: data.company_name || '',
            invoice_type: data.invoice_type || (data.gst_no ? 'registered' : 'unregistered'),
            customer_name: data.customer_name || '',
            customer_address: data.customer_address || '',
            state: data.state || '',
            image: data.image || '',
            cgst: Number(data.cgst) || 0,
            sgst: Number(data.sgst) || 0,
            cess: Number(data.cess) || 0,
            igst: Number(data.igst) || 0,
            sub_total: Number(data.sub_total) || 0,
            total: Number(data.total) || 0,
            items: parseItems(data.items),
            notes: data.notes || '',
            extraction_method: data.extraction_method || '',
        };

        return <InvoiceEditForm invoice={invoice} />;
    } catch (error) {
        console.error('InvoiceEditPage error:', error);
        return (
            <Container maxWidth="md" sx={{ mt: 4 }}>
                <Alert severity="error">
                    {error instanceof Error ? error.message : 'Failed to load invoice'}
                </Alert>
            </Container>
        );
    }
}
