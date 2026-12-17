# Shared records and budgets

Projects reference customer and site IDs. You can reuse them across jobs, and each job still has its own project ID. The migration groups matching legacy customer names and matching site name/address pairs, then copies their references onto existing projects.

Create a customer and site as a project manager or administrator. Create a project using them, then archive one of the records. The old project still shows the reference, but the archived record cannot be selected for another job.

As an accountant, create a cost code for a category of work. As a project manager or accountant, set that code's budget on a project. Each project can have one PHP amount per cost code. Setting a new amount replaces the previous amount. Later milestones compare this plan against commitments and actual costs.
