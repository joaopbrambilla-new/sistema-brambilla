-- Fix tasks.template_id FK to use ON DELETE SET NULL
-- Hard-deleting a task_template failed with FK violation when tasks referenced it.
ALTER TABLE tasks DROP CONSTRAINT tasks_template_id_fkey;
ALTER TABLE tasks ADD CONSTRAINT tasks_template_id_fkey
  FOREIGN KEY (template_id) REFERENCES task_templates(id) ON DELETE SET NULL;
