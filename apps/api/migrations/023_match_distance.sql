-- Rounded to about one kilometre; set only when the person shares it, cleared when they stop.
ALTER TABLE users ADD COLUMN lat numeric(4,2) CHECK (lat BETWEEN -90 AND 90);
ALTER TABLE users ADD COLUMN lon numeric(5,2) CHECK (lon BETWEEN -180 AND 180);
ALTER TABLE users ADD COLUMN located_at timestamptz;
ALTER TABLE users ADD CONSTRAINT users_location_complete
  CHECK ((lat IS NULL) = (lon IS NULL) AND (lat IS NULL) = (located_at IS NULL));
