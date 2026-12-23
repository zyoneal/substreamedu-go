ALTER TABLE assignment_attempts
    DROP CONSTRAINT assignment_attempts_assignment_id_fkey,
    ADD CONSTRAINT attempts_protect_assignment
        FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE RESTRICT;
