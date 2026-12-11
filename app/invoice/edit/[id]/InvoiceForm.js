"use client";

import React from 'react';
import InvoiceEditor from '@/components/invoice-editor';

const InvoiceEditForm = ({ invoice }) => {
    if (!invoice) return null;
    return <InvoiceEditor mode="edit" initialInvoice={invoice} />;
};

export default InvoiceEditForm;
