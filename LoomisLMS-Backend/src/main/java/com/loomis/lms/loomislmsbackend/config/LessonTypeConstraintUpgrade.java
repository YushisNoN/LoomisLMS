package com.loomis.lms.loomislmsbackend.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class LessonTypeConstraintUpgrade implements ApplicationRunner {
    private final JdbcTemplate jdbc;

    public LessonTypeConstraintUpgrade(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        boolean taskRequired = Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists (select 1 from pg_attribute where attrelid = to_regclass('task_comments')
                    and attname = 'task_id' and attnotnull)
                """, Boolean.class));
        if (taskRequired) jdbc.execute("alter table task_comments alter column task_id drop not null");
        boolean legacy = Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists (
                    select 1 from pg_constraint
                    where conrelid = to_regclass('lesson_tasks') and conname = 'lesson_tasks_type_check'
                      and position('WRITTEN' in pg_get_constraintdef(oid)) = 0
                )
                """, Boolean.class));
        if (legacy) {
            jdbc.execute("""
                    alter table lesson_tasks drop constraint lesson_tasks_type_check,
                    add constraint lesson_tasks_type_check check (type in
                       ('THEORY','VIDEO','PRESENTATION','TEST','CODING_TASK','WRITTEN'))
                    """);
        }
    }
}
