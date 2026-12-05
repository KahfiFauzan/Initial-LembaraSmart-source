export type BookInput = {
  title:string; author:string; isbn:string; category:string; stock:number;
  synopsis:string; page_count:number|null; replacement_price_idr:number|null;
};
export function parseBook(
  value: unknown
): {
  value?: BookInput;
  message?: string;
} {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {
      message: "Data buku harus objek JSON.",
    };
  }

  const raw = value as Record<string, unknown>;

  const title =
    typeof raw.title === "string"
      ? raw.title.trim()
      : "";

  const author =
    typeof raw.author === "string"
      ? raw.author.trim()
      : "";

  const isbn =
    typeof raw.isbn === "string"
      ? raw.isbn
          .replace(/[\s-]/g, "")
          .toUpperCase()
      : "";

  const category =
    typeof raw.category === "string"
      ? raw.category.trim()
      : "";

  const stock = raw.stock;
  const synopsis = typeof raw.synopsis === "string" ? raw.synopsis.trim() : "";
  const pageCount = raw.page_count === undefined || raw.page_count === null || raw.page_count === ""
    ? null : raw.page_count;
  const replacementPrice = raw.replacement_price_idr === undefined || raw.replacement_price_idr === null || raw.replacement_price_idr === "" ? null : raw.replacement_price_idr;

  if (replacementPrice !== null &&
    (typeof replacementPrice !== "number" || !Number.isInteger(replacementPrice) ||
     replacementPrice < 1000 || replacementPrice > 100000000))
    return { message: "Harga penggantian harus rupiah bulat Rp1.000–Rp100.000.000, atau dikosongkan." };
  if (synopsis.length > 3000) return { message: "Sinopsis maksimal 3000 karakter." };
  if (pageCount !== null &&
    (typeof pageCount !== "number" || !Number.isInteger(pageCount) ||
     pageCount < 1 || pageCount > 10000)) {
    return { message: "Jumlah halaman harus angka bulat 1–10000 atau dikosongkan." };
  }

  if (!title || title.length > 200) {
    return {
      message:
        "Judul wajib diisi (maksimal 200 karakter).",
    };
  }

  if (!author || author.length > 150) {
    return {
      message:
        "Penulis wajib diisi (maksimal 150 karakter).",
    };
  }

  if (!/^(?:\d{13}|\d{9}[\dX])$/.test(isbn)) {
    return {
      message:
        "ISBN harus berformat 10 atau 13 karakter; kode internal belum didukung.",
    };
  }

  if (!category || category.length > 80) {
    return {
      message: "Kategori tidak valid.",
    };
  }

  if (
    typeof stock !== "number" ||
    !Number.isInteger(stock) ||
    stock < 0 ||
    stock > 10000
  ) {
    return {
      message: "Stok harus angka bulat 0â€“10000.",
    };
  }

  return {
    value: {
      title,
      author,
      isbn,
      category,
      stock,
      synopsis,
      page_count: pageCount as number | null,
      replacement_price_idr: replacementPrice as number | null,
    },
  };
}

