ALTER TABLE users
  ALTER COLUMN matching
  SET DEFAULT '{"language":"Tümü","country":"Tümü","gender":"Karışık"}';

UPDATE users
SET matching = matching || '{"gender":"Karışık"}'
WHERE NOT matching ? 'gender';

UPDATE users
SET profile = profile || jsonb_build_object(
  'gender',
  CASE
    WHEN email = 'ada@example.test' THEN 'Kadın'
    WHEN email = 'mert@example.test' THEN 'Erkek'
    ELSE 'Belirtmek istemiyorum'
  END
)
WHERE NOT profile ? 'gender';
