-- A person can also be reported from their Swipe card, before any call exists.
ALTER TABLE reports ALTER COLUMN call_id DROP NOT NULL;
