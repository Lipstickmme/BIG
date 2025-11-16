import imageCompression from "browser-image-compression";

export async function compressImage(file: File, maxSizeKB: number = 5): Promise<File> {
  const maxSizeBytes = maxSizeKB * 1024;
  let quality = 0.7; // Start with 70% quality
  let maxWidthOrHeight = 600;
  
  // Iteratively compress until we're under the size limit
  for (let attempt = 0; attempt < 8; attempt++) {
    const options = {
      maxSizeMB: maxSizeKB / 1024,
      maxWidthOrHeight: maxWidthOrHeight,
      useWebWorker: true,
      fileType: "image/jpeg",
      initialQuality: quality,
    };

    try {
      const compressedFile = await imageCompression(file, options);
      
      // Check actual file size
      const fileSize = compressedFile.size;
      console.log(`Compression attempt ${attempt + 1}: ${fileSize} bytes (target: ${maxSizeBytes} bytes)`);
      
      if (fileSize <= maxSizeBytes) {
        return compressedFile;
      }
      
      // If still too large, reduce quality and/or dimensions
      if (quality > 0.3) {
        quality -= 0.1;
      } else if (maxWidthOrHeight > 200) {
        maxWidthOrHeight -= 100;
        quality = 0.4; // Reset quality when reducing dimensions
      } else {
        // Last resort: very aggressive compression
        quality = 0.2;
        maxWidthOrHeight = 200;
      }
    } catch (error) {
      console.error("Image compression error:", error);
      throw error;
    }
  }
  
  // If we still couldn't get it under the limit, try one final aggressive compression
  const finalOptions = {
    maxSizeMB: maxSizeKB / 1024,
    maxWidthOrHeight: 200,
    useWebWorker: true,
    fileType: "image/jpeg",
    initialQuality: 0.2,
  };
  
  const finalCompressed = await imageCompression(file, finalOptions);
  if (finalCompressed.size > maxSizeBytes) {
    throw new Error(`Image could not be compressed below ${maxSizeKB}KB. Current size: ${(finalCompressed.size / 1024).toFixed(2)}KB. Please try a smaller or simpler image.`);
  }
  
  return finalCompressed;
}

export async function fileToBytes(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      if (e.target?.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(e.target.result));
      } else {
        reject(new Error("Failed to read file"));
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

export function bytesToDataUrl(bytes: Uint8Array): string {
  const blob = new Blob([bytes as BlobPart], { type: "image/jpeg" });
  return URL.createObjectURL(blob);
}

export function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.startsWith("0x") ? hex.slice(2) : hex;
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.slice(i, i + 2), 16);
  }
  return bytes;
}

