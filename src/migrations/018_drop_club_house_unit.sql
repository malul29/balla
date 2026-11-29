-- Lot 1 is the club house, not a sale unit (see 016). Removed only while it is still available and nothing
-- refers to it (documents, cancellations, construction, files…), so no history loses its unit.
DELETE FROM units WHERE lower(no_unit) = 'd-01' AND status = 'tersedia'
  AND lower(no_unit) NOT IN (SELECT x FROM (
  SELECT lower(no_unit) FROM documents UNION SELECT lower(no_unit) FROM cancellations UNION SELECT lower(no_unit) FROM progres_units
  UNION SELECT lower(no_unit) FROM progres_foto UNION SELECT lower(no_unit) FROM punch_items UNION SELECT lower(no_unit) FROM handovers
  UNION SELECT lower(no_unit) FROM berkas_units UNION SELECT lower(no_unit) FROM berkas_items UNION SELECT lower(no_unit) FROM kpr_events
  UNION SELECT lower(no_unit) FROM kas_transaksi UNION SELECT lower(no_unit) FROM stok_mutasi
  UNION SELECT lower(no_unit) FROM commission_payouts UNION SELECT lower(no_unit) FROM prospects
) used(x) WHERE x IS NOT NULL);
