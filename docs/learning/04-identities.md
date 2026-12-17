# Sign-in and roles

Better Auth checks the password against a hash and stores a session in PostgreSQL. The browser sends a session cookie on later requests. LilERP reads the user's current role from the database before it allows a protected operation.

Everyone with a company account can view projects. Project managers and administrators can create them. Try signing in first as a purchaser and then as a project manager. Compare the register and open /projects/new directly in both sessions. The server enforces the same rule as the navigation.
