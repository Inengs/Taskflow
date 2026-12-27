CREATE TABLE user_settings (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    week_start VARCHAR(6) NOT NULL DEFAULT 'monday',
    CONSTRAINT user_settings_week_start_check
        CHECK (week_start IN ('monday', 'sunday'))
);
