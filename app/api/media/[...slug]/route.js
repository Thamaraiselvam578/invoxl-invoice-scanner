import { NextResponse } from "next/server";
import path from "path";
import fs from "fs";

const MIME_TYPES = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
};

export const GET = async (req, { params }) => {
    try {
        const { slug } = await params;
        const rawName = Array.isArray(slug) ? slug.join('/') : String(slug || '');
        const safeName = path.basename(rawName);
        if (!safeName) {
            return NextResponse.json({ message: "Not found" }, { status: 404 });
        }

        const filePath = path.join(process.cwd(), "public", "media", safeName);
        if (!fs.existsSync(filePath)) {
            return NextResponse.json({ message: "File not found" }, { status: 404 });
        }

        const stat = fs.statSync(filePath);
        if (!stat.isFile()) {
            return NextResponse.json({ message: "Not found" }, { status: 404 });
        }

        const ext = path.extname(filePath).toLowerCase();
        const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
        const fileBuffer = fs.readFileSync(filePath);

        return new NextResponse(fileBuffer, {
            status: 200,
            headers: {
                'Content-Type': mimeType,
                'Cache-Control': 'public, max-age=31536000, immutable',
            }
        });
    } catch (error) {
        console.error('GET /api/media error:', error);
        return NextResponse.json({ message: "Failed to load media" }, { status: 500 });
    }
};
