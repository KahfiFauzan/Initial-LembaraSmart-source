/** Publisher/edition images only. Never invent a cover from a title. */
export type CoverBook={title:string;author:string;isbn?:string|null;cover_url?:string|null};
export type CoverSource={src:string;kind:"uploaded"|"isbn"};
// Google Books volume IDs matched against the exact ISBN in public bibliographic records.
// These are references to existing edition artwork, not generated images.
const verifiedGoogleVolumes:Readonly<Record<string,string>>={
 "9780735211292":"XfFvDwAAQBAJ",
 "9780525559474":"7uqNEAAAQBAJ",
 "9780062316097":"ibALnwEACAAJ",
 "9780132350884":"hjEFCAAAQBAJ",
 "9780857197689":"5HrrDwAAQBAJ",
 "9789793062792":"S0ZNe2iqM54C",
 "9786024246945":"e-ZDDwAAQBAJ",
 "9780143130727":"b6-MEAAAQBAJ",
 "9781455586691":"foeNrgEACAAJ",
 "9780062315007":"ZI3gAQAACAAJ",
 "9786020633213":"GV68DwAAQBAJ",
 "9780399590504":"2nyNEAAAQBAJ"
};
export function googleEditionUrl(isbn:string):string|null{
 const volume=verifiedGoogleVolumes[isbn];
 return volume?"https://books.google.com/books?id="+volume:null;
}
export function coverIsbn(value?:string|null):string|null{
 const isbn=(value??"").replace(/[\s-]/g,"").toUpperCase();
 // The local seed and circulation fixtures use invented 978000000... / 978000003... identifiers.
 if(/^97800000[03]/.test(isbn))return null;
 if(/^[0-9]{13}$/.test(isbn)){
  if(!/^97[89]/.test(isbn))return null;
  const total=[...isbn].reduce((sum,digit,i)=>sum+Number(digit)*(i%2?3:1),0);
  return total%10===0?isbn:null;
 }
 if(/^[0-9]{9}[0-9X]$/.test(isbn)){
  const total=[...isbn].reduce((sum,digit,i)=>sum+(digit==="X"?10:Number(digit))*(10-i),0);
  return total%11===0?isbn:null;
 }
 return null;
}
export function coverSources(book:CoverBook):CoverSource[]{
 const sources:CoverSource[]=[];
 const uploaded=book.cover_url?.trim();
 // Bundled mock covers from old previews are not genuine edition art.
 if(uploaded&&!uploaded.includes("/book-covers/")&&/^(?:\/(?!\/)|https:\/\/|blob:|data:image\/)/i.test(uploaded))sources.push({src:uploaded,kind:"uploaded"});
 const isbn=coverIsbn(book.isbn);
 if(isbn){
  const src="https://covers.openlibrary.org/b/isbn/"+isbn+"-M.jpg?default=false";
  if(src!==uploaded)sources.push({src,kind:"isbn"});
  const volume=verifiedGoogleVolumes[isbn];
  if(volume){const google="https://books.google.com/books/content?id="+volume+"&printsec=frontcover&img=1&zoom=1";if(google!==uploaded)sources.push({src:google,kind:"isbn"});}
 }
 return sources;
}
