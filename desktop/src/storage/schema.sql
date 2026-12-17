CREATE TABLE IF NOT EXISTS collections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                color TEXT NOT NULL DEFAULT '#3d8bff',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sentences (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL,
                text_hash TEXT NOT NULL DEFAULT '',
                translation TEXT,
                voice TEXT,
                speed REAL NOT NULL DEFAULT 1.0,
                collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
                chunks_json TEXT NOT NULL,
                units_json TEXT NOT NULL,
                practice_count INTEGER NOT NULL DEFAULT 0,
                last_practiced_at TEXT,
                best_accuracy REAL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS words (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lemma TEXT NOT NULL,
                display TEXT NOT NULL,
                text_hash TEXT NOT NULL DEFAULT '',
                upos TEXT,
                phonetic TEXT,
                meaning TEXT,
                inflections_json TEXT NOT NULL DEFAULT '[]',
                collocations_json TEXT NOT NULL DEFAULT '[]',
                examples_json TEXT NOT NULL DEFAULT '[]',
                generated_at TEXT,
                collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
                kind TEXT NOT NULL DEFAULT 'word',
                language TEXT NOT NULL DEFAULT 'en',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(lemma, language)
            );

            CREATE TABLE IF NOT EXISTS word_cards (
                word_id INTEGER PRIMARY KEY REFERENCES words(id) ON DELETE CASCADE,
                card_json TEXT NOT NULL,
                due TEXT NOT NULL,
                state INTEGER NOT NULL,
                reps INTEGER NOT NULL DEFAULT 0,
                lapses INTEGER NOT NULL DEFAULT 0,
                last_review TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS word_reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
                rating INTEGER NOT NULL,
                review_json TEXT NOT NULL,
                reviewed_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_word_cards_due
                ON word_cards(due);
            CREATE INDEX IF NOT EXISTS idx_word_reviews_word
                ON word_reviews(word_id);

            CREATE TABLE IF NOT EXISTS sentence_cards (
                sentence_id INTEGER PRIMARY KEY REFERENCES sentences(id) ON DELETE CASCADE,
                card_json TEXT NOT NULL,
                due TEXT NOT NULL,
                state INTEGER NOT NULL,
                reps INTEGER NOT NULL DEFAULT 0,
                lapses INTEGER NOT NULL DEFAULT 0,
                last_review TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_sentence_cards_due
                ON sentence_cards(due);

            CREATE TABLE IF NOT EXISTS sentence_reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sentence_id INTEGER NOT NULL REFERENCES sentences(id) ON DELETE CASCADE,
                rating INTEGER NOT NULL,
                review_json TEXT NOT NULL,
                reviewed_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_sentence_reviews_sentence
                ON sentence_reviews(sentence_id);
