import type {Book} from "../../shared/types";

/**
 * Local loan testcase titles are fixture rows, not books to put on a shelf.
 * Keep their history and inventory in D1 until the user explicitly runs the
 * LOCAL-only cleanup; only hide them from the REAL shelf book selector.
 */
export function isLocalLoanTestBook(book:Pick<Book,"title"|"author">):boolean{
  return book.title.trim().startsWith("[TEST] ") &&
    book.author.trim().toLocaleLowerCase("id-ID")==="lembaraSmart • data uji".toLocaleLowerCase("id-ID");
}

export function realBooksForRacks(books:Book[]):Book[]{
  return books.filter(book=>!book.archived_at&&!isLocalLoanTestBook(book))
    .sort((a,b)=>a.title.localeCompare(b.title,"id",{sensitivity:"base"}) ||
      a.author.localeCompare(b.author,"id",{sensitivity:"base"}) || a.id-b.id);
}

export function searchRackBooks(books:Book[],query:string):Book[]{
  const term=query.trim().toLocaleLowerCase("id-ID");
  if(!term)return books;
  return books.filter(book=>
    [book.title,book.author,book.isbn,book.category]
      .some(value=>value.toLocaleLowerCase("id-ID").includes(term)));
}
