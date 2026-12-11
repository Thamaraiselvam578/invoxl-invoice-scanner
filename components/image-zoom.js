"use client";

import React, { memo } from 'react';
import ReactImageZoom from 'react-image-zoom';

function ImageZoomComponent() {
    const props = {
        width: 600,
        height: 800,
        zoomWidth: 500,

        img: "http://cdn.openai.com/API/docs/images/model-page/model-art/gpt-4.1.jpg" // Replace with your image path
    };

    return (
        <ReactImageZoom {...props} />
    );
}

export default memo(ImageZoomComponent);