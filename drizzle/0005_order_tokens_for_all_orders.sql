-- Give existing online and delivery orders a reference token. Repair duplicate
-- legacy tokens first, then enforce uniqueness for all future orders.
WITH numbered_tokens AS (
  SELECT id, pickup_token,
         row_number() OVER (PARTITION BY pickup_token ORDER BY id) AS token_rank
  FROM orders
  WHERE pickup_token IS NOT NULL
), orders_needing_tokens AS (
  SELECT id FROM orders WHERE pickup_token IS NULL
  UNION
  SELECT id FROM numbered_tokens WHERE token_rank > 1
)
UPDATE orders AS target
SET pickup_token = upper(substr(md5(random()::text || clock_timestamp()::text || target.id::text), 1, 12))
FROM orders_needing_tokens AS pending
WHERE target.id = pending.id;

CREATE UNIQUE INDEX IF NOT EXISTS orders_pickup_token_unique ON orders (pickup_token);
