-- A refusal pauses further requests; repeated requests notify at most once a day.
ALTER TABLE friend_requests ADD COLUMN declined_at timestamptz;
ALTER TABLE friend_requests ADD COLUMN notified_at timestamptz;
UPDATE friend_requests SET notified_at=created_at;
