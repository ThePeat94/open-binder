UPDATE collections
  SET name = iif(EXISTS (SELECT 1 FROM collections WHERE id != 0 AND name = 'Unsorted'), 'Unsorted (scans)', 'Unsorted')
  WHERE id = 0;
