-- Swipe calls ring a stranger who is ready to talk; friend calls keep requiring a friendship.
ALTER TABLE call_invites ADD COLUMN kind text NOT NULL DEFAULT 'friend'
  CHECK (kind IN ('friend','swipe'));
CREATE INDEX call_invites_swipe_pair ON call_invites (from_id, to_id, created_at)
  WHERE kind = 'swipe';
