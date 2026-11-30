ALTER TABLE lobbies ADD COLUMN match_format TEXT NOT NULL DEFAULT 'mirage'
    CHECK (match_format IN ('mirage', 'bo3'));

ALTER TABLE series DROP CONSTRAINT series_phase_check;
ALTER TABLE series ADD CONSTRAINT series_phase_check
    CHECK (phase IN ('awaiting_veto', 'preparing', 'cancelled', 'finished'));
ALTER TABLE series ADD COLUMN rules_version TEXT;
ALTER TABLE series ADD COLUMN snapshot JSONB;
ALTER TABLE series ADD CONSTRAINT series_snapshot_check
    CHECK (
        (rules_version IS NULL AND snapshot IS NULL)
        OR (rules_version IS NOT NULL AND snapshot IS NOT NULL AND jsonb_typeof(snapshot) = 'object')
    );

CREATE TABLE veto_actions (
    series_id UUID NOT NULL REFERENCES series(id),
    number SMALLINT NOT NULL CHECK (number BETWEEN 1 AND 6),
    seat TEXT NOT NULL CHECK (seat IN ('host', 'guest')),
    action TEXT NOT NULL CHECK (action IN ('ban', 'pick')),
    map TEXT NOT NULL CHECK (map IN ('ancient', 'anubis', 'dust2', 'inferno', 'mirage', 'nuke', 'train')),
    PRIMARY KEY (series_id, number),
    UNIQUE (series_id, map)
);

CREATE TABLE series_maps (
    series_id UUID NOT NULL REFERENCES series(id),
    number SMALLINT NOT NULL CHECK (number BETWEEN 1 AND 3),
    map TEXT NOT NULL CHECK (map IN ('ancient', 'anubis', 'dust2', 'inferno', 'mirage', 'nuke', 'train')),
    host_side TEXT NOT NULL CHECK (host_side IN ('T', 'CT')),
    host_ready BOOLEAN NOT NULL DEFAULT FALSE,
    guest_ready BOOLEAN NOT NULL DEFAULT FALSE,
    result JSONB,
    PRIMARY KEY (series_id, number),
    UNIQUE (series_id, map),
    CHECK (result IS NULL OR (host_ready AND guest_ready))
);
