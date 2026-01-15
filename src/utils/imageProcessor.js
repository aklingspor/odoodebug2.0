// Module-level variables for canvas reuse
// This prevents creating new OffscreenCanvas instances for every single icon update,
// reducing GC pressure and initialization overhead.
let sharedTargetCanvas = null;
let sharedTargetCtx = null;

// We can't easily reuse the temp canvas because its size depends on the source image,
// but we can reuse the target since it's always 128x128.

/**
 * Processes an image from a given path: fetches, crops to content bounding box,
 * and scales to a 128x128 ImageData object suitable for chrome.action.setIcon.
 * 
 * @param {string} path - The path to the image file (absolute or relative)
 * @returns {Promise<ImageData|null>} - The processed ImageData or null if failed
 */
export async function processIcon(path) {
  try {
    // 1. Fetch the image
    const response = await fetch(path);
    if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.statusText}`);
    }
    const blob = await response.blob();
    const imgBitmap = await createImageBitmap(blob);

    // 2. Create an OffscreenCanvas to analyze the image
    // Note: Creating a canvas the exact size of the image is usually most efficient 
    // for pixel scanning.
    const { width, height } = imgBitmap;
    const tempCanvas = new OffscreenCanvas(width, height);
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(imgBitmap, 0, 0);

    // 3. Get image data to find bounding box
    const imgData = tempCtx.getImageData(0, 0, width, height);
    const bbox = getBoundingBox(imgData);

    // 4. Prepare target canvas (128x128) - Reuse instance
    if (!sharedTargetCanvas) {
      sharedTargetCanvas = new OffscreenCanvas(128, 128);
      sharedTargetCtx = sharedTargetCanvas.getContext('2d', { willReadFrequently: true });
    }
    
    // Clear previous drawing
    sharedTargetCtx.clearRect(0, 0, 128, 128);
    
    if (!bbox) {
      // Empty image or all transparent? Draw original scaled
      sharedTargetCtx.drawImage(imgBitmap, 0, 0, 128, 128);
    } else {
      // Draw cropped and scaled
      const srcWidth = bbox.right - bbox.left + 1;
      const srcHeight = bbox.bottom - bbox.top + 1;
      
      const scale = Math.min(128 / srcWidth, 128 / srcHeight);
      const dstWidth = srcWidth * scale;
      const dstHeight = srcHeight * scale;
      
      const dstX = (128 - dstWidth) / 2;
      const dstY = (128 - dstHeight) / 2;
      
      sharedTargetCtx.drawImage(
        imgBitmap, 
        bbox.left, bbox.top, srcWidth, srcHeight,
        dstX, dstY, dstWidth, dstHeight
      );
    }

    // 5. Get final ImageData
    return sharedTargetCtx.getImageData(0, 0, 128, 128);

  } catch (error) {
    console.error('Error processing icon:', error);
    return null;
  }
}

/**
 * Calculates the bounding box of non-transparent pixels in an ImageData object.
 * 
 * @param {ImageData} imageData 
 * @returns {{left: number, top: number, right: number, bottom: number}|null}
 */
function getBoundingBox(imageData) {
  const { data, width, height } = imageData;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  let found = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 0) { // Non-transparent pixel
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  return found ? { left: minX, top: minY, right: maxX, bottom: maxY } : null;
}
