> Repository source: docs/getting-started.md. References marked repository require a source checkout.

# Getting started

To run a container on OrbitJob, you need access to an installation and a
workspace. Your workspace determines which jobs and run history you can see.
Use the Console for the first run or the API if you are connecting a script.

## Choose your starting point

| Your task | Start here |
|---|---|
| Run a job supplied by your team | Run your first job (repository: `tutorials/first-job.md`) |
| Create and run your own container job | Run the Shell example (repository: `tutorials/first-job.md#create-a-job-as-an-author`) |
| Connect a script or service | [Call the API](tasks/call-api.md) |
| Install OrbitJob for a team | Install OrbitJob (repository: `setup/installation.md`) |
| Understand runs, retries and uncertain outcomes | [Execution model](concepts/execution-model.md) |

## Obtain access

Ask your installation or workspace administrator for the trusted Console
address, such as `https://orbitjob.example.com/console/`, and a workspace
invitation or an account with active membership. For an existing job, ask
which job you can run. For your own job, ask for a mapped execution namespace
and authoring access. [Manage access](tasks/manage-access.md#select-the-required-capabilities)
lists the permissions for triggering, authoring, reading runs and reading logs.

Sign in with your personal username and password. In **Account**, select an
active workspace and choose **Open workspace**. For API automation, obtain a
separate named key and send it in the authorization header. See
accounts (repository: `accounts.md`) for invitations, passwords, sessions and administrator
setup.

For an existing job, the default Operator preset includes the trigger, run
history and log permissions. A Viewer needs an additional grant to trigger a
job. To create a job, ask for `job:Apply`, even if your invitation used the
Administrator preset. That preset also needs an additional grant to read
execution logs. Your effective workspace policies determine access.

## Follow one execution

Run your first job (repository: `tutorials/first-job.md`) lists the required permissions
before you trigger a job. Keep the trigger receipt until you match the request
to its run. Check the run for a confirmed phase such as `Succeeded`, `Failed`
or `Canceled`. If it shows `ExecutionUnknown` or `CancelUnknown`, continue
observing the run. Check output separately with the log permission.

Use [triggering and observation](tasks/trigger-and-observe.md) to locate a
pending or uncertain run, [cancellation](tasks/cancel-a-run.md) to request a
stop or [reading logs](tasks/read-logs.md) to interpret retained output.
