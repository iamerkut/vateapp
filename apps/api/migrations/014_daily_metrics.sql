CREATE TABLE daily_metrics(
  day date NOT NULL,
  metric text NOT NULL,
  value numeric NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(day,metric)
);
