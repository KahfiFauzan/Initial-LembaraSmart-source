import {useEffect,useState} from "react";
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
        <div className="cover-fallback">
          <small>LEMBARASMART</small>
          <strong>{book.title}</strong>
        </div>
      )}
    </div>
  );
}
