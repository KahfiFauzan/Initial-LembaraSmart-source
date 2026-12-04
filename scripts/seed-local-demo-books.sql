-- LEMBARASMART LOCAL TEST DATA ONLY. Never apply to production D1.
-- Adds 9 sample titles with illustrative copy counts and completes page metadata.
-- Page counts refer to the selected ISBN/edition and may differ on another printing.
-- Requires migrations through 0021. New books automatically receive book_copies
-- from the existing triggers; previously created copies/loans/users are preserved.
BEGIN TRANSACTION;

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

-- Expand the three original *demo* books only. Physical-copy triggers
-- automatically create missing LSB identifiers without duplicating existing labels.
-- Do not lower inventory that was already adjusted by an admin.
UPDATE books SET stock=10 WHERE isbn IN
 ('9780735211292','9780525559474','9780062316097') AND stock<10;

COMMIT;
