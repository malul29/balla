-- Unit numbers and types now follow "Luasan Kavling Sultana.xlsx". Only units that are still available are renamed:
-- issued documents carry the old number, so reserved / sold units, and free units with any history, are left for an admin to review.
UPDATE units SET no_unit = m.new_no, type = m.new_type
FROM (VALUES
  ('D-02','P-02','Premiere'), ('E-11','D-11','Deluxe'), ('E-12','D-12','Deluxe'), ('E-15','D-15','Deluxe'),
  ('E-16','D-16','Deluxe'), ('E-17','D-17','Deluxe'), ('E-18','D-18','Deluxe'), ('E-19','D-19','Deluxe'),
  ('E-20','P-20','Premiere'), ('P-21','D-21','Deluxe'), ('P-24','P-23B','Premiere'),
  ('E-34','E-33B','Executive'), ('E-41','E-39B','Executive')
) AS m(old_no, new_no, new_type)
WHERE lower(units.no_unit) = lower(m.old_no) AND units.status = 'tersedia'
  -- a unit with history keeps its number: old records refer to it by that number
  AND lower(units.no_unit) NOT IN (SELECT x FROM (
  SELECT lower(no_unit) FROM documents UNION SELECT lower(no_unit) FROM cancellations UNION SELECT lower(no_unit) FROM progres_units
  UNION SELECT lower(no_unit) FROM progres_foto UNION SELECT lower(no_unit) FROM punch_items UNION SELECT lower(no_unit) FROM handovers
  UNION SELECT lower(no_unit) FROM berkas_units UNION SELECT lower(no_unit) FROM berkas_items UNION SELECT lower(no_unit) FROM kpr_events
  UNION SELECT lower(no_unit) FROM kas_transaksi UNION SELECT lower(no_unit) FROM stok_mutasi
  UNION SELECT lower(no_unit) FROM commission_payouts UNION SELECT lower(no_unit) FROM prospects
) used(x) WHERE x IS NOT NULL);

-- Lot 22 is new; skipped on a fresh database (the first start seeds the whole stock).
INSERT INTO units (no_unit, type)
SELECT 'D-22', 'Deluxe' WHERE EXISTS (SELECT 1 FROM units) AND NOT EXISTS (SELECT 1 FROM units WHERE lower(no_unit) = 'd-22');
