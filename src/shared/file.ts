export function validateFile(file: File): string|null {
 if (!["image/jpeg","image/png","image/webp"].includes(file.type)) return "Foto harus JPG, PNG, atau WebP.";
 if (file.size<1 || file.size>2*1024*1024) return "Ukuran foto maksimal 2 MB.";
 return null;
}
