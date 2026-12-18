CREATE TABLE IF NOT EXISTS collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    color TEXT NOT NULL DEFAULT '#3d8bff',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('word', 'phrase', 'sentence')),
    collection_id INTEGER REFERENCES collections(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    lemma TEXT,
    text_hash TEXT NOT NULL DEFAULT '',
    translation TEXT,
    practice_count INTEGER NOT NULL DEFAULT 0,
    last_practiced_at TEXT,
    best_accuracy REAL,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    card_json TEXT,
    due TEXT,
    state INTEGER,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    last_review TEXT
);

CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_id INTEGER NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    review_json TEXT NOT NULL DEFAULT '{}',
    reviewed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contents_kind ON contents(kind);
CREATE INDEX IF NOT EXISTS idx_contents_collection ON contents(collection_id);
CREATE INDEX IF NOT EXISTS idx_contents_lemma ON contents(lemma);
CREATE INDEX IF NOT EXISTS idx_contents_text_hash ON contents(text_hash);

CREATE UNIQUE INDEX IF NOT EXISTS uq_contents_lexical_hash
    ON contents(text_hash)
    WHERE kind IN ('word', 'phrase');

CREATE UNIQUE INDEX IF NOT EXISTS uq_contents_lexical_lemma
    ON contents(lemma)
    WHERE kind IN ('word', 'phrase') AND lemma IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_contents_sentence_hash
    ON contents(collection_id, text_hash)
    WHERE kind = 'sentence' AND collection_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_contents_due ON contents(due) WHERE due IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_reviews_content ON reviews(content_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewed_at ON reviews(reviewed_at);
