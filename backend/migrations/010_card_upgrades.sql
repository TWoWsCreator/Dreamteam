CREATE TABLE card_upgrades (
    telegram_id BIGINT NOT NULL,
    operation_id UUID NOT NULL,
    card_id UUID NOT NULL,
    power_before INTEGER NOT NULL CHECK (power_before >= 0),
    cost INTEGER NOT NULL CHECK (cost > 0),
    result JSONB NOT NULL,
    PRIMARY KEY (telegram_id, operation_id),
    FOREIGN KEY (telegram_id, card_id) REFERENCES owned_cards(telegram_id, id)
);

ALTER TABLE wallet_entries
    DROP CONSTRAINT wallet_entries_tokens_delta_check,
    DROP CONSTRAINT wallet_entries_check,
    ADD COLUMN upgrade_operation_id UUID,
    ADD UNIQUE (telegram_id, upgrade_operation_id),
    ADD FOREIGN KEY (telegram_id, upgrade_operation_id) REFERENCES card_upgrades(telegram_id, operation_id),
    ADD CHECK (
        (kind = 'starter' AND operation_id IS NULL AND upgrade_operation_id IS NULL
            AND coins_delta > 0 AND tokens_delta = 0)
        OR (kind = 'pack' AND operation_id IS NOT NULL AND upgrade_operation_id IS NULL
            AND coins_delta < 0 AND tokens_delta >= 0)
        OR (kind = 'upgrade' AND operation_id IS NULL AND upgrade_operation_id IS NOT NULL
            AND coins_delta = 0 AND tokens_delta < 0)
    );
