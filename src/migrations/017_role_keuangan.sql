-- Third role: "keuangan" (staff work plus every money screen). Existing accounts keep their role.
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'keuangan', 'staff'));
