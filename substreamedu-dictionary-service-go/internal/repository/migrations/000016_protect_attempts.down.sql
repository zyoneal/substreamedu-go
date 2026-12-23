ALTER TABLE assignment_attempts
    DROP CONSTRAINT attempts_protect_assignment,
    ADD CONSTRAINT assignment_attempts_assignment_id_fkey
        FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE;
