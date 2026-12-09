ALTER TABLE tactics ADD COLUMN approach TEXT NOT NULL DEFAULT 'standard'
    CHECK (approach IN ('standard', 'control', 'flank', 'stack'));
