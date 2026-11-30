package com.jafar.management.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Work email became a required field for every account. Accounts created
 * before that change may still have a null/blank email in the database;
 * give them a clearly-fake placeholder rather than leaving them blank, so
 * every row satisfies the same "every account has a work email" invariant
 * the API now enforces on every create/update.
 */
@Component
public class EmailBackfillMigration implements ApplicationRunner {
    private final JdbcTemplate jdbcTemplate;

    public EmailBackfillMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        jdbcTemplate.update(
                "UPDATE app_users SET email = CONCAT(username, '@jafar.local') WHERE email IS NULL OR email = ''");
    }
}
