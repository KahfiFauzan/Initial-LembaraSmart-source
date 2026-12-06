import {useEffect,useState} from "react";
import type {CSSProperties} from "react";
import type {Book} from "../../shared/types";
import "./BookCover.css";

export default function BookCover({
  book,
}: {
  book: Book;
}) {
  // Cover buatan untuk preview Figma v5, bukan sampul penerbit resmi.
  // Foto upload admin ke Workers KV SELALU diprioritaskan.
  const previewCovers:Record<string,string> = {
    "atomic habits":"atomic.png", "the midnight library":"midnight.png",
    "sapiens":"sapiens.png", "laut bercerita":"laut.png",
    "laskar pelangi":"laskar.png", "the psychology of money":"psychology.png",
    "ikigai":"ikigai.png", "filosofi teras":"filosofi.png",
    "deep work":"deep.png", "the alchemist":"alchemist.png",
    "berani tidak disukai":"berani.png", "educated":"educated.png"
  };
  const mockCover = previewCovers[book.title.trim().toLowerCase()];
  // Varied editorial placeholders are not official publisher covers.
  const palette = [
    ["#25465A","#F8F5EB"],["#77634E","#FFF9EC"],
    ["#4D6264","#F9F7F1"],["#795D65","#FFF7F4"],
    ["#345D62","#F2F7F4"],["#685F7D","#F6F2FF"],
    ["#685845","#FCF6EA"],["#32536C","#F9FAFC"],
  ] as const;
  const paletteId = [...book.isbn].reduce((sum,ch)=>sum+ch.charCodeAt(0),book.id) % palette.length;
  const paperStyle = {
    "--cover-bg": palette[paletteId][0],
    "--cover-ink": palette[paletteId][1],
  } as CSSProperties;
  const src = book.cover_url || (mockCover ? `/book-covers/${mockCover}` : null);

  const [broken, setBroken] =
    useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  return (
    <div className="book-cover">
      {src && !broken ? (
        <img
          src={src}
          alt={`Sampul ${book.title}`}
          loading="lazy"
          onError={() => setBroken(true)}
        />
      ) : (
        <div className="cover-fallback cover-fallback--editorial" style={paperStyle}>
          <small>LEMBARASMART · KOLEKSI DEMO</small>
          <span className="cover-fallback-rule" aria-hidden="true" />
          <strong>{book.title}</strong>
          <span className="cover-fallback-author">{book.author}</span>
        </div>
      )}
    </div>
  );
}
