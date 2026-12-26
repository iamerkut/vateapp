-- Photos uploaded before this were promised to friends and mutual likes only, so they stay
-- hidden in Swipe until their owner turns them on. New uploads state the wider visibility.
ALTER TABLE avatars ADD COLUMN swipe_visible boolean NOT NULL DEFAULT false;
