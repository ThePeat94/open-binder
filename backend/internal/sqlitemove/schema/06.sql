INSERT INTO collections (id, name)
  SELECT 0, iif(count(*) = 0, 'Ohne Kollektion', 'Ohne Kollektion (Scans)')
  FROM collections WHERE name = 'Ohne Kollektion';
