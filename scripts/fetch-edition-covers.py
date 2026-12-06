"""Download candidate reference cover photographs for review. Does not touch D1 or KV."""
import base64, concurrent.futures, io, json, pathlib, urllib.request
from PIL import Image
OUT=pathlib.Path("public/edition-covers")
OUT.mkdir(parents=True,exist_ok=True)
VOLUMES={"9780735211292":"XfFvDwAAQBAJ","9780525559474":"7uqNEAAAQBAJ","9780062316097":"ibALnwEACAAJ","9780132350884":"hjEFCAAAQBAJ","9780857197689":"5HrrDwAAQBAJ","9789793062792":"S0ZNe2iqM54C","9786024246945":"e-ZDDwAAQBAJ","9780143130727":"b6-MEAAAQBAJ","9781455586691":"foeNrgEACAAJ","9780062315007":"ZI3gAQAACAAJ","9786020633213":"GV68DwAAQBAJ","9780399590504":"2nyNEAAQBAJ"}
DIRECT={
 "9780857197689":["https://bibliopolis.com.ua/image/cache/wp/gj/products/9780857197689/The%20Psychology%20of%20Money-600x600.webp"],
 "9780132350884":["https://dev-to-uploads.s3.amazonaws.com/uploads/articles/ese3d47xxt958kxm4vx0.jpg"],
 "9786024246945":["https://miro.medium.com/1%2ABRSeWU5hwSWUF7PxmCQ4mA.png"],
 "9789793062792":["https://1.bp.blogspot.com/-6CtGH0VX6rI/WaPYp3UaBKI/AAAAAAAANks/zQbWHYrHw3IqdaDVtZ951W4KLVMyvjowwCLcBGAs/s1600/2017-08-28%2B03.43.15%2B2.jpg"]
}
def fetch(item):
 isbn,volume=item
 urls=DIRECT.get(isbn,[])+[f"https://covers.openlibrary.org/b/isbn/{isbn}-M.jpg?default=false",f"https://books.google.com/books/content?id={volume}&printsec=frontcover&img=1&zoom=1"]
 for url in urls:
  try:
   req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; LibraryCatalog/1.0)"})
   with urllib.request.urlopen(req,timeout=7) as response:
    raw=response.read(2_500_001)
   if len(raw)>2_500_000:continue
   im=Image.open(io.BytesIO(raw)).convert("RGB")
   if im.width<95 or im.height<140 or not 0.40<=im.width/im.height<=0.94:continue
   im.thumbnail((240,360))
   out=io.BytesIO();im.save(out,format="JPEG",quality=80,optimize=True)
   data=out.getvalue()
   if len(data)<2500:continue
   (OUT/(isbn+".jpg")).write_bytes(data)
   return isbn,url,data
  except Exception:continue
 return isbn,None,None
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
 results=list(pool.map(fetch,VOLUMES.items()))
sources={}
for isbn,url,data in results:
 if data is None:
  print("COVER_MISSING "+isbn)
  continue
 sources[isbn]=url
 print("COVER_SOURCE "+isbn+" "+url)
 encoded=base64.b64encode(data).decode("ascii")
 for pos in range(0,len(encoded),4000):
  print(f"COVER_BYTES {isbn} {pos:08d} {encoded[pos:pos+4000]}")
(OUT/"sources.json").write_text(json.dumps(sources,indent=2)+"\n")
