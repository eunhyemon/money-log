-- Create one user in Authentication > Users first, then replace the UUID with that user's actual UUID.
-- Run only in SQL Editor as project administrator. Do not publish the filled-in file to GitHub.
insert into money_log_private.owner (user_id)
values ('REPLACE_WITH_AUTH_USER_UUID'::uuid);
