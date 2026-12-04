-- Optional physical-edition metadata. Unknown page counts stay NULL rather
-- than attributing an unverified edition's page count to every copy.
ALTER TABLE books ADD COLUMN synopsis TEXT NOT NULL DEFAULT ''
  CHECK(length(synopsis) <= 3000);
ALTER TABLE books ADD COLUMN page_count INTEGER
  CHECK(page_count IS NULL OR page_count BETWEEN 1 AND 10000);

-- Original, short summaries for the three seeded catalog examples.
UPDATE books
SET synopsis = 'Panduan tentang bagaimana perubahan kecil yang dilakukan secara konsisten bisa membentuk kebiasaan baik, mengurangi kebiasaan buruk, dan membantu mencapai tujuan jangka panjang.'
WHERE lower(title)='atomic habits' AND synopsis='';
UPDATE books
SET synopsis = 'Novel tentang kemungkinan hidup yang berbeda ketika seseorang diberi kesempatan melihat kembali pilihan-pilihan yang pernah dibuatnya. Mengangkat penyesalan, harapan, dan arti menjalani hidup.'
WHERE lower(title)='the midnight library' AND synopsis='';
UPDATE books
SET synopsis = 'Penelusuran sejarah manusia dari masa pemburu-pengumpul hingga dunia modern, termasuk perubahan masyarakat, kebudayaan, kepercayaan, dan teknologi.'
WHERE lower(title)='sapiens' AND synopsis='';
