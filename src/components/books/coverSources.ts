/** Publisher/edition images only. Never invent a cover from a title. */
export type CoverBook={title:string;author:string;isbn?:string|null;cover_url?:string|null};
export type CoverSource={src:string;kind:"uploaded"|"isbn"};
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
 }
 return sources;
}
