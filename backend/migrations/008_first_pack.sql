ALTER TABLE wallets ALTER COLUMN coins SET DEFAULT 200;

WITH created AS (
    INSERT INTO wallets (telegram_id)
    SELECT telegram_id FROM accounts
    ON CONFLICT (telegram_id) DO NOTHING
    RETURNING telegram_id, coins
)
INSERT INTO wallet_entries (telegram_id, kind, coins_delta, tokens_delta)
SELECT telegram_id, 'starter', coins, 0 FROM created;

INSERT INTO card_templates (code, slot, role, name, description, power, rarity) VALUES
    ('pack-radar', NULL, 'Support', 'Радар', 'Помогает команде подготовить выход', 50, 'Обычная'),
    ('pack-nord', NULL, 'AWP', 'Норд', 'Контролирует дальние позиции', 50, 'Редкая');

INSERT INTO pack_offers (id, name, price, duplicate_tokens, active)
VALUES ('players', 'Пак игроков', 100, 20, TRUE);

INSERT INTO pack_pool (offer_id, template_code, weight) VALUES
    ('players', 'pack-radar', 80),
    ('players', 'pack-nord', 20);
