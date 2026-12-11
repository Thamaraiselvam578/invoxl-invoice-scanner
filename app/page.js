import * as React from 'react';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import prisma from '@/lib/primsa';
import InvoiceTable from '@/components/invoice-table';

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

export default async function Page({ searchParams }) {
    const resolvedParams = await searchParams;
    const page = Math.max(1, Number(resolvedParams?.page) || 1);
    const search = (resolvedParams?.search || '').trim();
    const invoiceType = (resolvedParams?.type || '').trim();

    try {
        const filters = [];
        if (search) {
            filters.push({
                OR: [
                    { invoice_no: { contains: search } },
                    { company_name: { contains: search } },
                    { gst_no: { contains: search } },
                    { customer_name: { contains: search } },
                    { state: { contains: search } },
                ],
            });
        }
        if (invoiceType === 'registered' || invoiceType === 'unregistered') {
            filters.push({ invoice_type: invoiceType });
        }
        const where = filters.length > 0 ? { AND: filters } : {};

        const [invoices, total, aggregates, registeredCount] = await prisma.$transaction([
            prisma.invoices.findMany({
                where,
                skip: (page - 1) * 10,
                take: 10,
                orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
            }),
            prisma.invoices.count({ where }),
            prisma.invoices.aggregate({
                _sum: {
                    total: true,
                    cgst: true,
                    sgst: true,
                    igst: true,
                    cess: true,
                },
                _count: { id: true },
            }),
            prisma.invoices.count({ where: { invoice_type: 'registered' } }),
        ]);

        const totalTax =
            (aggregates._sum.cgst || 0) +
            (aggregates._sum.sgst || 0) +
            (aggregates._sum.igst || 0) +
            (aggregates._sum.cess || 0);

        const data = {
            invoices: invoices.map((inv) => ({
                ...inv,
                invoice_date: inv.invoice_date ? inv.invoice_date.toISOString() : null,
                created_at: inv.created_at ? inv.created_at.toISOString() : null,
                updated_at: inv.updated_at ? inv.updated_at.toISOString() : null,
                items: parseItems(inv.items),
            })),
            total,
            stats: {
                totalCount: aggregates._count.id || 0,
                totalAmount: aggregates._sum.total || 0,
                totalTax,
                registeredCount,
            },
        };

        return (
            <Box>
                <InvoiceTable data={data} />
            </Box>
        );
    } catch (error) {
        console.error('Dashboard page error:', error);
        return (
            <Alert severity="error">
                {error instanceof Error ? error.message : 'Failed to load invoices'}
            </Alert>
        );
    }
}
