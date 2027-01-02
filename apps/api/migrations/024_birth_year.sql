-- Only the year, never the full date; optional, and cleared when the person removes it.
ALTER TABLE users ADD COLUMN birth_year smallint CHECK (birth_year BETWEEN 1900 AND 2100);
