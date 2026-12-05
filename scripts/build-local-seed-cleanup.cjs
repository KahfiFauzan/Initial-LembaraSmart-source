/** Build LOCAL-ONLY SQL to remove unused seed books. Does not connect to D1. */
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const sources=[
  path.join(root,"tests/fixtures/initial-books.sql"),
  path.join(root,"scripts/seed-local-demo-books.sql")
];
const q=s=>"'"+String(s).replaceAll("'","''")+"'";
function parseSeed(file){
  const input=fs.readFileSync(file,"utf8");
  const re=/\(\s*'((?:''|[^'])+)'\s*,\s*'((?:''|[^'])+)'\s*,\s*'(\d{13})'\s*,\s*'((?:''|[^'])+)'\s*,\s*(\d+)\s*(?:,|\))/g;
  return [...input.matchAll(re)].map(m=>({
    title:m[1].replaceAll("''","'"),author:m[2].replaceAll("''","'"),
    isbn:m[3],stock:Number(m[5])
  }));
}
const entries=sources.flatMap(parseSeed);
if(entries.length!==60||new Set(entries.map(x=>x.isbn)).size!==60)
  throw Error("Expected 60 unique fixture ISBNs; refusing to generate cleanup.");
const tuples=entries.map(x=>"("+[x.title,x.author,x.isbn].map(q).join(",")+","+x.stock+")").join(",\n");
const seed="WITH seed(title,author,isbn,initial_stock) AS (VALUES\n"+tuples+"\n)";
const safe=[
  "b.stock=seed.initial_stock",
  "(b.cover_url IS NULL OR b.cover_url='')",
  "NOT EXISTS(SELECT 1 FROM loan_requests l WHERE l.book_id=b.id)",
  "NOT EXISTS(SELECT 1 FROM favorites f WHERE f.book_id=b.id)",
  "NOT EXISTS(SELECT 1 FROM book_change_requests p WHERE p.book_id=b.id)",
  "NOT EXISTS(SELECT 1 FROM book_copies c WHERE c.book_id=b.id AND "+
    "(c.rack_id IS NOT NULL OR c.retired_at IS NOT NULL OR "+
    "c.copy_code<>printf('LSB-%06d-%04d',b.id,c.copy_number)))"
].join("\n AND ");
const filtered=" FROM books b JOIN seed ON b.isbn=seed.isbn "+
  "AND b.title=seed.title AND b.author=seed.author ";
const eligible=seed+", eligible AS (SELECT b.id"+filtered+"WHERE "+safe+")";
const racks=[
  ["A-01","Fiksi dan Novel","Ruang Baca 1","Demo: rak fiksi di sebelah meja layanan"],
  ["A-02","Pengembangan Diri","Ruang Baca 1","Demo: kebiasaan, produktivitas, pengembangan diri"],
  ["B-01","Sejarah dan Referensi","Ruang Referensi","Demo: sejarah, pengetahuan umum, dan sains"],
  ["B-02","Teknologi","Ruang Referensi","Demo: pemrograman dan sistem informasi"],
  ["C-01","Bisnis dan Keuangan","Ruang Baca 2","Demo: ekonomi, manajemen, dan bisnis"],
  ["C-02","Pendidikan","Ruang Baca 2","Demo: pendidikan dan materi belajar"]
];
const rackFilter="("+racks.map(x=>"(code="+q(x[0])+" AND name="+q(x[1])+
  " AND room="+q(x[2])+" AND notes="+q(x[3])+")").join(" OR ")+
  ") AND NOT EXISTS(SELECT 1 FROM book_copies c WHERE c.rack_id=library_racks.id)";
function previewSql(){
  return [
    "-- READ-ONLY preview. Records with references or changed inventory are protected.",
    seed+" SELECT b.title,b.isbn,CASE WHEN "+safe+
      " THEN 'BOLEH_DIHAPUS' ELSE 'DILINDUNGI' END AS keputusan"+filtered+
      "ORDER BY keputusan,b.title;",
    eligible+" SELECT (SELECT COUNT(*) FROM eligible) AS eligible_books,"+
      "(SELECT COUNT(*) FROM library_racks WHERE "+rackFilter+") AS empty_demo_racks;",
    "SELECT COUNT(*) AS preserved_loans FROM loan_requests;",
    "SELECT COUNT(*) AS preserved_users FROM users;"
  ].join("\n\n")+"\n";
}
function cleanupSql(){
  return [
    "-- LOCAL database only; make a complete SQL backup before executing.",
    "-- No DELETE against users, loans, claims, payment data or occupied racks.",
    eligible+" DELETE FROM book_copies WHERE book_id IN (SELECT id FROM eligible);",
    eligible+" DELETE FROM books WHERE id IN (SELECT id FROM eligible);",
    "DELETE FROM library_racks WHERE "+rackFilter+";",
    previewSql()
  ].join("\n\n")+"\n";
}
if(require.main===module){
  try{
    const args=process.argv.slice(2);
    if(args.length!==4||args[0]!=="--mode"||
      !["preview","clean"].includes(args[1])||
      args[2]!=="--output"||!path.isAbsolute(args[3])||
      path.extname(args[3])!==".sql")
      throw Error("Usage: --mode preview|clean --output ABSOLUTE_TEMP_FILE.sql");
    if(!path.resolve(args[3]).startsWith(path.resolve(os.tmpdir())+path.sep))
      throw Error("Output must be in the system temporary folder.");
    fs.writeFileSync(args[3],args[1]==="clean"?cleanupSql():previewSql(),
      {encoding:"utf8",mode:0o600,flag:"wx"});
    console.log("Prepared LOCAL "+args[1]+" SQL. No database was connected.");
  }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={entries,previewSql,cleanupSql};
