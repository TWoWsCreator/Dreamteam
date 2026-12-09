CREATE TABLE wallets (
    telegram_id BIGINT PRIMARY KEY REFERENCES accounts(telegram_id),
    coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
    tokens INTEGER NOT NULL DEFAULT 0 CHECK (tokens >= 0)
);

CREATE TABLE pack_offers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price > 0),
    duplicate_tokens INTEGER NOT NULL CHECK (duplicate_tokens > 0),
    active BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX one_active_pack ON pack_offers (active) WHERE active;

CREATE TABLE pack_pool (
    offer_id TEXT NOT NULL REFERENCES pack_offers(id),
    template_code TEXT NOT NULL REFERENCES card_templates(code),
    weight INTEGER NOT NULL CHECK (weight > 0),
    PRIMARY KEY (offer_id, template_code)
);

CREATE TABLE pack_openings (
    telegram_id BIGINT NOT NULL REFERENCES accounts(telegram_id),
    operation_id UUID NOT NULL,
    offer_id TEXT NOT NULL REFERENCES pack_offers(id),
    price INTEGER NOT NULL CHECK (price > 0),
    result JSONB NOT NULL,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (telegram_id, operation_id)
);
CREATE INDEX pack_openings_recent ON pack_openings (telegram_id, opened_at DESC, operation_id DESC);

CREATE TABLE wallet_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    telegram_id BIGINT NOT NULL REFERENCES wallets(telegram_id),
    operation_id UUID,
    kind TEXT NOT NULL,
    coins_delta INTEGER NOT NULL,
    tokens_delta INTEGER NOT NULL CHECK (tokens_delta >= 0),
    UNIQUE (telegram_id, operation_id),
    FOREIGN KEY (telegram_id, operation_id) REFERENCES pack_openings(telegram_id, operation_id),
    CHECK (
        (kind = 'starter' AND operation_id IS NULL AND coins_delta > 0 AND tokens_delta = 0)
        OR (kind = 'pack' AND operation_id IS NOT NULL AND coins_delta < 0)
    )
);
CREATE UNIQUE INDEX one_starter_credit ON wallet_entries (telegram_id) WHERE kind = 'starter';
