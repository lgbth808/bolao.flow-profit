-- Manual, idempotent creation for the Amigos SoDoido domain pool.
-- Run against the production Postgres database only after confirming the
-- multi-domain app deployment is active. This does not create games, players,
-- predictions, or payments.
INSERT INTO "Pool" (
  "id",
  "name",
  "pixKey",
  "pixOwner",
  "createdAt",
  "updatedAt"
)
VALUES (
  'pool_amigos_sodoido_20260703',
  'Amigos SóDoido',
  '91 98258-5313',
  'Rosely Silva',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;
