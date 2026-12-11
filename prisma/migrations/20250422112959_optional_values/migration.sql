/*
  Warnings:

  - You are about to drop the column `customer_address` on the `Invoices` table. All the data in the column will be lost.
  - You are about to drop the column `customer_name` on the `Invoices` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Invoices" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoice_no" TEXT,
    "gst_no" TEXT,
    "invoice_date" DATETIME,
    "company_name" TEXT,
    "invoice_type" TEXT,
    "state" TEXT,
    "cgst" INTEGER,
    "sgst" INTEGER,
    "cess" INTEGER,
    "igst" INTEGER,
    "subTotal" INTEGER,
    "total" INTEGER,
    "image" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Invoices" ("cess", "cgst", "company_name", "created_at", "gst_no", "id", "igst", "image", "invoice_date", "invoice_no", "invoice_type", "sgst", "state", "subTotal", "total", "updated_at") SELECT "cess", "cgst", "company_name", "created_at", "gst_no", "id", "igst", "image", "invoice_date", "invoice_no", "invoice_type", "sgst", "state", "subTotal", "total", "updated_at" FROM "Invoices";
DROP TABLE "Invoices";
ALTER TABLE "new_Invoices" RENAME TO "Invoices";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
