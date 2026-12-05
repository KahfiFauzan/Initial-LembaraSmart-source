-- LEMBARASMART LOCAL TEST DATA ONLY. Never apply to production D1.
-- Adds 9 popular sample titles plus 48 fictional DEMO titles (57 additions total).
-- All counts/prices are sample metadata; ISBNs for 48 fictional titles are NOT registered ISBNs.
-- Requires migrations through 0020. New books automatically receive book_copies
-- from the existing triggers; previously created copies/loans/users are preserved.
INSERT OR IGNORE INTO books
 (title,author,isbn,category,stock,synopsis,page_count)
VALUES
 ('Laut Bercerita','Leila S. Chudori','9786024246945','Fiksi',8,
  'Kisah persahabatan, keberanian, dan keluarga yang mencari jawaban ketika orang-orang terdekat hilang pada masa pergolakan politik.',379),
 ('Laskar Pelangi','Andrea Hirata','9789793062792','Fiksi',8,
  'Sepuluh anak di Belitung berjuang mempertahankan semangat belajar, persahabatan, dan mimpi meskipun fasilitas sekolah mereka sangat terbatas.',548),
 ('The Psychology of Money','Morgan Housel','9780857197689','Bisnis',8,
  'Cerita pendek tentang cara manusia mengambil keputusan keuangan, menghadapi risiko, dan memahami pentingnya perilaku dalam mengelola uang.',256),
 ('Ikigai','Hector Garcia dan Francesc Miralles','9780143130727','Pengembangan Diri',8,
  'Pembahasan mengenai tujuan hidup, kebiasaan sederhana, dan pandangan masyarakat Jepang tentang hidup yang bermakna.',208),
 ('Filosofi Teras','Henry Manampiring','9786024125189','Pengembangan Diri',8,
  'Pengantar Stoisisme yang membantu pembaca membedakan hal yang dapat dikendalikan dan hal yang berada di luar kendali.',320),
 ('Deep Work','Cal Newport','9781455586691','Pengembangan Diri',8,
  'Panduan membangun fokus untuk menyelesaikan pekerjaan yang menuntut konsentrasi di tengah banyak gangguan digital.',304),
 ('The Alchemist','Paulo Coelho','9780062315007','Fiksi',8,
  'Perjalanan seorang penggembala bernama Santiago dalam mencari harta, memahami pilihan, dan mengejar impiannya.',208),
 ('Berani Tidak Disukai','Ichiro Kishimi dan Fumitake Koga','9786020633213','Pengembangan Diri',8,
  'Percakapan tentang psikologi Adler, keberanian menentukan jalan hidup, dan cara menghadapi harapan orang lain.',352),
 ('Educated','Tara Westover','9780399590504','Pendidikan',8,
  'Memoar seorang perempuan yang berjuang menempuh pendidikan formal dan membangun pemahamannya sendiri tentang dunia.',352);

-- 48 ORIGINAL, FICTIONAL TEST TITLES. ISBN values below are unique valid-
-- checksum demo identifiers and are NOT registered publication ISBNs.
-- Edition pages, stock and replacement prices are ILLUSTRATIVE, not market data.
-- Inserting only: existing users, loans, book metadata and copies are preserved.
INSERT OR IGNORE INTO books
 (title,author,isbn,category,stock,synopsis,page_count,replacement_price_idr)
VALUES
 ('Ruang di Antara Hujan','Nadia Pramesti','9780000001016','Fiksi',6,'Seorang ilustrator menemukan surat yang mengubah cara ia memandang keluarganya dan kota tempat ia tumbuh.',288,125000),
 ('Senja di Stasiun Utara','Raka Wicaksono','9780000001023','Fiksi',5,'Pertemuan tidak terduga di stasiun tua mempertemukan dua orang dengan rahasia masa lalu yang saling berkaitan.',312,145000),
 ('Peta untuk Pulang','Alia Maharani','9780000001030','Fiksi',7,'Perjalanan lintas pulau membawa seorang pemuda mencari kampung halaman yang hanya dikenalnya dari cerita ibunya.',264,110000),
 ('Surat dari Pulau Kecil','Aruna Maheswari','9780000001047','Fiksi',5,'Korespondensi dua sahabat membuka kembali kisah sebuah pulau dan janji yang belum sempat ditepati.',336,135000),
 ('Di Balik Jendela Nomor Tujuh','Dimas Ananta','9780000001054','Fiksi',4,'Seorang penghuni apartemen menyusun petunjuk dari kejadian kecil yang kerap terlihat di jendela seberang.',296,120000),
 ('Musim Ketiga di Kembang','Kirana Santosa','9780000001061','Fiksi',6,'Tiga generasi keluarga menghadapi perubahan kampung mereka sambil menjaga warisan toko bunga.',352,155000),
 ('Toko Jam di Jalan Selatan','Bagas Nurhadi','9780000001078','Fiksi',8,'Anak magang pembuat jam menemukan catatan pelanggan lama yang menghubungkan kisah-kisah berbeda.',244,95000),
 ('Jejak Langit November','Ratri Ayuningtyas','9780000001085','Fiksi',7,'Sekelompok sahabat kembali ke kota pesisir untuk memenuhi mimpi yang tertunda sejak sekolah.',276,115000),
 ('Apartemen di Atas Toko Roti','Nara Putri','9780000001092','Fiksi',5,'Kesibukan satu gedung kecil mempertemukan cerita penghuni yang awalnya saling asing.',320,140000),
 ('Lelaki yang Menanam Ombak','Tio Ramadhan','9780000001108','Fiksi',4,'Seorang nelayan muda berjuang menjaga laut sekaligus menyelamatkan hubungan dengan keluarganya.',368,160000),
 ('Mulai dari Sepuluh Menit','Dina Setyawati','9780000001115','Pengembangan Diri',8,'Panduan latihan harian sederhana untuk membangun kebiasaan yang konsisten tanpa target berlebihan.',196,89000),
 ('Menata Hari dengan Tenang','Fajar Aditama','9780000001122','Pengembangan Diri',7,'Gagasan praktis menyusun prioritas, mengelola waktu, dan memberi ruang untuk istirahat.',224,99000),
 ('Berpikir Jernih Setiap Hari','Salma Rahmawati','9780000001139','Pengembangan Diri',6,'Latihan mengenali bias pikiran dan mengambil keputusan berdasarkan informasi yang cukup.',248,105000),
 ('Rencana Kecil Hasil Besar','Intan Kurniasih','9780000001146','Pengembangan Diri',8,'Contoh sederhana mengubah tujuan jangka panjang menjadi langkah mingguan yang terukur.',216,95000),
 ('Belajar Fokus di Dunia Digital','Galih Prakoso','9780000001153','Pengembangan Diri',5,'Teknik menata lingkungan digital agar waktu belajar dan bekerja lebih terarah.',272,115000),
 ('Percakapan yang Bermakna','Hana Safitri','9780000001160','Pengembangan Diri',7,'Cara mendengarkan, mengajukan pertanyaan, dan menyampaikan pendapat dengan lebih jelas.',232,100000),
 ('Mengenal Diri Lewat Jurnal','Ayu Puspitasari','9780000001177','Pengembangan Diri',9,'Latihan mencatat pengalaman harian untuk mengenali pola perasaan dan kebiasaan.',180,85000),
 ('Berani Belajar Hal Baru','Reza Putrawan','9780000001184','Pengembangan Diri',6,'Kumpulan strategi memulai keterampilan baru dan mengelola rasa takut saat berbuat salah.',260,110000),
 ('Jejak Kota Tua Nusantara','Dara Kusuma','9780000001191','Sejarah',5,'Bacaan pengantar tentang perkembangan kota dagang di kepulauan Nusantara melalui cerita tempat dan penduduknya.',340,149000),
 ('Jalur Rempah di Timur','Bima Saputra','9780000001207','Sejarah',6,'Gambaran perjalanan komoditas, pelayaran, dan pertukaran budaya di kawasan timur Indonesia.',304,135000),
 ('Kisah Pelabuhan Hindia','Lintang Wardani','9780000001214','Sejarah',5,'Cerita mengenai kehidupan pelabuhan dan hubungan masyarakat pesisir pada masa perdagangan regional.',288,125000),
 ('Membaca Arsip Kemerdekaan','Arif Nugroho','9780000001221','Sejarah',4,'Panduan pengantar membaca dokumen sejarah dan menyusun pertanyaan penelitian yang kritis.',376,165000),
 ('Perjalanan Kereta di Jawa','Gita Larasati','9780000001238','Sejarah',7,'Ikhtisar perkembangan jalur kereta dan perubahan pola perjalanan masyarakat di Jawa.',252,110000),
 ('Kronik Desa dan Sungai','Ilham Pratama','9780000001245','Sejarah',5,'Cerita perubahan ruang hidup masyarakat yang tumbuh di sepanjang aliran sungai.',280,120000),
 ('Dasar Pemrograman Web Modern','Aditya Mahendra','9780000001252','Teknologi',7,'Pengantar HTML, CSS, JavaScript, serta pola kerja sederhana membangun aplikasi web.',420,189000),
 ('React dari Proyek Pertama','Naufal Ardiansyah','9780000001269','Teknologi',6,'Latihan komponen, state, formulir, dan permintaan API melalui contoh proyek antarmuka.',384,175000),
 ('Belajar TypeScript Bertahap','Wahyu Rahman','9780000001276','Teknologi',6,'Contoh penerapan tipe data, fungsi, dan struktur kode untuk proyek JavaScript.',328,155000),
 ('Dasar Basis Data dan SQL','Mira Lestari','9780000001283','Teknologi',7,'Panduan merancang tabel, relasi, kueri, dan transaksi basis data relasional.',360,160000),
 ('Mengenal Cloud dan Serverless','Farhan Syahputra','9780000001290','Teknologi',6,'Penjelasan infrastruktur cloud, layanan tanpa server, serta penerapan proyek kecil.',296,145000),
 ('Algoritma untuk Pemula','Nabila Kartika','9780000001306','Teknologi',8,'Latihan logika, percabangan, pengulangan, dan struktur data dasar.',312,150000),
 ('Keamanan Aplikasi Web Praktis','Rizky Alamsyah','9780000001313','Teknologi',4,'Pengenalan autentikasi, otorisasi, validasi input, dan perlindungan data aplikasi.',344,185000),
 ('Membangun Aplikasi Flutter','Yusuf Firmansyah','9780000001320','Teknologi',5,'Latihan tata letak, navigasi, state, dan integrasi API untuk aplikasi seluler.',408,195000),
 ('Bisnis Kecil Bertumbuh','Nina Pratiwi','9780000001337','Bisnis',7,'Kerangka sederhana menyusun produk, mencatat biaya, dan mengevaluasi perkembangan usaha kecil.',276,120000),
 ('Catatan Keuangan Pemula','Rendi Haryanto','9780000001344','Bisnis',9,'Contoh anggaran, arus kas, serta pencatatan transaksi untuk keuangan pribadi dan usaha.',220,99000),
 ('Pemasaran di Era Digital','Tari Wulandari','9780000001351','Bisnis',5,'Pengantar strategi konten, pengukuran kampanye, dan pemahaman pelanggan daring.',336,150000),
 ('Menilai Risiko Usaha','Eka Purnama','9780000001368','Bisnis',5,'Cara mengidentifikasi ketidakpastian dan menyiapkan rencana mitigasi untuk kegiatan bisnis.',292,135000),
 ('Membangun Toko Daring','Dito Anggara','9780000001375','Bisnis',6,'Langkah menyusun katalog, alur pembelian, layanan pelanggan, dan proses operasional toko online.',308,140000),
 ('Strategi Produk Sederhana','Fitri Anggraini','9780000001382','Bisnis',7,'Panduan membuat keputusan produk menggunakan kebutuhan pengguna dan data umpan balik.',268,125000),
 ('Belajar Logika dari Nol','Sinta Utami','9780000001399','Pendidikan',8,'Kumpulan latihan memahami pola, argumen, dan penalaran dalam situasi sehari-hari.',240,95000),
 ('Matematika Kontekstual','Andi Kurniawan','9780000001405','Pendidikan',7,'Soal matematika berbasis cerita yang menghubungkan konsep dasar dengan kehidupan nyata.',304,125000),
 ('Sains di Sekitar Kita','Putri Wibowo','9780000001412','Pendidikan',8,'Eksperimen ringan dan penjelasan fenomena fisika serta biologi di lingkungan sekitar.',284,115000),
 ('Menulis Karya Ilmiah','Maya Pertiwi','9780000001429','Pendidikan',6,'Panduan mengembangkan topik, menyusun argumen, mencantumkan sumber, dan merevisi tulisan.',320,130000),
 ('Metode Belajar Efektif','Kevin Darmawan','9780000001436','Pendidikan',9,'Teknik mencatat, mengulang, berlatih soal, dan mengevaluasi pemahaman secara mandiri.',232,90000),
 ('Bahasa Inggris untuk Presentasi','Livia Anindita','9780000001443','Pendidikan',7,'Contoh pembukaan, penyusunan isi, tanya jawab, dan latihan berbicara dalam presentasi.',256,105000),
 ('Panduan Tanaman di Rumah','Ratna Puspita','9780000001450','Lainnya',8,'Petunjuk umum merawat tanaman dalam pot serta mengenali kebutuhan cahaya dan air.',208,90000),
 ('Mengenal Peta dan Cuaca','Davin Prasetyo','9780000001467','Lainnya',7,'Bacaan pengantar mengenali informasi peta, prakiraan cuaca, dan pengamatan lingkungan.',216,98000),
 ('Fotografi untuk Pemula','Sarah Amanda','9780000001474','Lainnya',6,'Penjelasan komposisi, pencahayaan, dan latihan memotret dengan kamera maupun ponsel.',264,125000),
 ('Resep Dapur Akhir Pekan','Alifia Zahra','9780000001481','Lainnya',8,'Kumpulan ide menu rumahan sederhana dengan langkah memasak yang mudah diikuti.',192,85000);

-- Preserve custom metadata; populate edition pages only when not already set.
UPDATE books SET page_count=320 WHERE isbn='9780735211292' AND page_count IS NULL;
UPDATE books SET page_count=304 WHERE isbn='9780525559474' AND page_count IS NULL;
UPDATE books SET page_count=464 WHERE isbn='9780062316097' AND page_count IS NULL;
UPDATE books SET page_count=379 WHERE isbn='9786024246945' AND page_count IS NULL;
UPDATE books SET page_count=548 WHERE isbn='9789793062792' AND page_count IS NULL;
UPDATE books SET page_count=256 WHERE isbn='9780857197689' AND page_count IS NULL;
UPDATE books SET page_count=208 WHERE isbn='9780143130727' AND page_count IS NULL;
UPDATE books SET page_count=320 WHERE isbn='9786024125189' AND page_count IS NULL;
UPDATE books SET page_count=304 WHERE isbn='9781455586691' AND page_count IS NULL;
UPDATE books SET page_count=208 WHERE isbn='9780062315007' AND page_count IS NULL;
UPDATE books SET page_count=352 WHERE isbn='9786020633213' AND page_count IS NULL;
UPDATE books SET page_count=352 WHERE isbn='9780399590504' AND page_count IS NULL;


-- No STOCK UPDATE on pre-existing books. Available quantity may have changed due
-- to checkout/return; changing it here would create phantom inventory.
