import prisma from "@/lib/primsa";
import moment from "moment";
import { NextResponse } from "next/server";
import path from "path";
import fs from "fs";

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

export const GET = async (req, { params }) => {
    const invoiceId = Number((await params).id);
    if (!Number.isFinite(invoiceId)) {
        return NextResponse.json({ message: "Invalid invoice ID" }, { status: 400 });
    }

    try {
        const data = await prisma.invoices.findUnique({
            where: { id: invoiceId }
        });

        if (!data) {
            return NextResponse.json({ message: "Invoice not found" }, { status: 404 });
        }

        const formattedDate = data.invoice_date && moment(data.invoice_date).isValid()
            ? moment(data.invoice_date).format('YYYY-MM-DD')
            : "";

        return NextResponse.json({
            data: {
                invoice: {
                    id: data.id,
                    invoice_no: data.invoice_no || "",
                    invoice_date: formattedDate,
                    gst_no: data.gst_no || "",
                    company_name: data.company_name || "",
                    invoice_type: data.invoice_type || (data.gst_no ? 'registered' : 'unregistered'),
                    customer_name: data.customer_name || "",
                    customer_address: data.customer_address || "",
                    state: data.state || "",
                    image: data.image || "",
                    cgst: Number(data.cgst) || 0,
                    sgst: Number(data.sgst) || 0,
                    cess: Number(data.cess) || 0,
                    igst: Number(data.igst) || 0,
                    sub_total: Number(data.sub_total) || 0,
                    total: Number(data.total) || 0,
                    items: parseItems(data.items),
                    notes: data.notes || "",
                    extraction_method: data.extraction_method || "",
                    created_at: data.created_at,
                },
            },
            message: "Success"
        }, { status: 200 });

    } catch (error) {
        return NextResponse.json(
            { message: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        );
    }
};

export const PUT = async (req, { params }) => {
    const invoiceId = Number((await params).id);
    if (!Number.isFinite(invoiceId)) {
        return NextResponse.json({ message: "Invalid invoice ID" }, { status: 400 });
    }

    try {
        const invoice = await req.json();
        const data = await prisma.invoices.findUnique({
            where: { id: invoiceId }
        });

        if (!data) {
            return NextResponse.json({ message: "Invoice not found" }, { status: 404 });
        }

        const parsedDate = invoice.invoice_date && moment.utc(invoice.invoice_date).isValid()
            ? moment.utc(invoice.invoice_date).toDate()
            : null;

        const gstNo = (invoice.gst_no ?? data.gst_no ?? "").trim();
        const subTotal = toNumber(invoice.sub_total);
        const cgst = toNumber(invoice.cgst);
        const sgst = toNumber(invoice.sgst);
        const cess = toNumber(invoice.cess);
        const igst = toNumber(invoice.igst);
        const total = invoice.total !== undefined && invoice.total !== null && invoice.total !== ''
            ? toNumber(invoice.total)
            : (subTotal + cgst + sgst + igst + cess);

        const serializedItems = Array.isArray(invoice.items)
            ? JSON.stringify(invoice.items)
            : (typeof invoice.items === 'string' ? invoice.items : data.items);

        const updated = await prisma.invoices.update({
            where: { id: invoiceId },
            data: {
                invoice_no: (invoice.invoice_no || '').trim() || data.invoice_no,
                invoice_date: parsedDate,
                gst_no: gstNo || null,
                company_name: (invoice.company_name ?? '').trim() || null,
                invoice_type: invoice.invoice_type || (gstNo ? 'registered' : 'unregistered'),
                customer_name: (invoice.customer_name ?? '').trim() || null,
                customer_address: (invoice.customer_address ?? '').trim() || null,
                state: (invoice.state ?? '').trim() || null,
                cgst,
                sgst,
                cess,
                igst,
                sub_total: subTotal,
                total,
                items: serializedItems,
                notes: (invoice.notes ?? '').trim() || null,
            }
        });

        return NextResponse.json({
            data: { ...updated, items: parseItems(updated.items) },
            message: "Invoice updated successfully"
        }, { status: 200 });

    } catch (error) {
        console.error('PUT /api/invoice/[id] error:', error);
        return NextResponse.json(
            { message: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        );
    }
};

export const DELETE = async (req, { params }) => {
    const invoiceId = Number((await params).id);
    if (!Number.isFinite(invoiceId)) {
        return NextResponse.json({ message: "Invalid invoice ID" }, { status: 400 });
    }

    try {
        const data = await prisma.invoices.findUnique({
            where: { id: invoiceId }
        });

        if (!data) {
            return NextResponse.json({ message: "Invoice not found" }, { status: 404 });
        }

        await prisma.invoices.delete({
            where: { id: invoiceId }
        });

        if (data.image) {
            const safeName = path.basename(data.image);
            const filePath = path.join(process.cwd(), "public", "media", safeName);
            if (fs.existsSync(filePath)) {
                try {
                    fs.unlinkSync(filePath);
                } catch {
                    // Ignore file cleanup failure
                }
            }
        }

        return NextResponse.json({ message: "Invoice deleted successfully" }, { status: 200 });
    } catch (error) {
        console.error('DELETE /api/invoice/[id] error:', error);
        return NextResponse.json(
            { message: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        );
    }
};
