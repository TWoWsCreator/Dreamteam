ALTER TABLE card_templates
    ALTER COLUMN slot DROP NOT NULL,
    DROP CONSTRAINT card_templates_role_key,
    ADD COLUMN rarity TEXT;

ALTER TABLE accounts
    ADD COLUMN squad_version INTEGER NOT NULL DEFAULT 1 CHECK (squad_version > 0);

CREATE TABLE owned_cards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    telegram_id BIGINT NOT NULL REFERENCES accounts(telegram_id),
    template_code TEXT NOT NULL REFERENCES card_templates(code),
    power INTEGER NOT NULL CHECK (power >= 0),
    UNIQUE (telegram_id, template_code),
    UNIQUE (telegram_id, id)
);

INSERT INTO owned_cards (telegram_id, template_code, power)
SELECT telegram_id, template_code, power FROM team_players;

ALTER TABLE team_players ADD COLUMN card_id UUID;

UPDATE team_players AS slot
SET card_id = card.id
FROM owned_cards AS card
WHERE card.telegram_id = slot.telegram_id AND card.template_code = slot.template_code;

ALTER TABLE team_players
    ALTER COLUMN card_id SET NOT NULL,
    ADD FOREIGN KEY (telegram_id, card_id) REFERENCES owned_cards(telegram_id, id),
    ADD UNIQUE (telegram_id, card_id),
    DROP COLUMN template_code,
    DROP COLUMN power;
