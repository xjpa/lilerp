# Document numbers and activity history

A project now has three identifiers. The database ID connects records internally, the project code is chosen by staff, and the document number is assigned when the project is saved. The migration numbers existing projects in creation order and preserves their codes and URLs.

PostgreSQL increments the counter and saves the project and its history in one transaction. A rejected duplicate cannot leave a project, history entry, or counter increment behind. Future documents can use their own prefixes and counters.

Open **History** as an administrator, project manager, or accountant to see who created or archived a shared record or set a project budget. The project detail page links to the history for that job. Set the same budget amount twice, then change it. Only the original amount and the actual change appear in history. The history starts with user actions after this migration. Imported project records and demo seeds are reference data without an attributed user action.

Compare the dates, the responsible user, and the before and after amounts. These details help you trace a reported budget back to a decision.
