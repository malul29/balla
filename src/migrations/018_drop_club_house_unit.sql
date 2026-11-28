-- Lot 1 is the club house, not a sale unit (see 016). Removed only while it is still available; documents already issued keep their text.
DELETE FROM units WHERE lower(no_unit) = 'd-01' AND status = 'tersedia';
