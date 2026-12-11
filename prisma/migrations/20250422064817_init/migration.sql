-- CreateTable
CREATE TABLE "Invoices" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoice_no" TEXT NOT NULL,
    "gst_no" TEXT NOT NULL,
    "invoice_date" DATETIME NOT NULL,
    "company_name" TEXT NOT NULL,
    "invoice_type" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "customer_address" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "cgst" INTEGER NOT NULL,
    "sgst" INTEGER NOT NULL,
    "cess" INTEGER NOT NULL,
    "igst" INTEGER NOT NULL,
    "subTotal" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "image" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
