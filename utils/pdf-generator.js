"use client";

import { jsPDF } from 'jspdf';
import moment from 'moment';

const formatRs = (val) => {
    const num = Number(val) || 0;
    return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/**
 * Generate and download a clean, structured A4 Tax Invoice PDF using jsPDF.
 */
export function downloadInvoicePdf(invoice) {
    if (!invoice) return;

    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 40;
    const rightX = pageWidth - margin;
    let y = 48;

    const subTotal = Number(invoice.sub_total) || 0;
    const cgst = Number(invoice.cgst) || 0;
    const sgst = Number(invoice.sgst) || 0;
    const igst = Number(invoice.igst) || 0;
    const cess = Number(invoice.cess) || 0;
    const grandTotal = subTotal + cgst + sgst + igst + cess;
    const items = Array.isArray(invoice.items) ? invoice.items : [];

    // Header banner
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, 12, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(79, 70, 229);
    doc.text('TAX INVOICE', margin, y);

    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(String(invoice.company_name || 'Your Business Name').slice(0, 48), margin, y + 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    let leftY = y + 40;
    if (invoice.gst_no) {
        doc.text(`GSTIN: ${invoice.gst_no}`, margin, leftY);
        leftY += 15;
    }
    if (invoice.state) {
        doc.text(`State / Place of Supply: ${invoice.state}`, margin, leftY);
        leftY += 15;
    }
    doc.text(
        `Status: ${invoice.invoice_type === 'registered' ? 'GST Registered' : 'Unregistered'}`,
        margin,
        leftY
    );

    // Right side metadata
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Invoice Number', rightX, y, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(String(invoice.invoice_no || '-'), rightX, y + 18, { align: 'right' });

    const dateStr = invoice.invoice_date && moment(invoice.invoice_date).isValid()
        ? moment(invoice.invoice_date).format('DD MMM YYYY')
        : '-';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Invoice Date: ${dateStr}`, rightX, y + 38, { align: 'right' });

    y = Math.max(leftY + 24, y + 72);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, rightX, y);
    y += 20;

    // Bill To section
    if (invoice.customer_name || invoice.customer_address) {
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(margin, y, pageWidth - margin * 2, invoice.customer_address ? 56 : 40, 6, 6, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text('BILLED TO', margin + 12, y + 16);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(String(invoice.customer_name || 'Customer'), margin + 12, y + 32);

        if (invoice.customer_address) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9.5);
            doc.setTextColor(71, 85, 105);
            doc.text(String(invoice.customer_address).slice(0, 95), margin + 12, y + 46);
            y += 72;
        } else {
            y += 56;
        }
    }

    // Table header
    const cols = {
        idx: margin + 8,
        desc: margin + 32,
        hsn: margin + 275,
        qty: margin + 355,
        rate: margin + 430,
        amt: rightX - 8,
    };

    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, pageWidth - margin * 2, 24, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text('#', cols.idx, y + 16);
    doc.text('Description', cols.desc, y + 16);
    doc.text('HSN/SAC', cols.hsn, y + 16);
    doc.text('Qty', cols.qty, y + 16, { align: 'right' });
    doc.text('Rate', cols.rate, y + 16, { align: 'right' });
    doc.text('Amount', cols.amt, y + 16, { align: 'right' });
    y += 28;

    const rows = items.length > 0
        ? items
        : [{ description: 'Invoice Goods / Services Summary', hsn: '-', qty: 1, rate: subTotal, amount: subTotal }];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    rows.forEach((item, idx) => {
        if (y > 720) {
            doc.addPage();
            y = 48;
        }
        doc.setTextColor(15, 23, 42);
        doc.text(String(idx + 1), cols.idx, y + 12);
        doc.text(String(item.description || 'Item').slice(0, 42), cols.desc, y + 12);
        doc.setTextColor(100, 116, 139);
        doc.text(String(item.hsn || '-'), cols.hsn, y + 12);
        doc.setTextColor(15, 23, 42);
        doc.text(String(Number(item.qty) || 1), cols.qty, y + 12, { align: 'right' });
        doc.text(formatRs(item.rate), cols.rate, y + 12, { align: 'right' });
        doc.text(formatRs(item.amount), cols.amt, y + 12, { align: 'right' });

        y += 22;
        doc.setDrawColor(241, 245, 249);
        doc.line(margin, y, rightX, y);
    });

    y += 20;

    // Totals Box
    const boxW = 240;
    const boxX = rightX - boxW;
    const summaryRows = [
        { label: 'Sub Total (Taxable)', val: formatRs(subTotal) },
    ];
    if (cgst > 0) summaryRows.push({ label: `CGST ${subTotal > 0 ? `(${((cgst / subTotal) * 100).toFixed(1)}%)` : ''}`, val: formatRs(cgst) });
    if (sgst > 0) summaryRows.push({ label: `SGST ${subTotal > 0 ? `(${((sgst / subTotal) * 100).toFixed(1)}%)` : ''}`, val: formatRs(sgst) });
    if (igst > 0) summaryRows.push({ label: `IGST ${subTotal > 0 ? `(${((igst / subTotal) * 100).toFixed(1)}%)` : ''}`, val: formatRs(igst) });
    if (cess > 0) summaryRows.push({ label: 'CESS', val: formatRs(cess) });

    const boxHeight = summaryRows.length * 18 + 44;
    if (y + boxHeight > 780) {
        doc.addPage();
        y = 48;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(boxX, y, boxW, boxHeight, 6, 6, 'FD');

    let sy = y + 20;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    summaryRows.forEach((row) => {
        doc.setTextColor(100, 116, 139);
        doc.text(row.label, boxX + 12, sy);
        doc.setTextColor(15, 23, 42);
        doc.text(row.val, rightX - 12, sy, { align: 'right' });
        sy += 18;
    });

    doc.setDrawColor(203, 213, 225);
    doc.line(boxX + 12, sy - 6, rightX - 12, sy - 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(79, 70, 229);
    doc.text('Grand Total', boxX + 12, sy + 12);
    doc.text(formatRs(grandTotal), rightX - 12, sy + 12, { align: 'right' });

    if (invoice.notes) {
        const notesY = y + boxHeight + 24;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text('Notes / Terms:', margin, notesY);
        doc.setFont('helvetica', 'normal');
        doc.text(String(invoice.notes).slice(0, 180), margin, notesY + 14, { maxWidth: pageWidth - margin * 2 });
    }

    const safeFileName = String(invoice.invoice_no || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
    doc.save(`${safeFileName}.pdf`);
}
