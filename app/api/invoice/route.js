import prisma from "@/lib/primsa";
import { NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import moment from "moment";

const toNumber = (val) => {
    const num = Number(val);
    return Number.isFinite(num) ? num : 0;
};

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

export const GET = async (req) => {
    const searchParams = req.nextUrl.searchParams;
    const page = Math.max(1, Number(searchParams.get('page')) || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 10));
    const search = (searchParams.get('search') || '').trim();
    const invoiceType = (searchParams.get('type') || '').trim();

    const response = {
        data: {},
        message: "",
        status: 200
    };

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
                ]
            });
        }
        if (invoiceType === 'registered' || invoiceType === 'unregistered') {
            filters.push({ invoice_type: invoiceType });
        }

        const where = filters.length > 0 ? { AND: filters } : {};

        const [invoices, total, aggregates, registeredCount] = await prisma.$transaction([
            prisma.invoices.findMany({
                where,
                skip: (page - 1) * limit,
                take: limit,
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'desc' }
                ]
            }),
            prisma.invoices.count({ where }),
            prisma.invoices.aggregate({
                _sum: {
                    total: true,
                    sub_total: true,
                    cgst: true,
                    sgst: true,
                    igst: true,
                    cess: true,
                },
                _count: { id: true }
            }),
            prisma.invoices.count({ where: { invoice_type: 'registered' } })
        ]);

        const totalTax =
            (aggregates._sum.cgst || 0) +
            (aggregates._sum.sgst || 0) +
            (aggregates._sum.igst || 0) +
            (aggregates._sum.cess || 0);

        response.data = {
            invoices: invoices.map((inv) => ({
                ...inv,
                items: parseItems(inv.items),
            })),
            total,
            stats: {
                totalCount: aggregates._count.id || 0,
                totalAmount: aggregates._sum.total || 0,
                totalTax,
                registeredCount,
            }
        };
        response.status = 200;
        response.message = "Success";

        return NextResponse.json(response, { status: response.status });
    } catch (error) {
        response.message = error instanceof Error ? error.message : "Internal Server Error";
        console.error('GET /api/invoice error:', error);
        response.status = 500;
        return NextResponse.json(response, { status: response.status });
    }
};

export const POST = async (req) => {
    const response = {
        data: {},
        message: "",
        status: 200
    };

    try {
        const data = await req.json();

        let fileName = null;
        if (data.image && typeof data.image === 'string' && data.image.startsWith('data:image/')) {
            const match = data.image.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
            if (match) {
                const ext = match[1] === 'jpeg' ? 'jpg' : match[1].replace(/[^a-z0-9]/gi, '') || 'jpg';
                fileName = `image-${Date.now()}.${ext}`;
                const buffer = Buffer.from(match[2], 'base64');
                const mediaDir = path.join(process.cwd(), "public", "media");
                fs.mkdirSync(mediaDir, { recursive: true });
                fs.writeFileSync(path.join(mediaDir, fileName), buffer);
            }
        }

        const subTotal = toNumber(data.sub_total);
        const cgst = toNumber(data.cgst);
        const sgst = toNumber(data.sgst);
        const igst = toNumber(data.igst);
        const cess = toNumber(data.cess);
        const computedTotal = subTotal + cgst + sgst + igst + cess;
        const total = data.total !== undefined && data.total !== null && data.total !== ''
            ? toNumber(data.total)
            : computedTotal;

        const parsedDate = data.invoice_date && moment.utc(data.invoice_date).isValid()
            ? moment.utc(data.invoice_date).toDate()
            : null;

        const gstNo = (data.gst_no || '').trim();
        const invoiceNo = (data.invoice_no || '').trim() || `INV-${Date.now().toString().slice(-6)}`;
        const serializedItems = Array.isArray(data.items)
            ? JSON.stringify(data.items)
            : (typeof data.items === 'string' ? data.items : null);

        const invoice = await prisma.invoices.create({
            data: {
                invoice_no: invoiceNo,
                gst_no: gstNo || null,
                invoice_date: parsedDate,
                company_name: (data.company_name || '').trim() || null,
                invoice_type: data.invoice_type || (gstNo ? 'registered' : 'unregistered'),
                customer_name: (data.customer_name || '').trim() || null,
                customer_address: (data.customer_address || '').trim() || null,
                state: (data.state || '').trim() || null,
                cgst,
                sgst,
                cess,
                igst,
                sub_total: subTotal,
                total,
                items: serializedItems,
                notes: (data.notes || '').trim() || null,
                extraction_method: data.extraction_method || (fileName ? 'pattern' : 'manual'),
                image: fileName,
            }
        });

        response.data = {
            ...invoice,
            items: parseItems(invoice.items),
        };
        response.status = 201;
        response.message = "Invoice created successfully";

        return NextResponse.json(response, { status: 201 });
    } catch (error) {
        response.message = error instanceof Error ? error.message : "Internal Server Error";
        console.error('POST /api/invoice error:', error);
        response.status = 500;
        return NextResponse.json(response, { status: 500 });
    }
};
