/** Add/remove user favorites without mixing logic into App.tsx. */
import type { Book } from "../../shared/types";
import { api } from "../../shared/api";
import type { useLibraryState } from "../../app/useLibraryState";

type LibraryState = ReturnType<typeof useLibraryState>;

export function createFavoriteActions(state: LibraryState) {
  const {
    user,
    setAuthMode,
    setMessage,
    busy,
    favorites,
    setBusy,
    resetMessages,
    loadFavorites,
    setError
  } = state;

  async function toggleFavorite(
    book: Book
  ) {
    if (!user) {
      setAuthMode("login");

      setMessage(
        "Masuk terlebih dahulu untuk menyimpan favorit."
      );

      return;
    }

    if (busy) return;

    const isFavorite =
      favorites.some(
        (item) => item.id === book.id
      );

    setBusy(true);
    resetMessages();

    try {
      await api(
        `/api/favorites/${book.id}`,
        {
          method: isFavorite
            ? "DELETE"
            : "POST",
        }
      );

      await loadFavorites();

      setMessage(
        isFavorite
          ? "Dihapus dari favorit."
          : "Ditambahkan ke favorit."
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Gagal mengubah favorit."
      );
    } finally {
      setBusy(false);
    }
  }

  return { toggleFavorite };
}
