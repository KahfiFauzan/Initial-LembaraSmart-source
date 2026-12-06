/** Bundled illustrations from the original catalog, not verified publisher art. */
const previewCovers:Readonly<Record<string,string>>={
 "atomic habits":"atomic.png","the midnight library":"midnight.png",
 "sapiens":"sapiens.png","laut bercerita":"laut.png",
 "laskar pelangi":"laskar.png","the psychology of money":"psychology.png",
 "ikigai":"ikigai.png","filosofi teras":"filosofi.png",
 "deep work":"deep.png","the alchemist":"alchemist.png",
 "berani tidak disukai":"berani.png","educated":"educated.png"
};
export type CoverBook={title:string;author:string;cover_url?:string|null};
export function previewCoverPath(title:string):string|null{
 const key=title.trim().toLowerCase();
 return Object.prototype.hasOwnProperty.call(previewCovers,key)?"/book-covers/"+previewCovers[key]:null;
}
export function coverSources(book:CoverBook):{src:string;illustration:boolean}[]{
 const sources:{src:string;illustration:boolean}[]=[];
 const uploaded=book.cover_url?.trim();
 const preview=previewCoverPath(book.title);
 if(uploaded)sources.push({src:uploaded,illustration:uploaded.startsWith("/book-covers/")});
 if(preview&&preview!==uploaded)sources.push({src:preview,illustration:true});
 return sources;
}
