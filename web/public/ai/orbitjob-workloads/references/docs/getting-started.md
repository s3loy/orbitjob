> Repository source: docs/getting-started.md. References marked repository require a source checkout.

# Getting started

Build OrbitJob from source, install it on a local kind cluster, and run a Shell
job from the Console. The job prints `hello from OrbitJob`, which you can read
back from its execution log.

## What you need

- Start Docker with BuildKit, at least 4 vCPUs and 8 GiB of memory. The disk
  that holds Docker storage needs at least 40 GiB of free space.
- Install Git, Bash, Go 1.27.4 or later, GNU make, kind, Helm 4, `kubectl`,
  netcat, OpenSSL, and `shasum`. Match the `kubectl` major and minor versions
  to the kind Kubernetes server. The build runs Node.js inside Docker.
- With the default settings, keep local ports 15432 and 18080 free for
  database setup and Console access.

<a id="choose-your-starting-point"></a>

## Install in kind

1. Clone the repository and run the quickstart helper. If you already have a
   checkout, run the last command from its root.

   ```bash
   git clone --branch dev https://github.com/s3loy/orbitjob.git
   cd orbitjob
   bash scripts/quickstart.sh
   ```

   The helper checks Docker resources, prepares the `orbitjob-dev` cluster and
   PostgreSQL, builds and loads the component images, and waits for Helm to
   finish installing OrbitJob. It selects `kind-orbitjob-dev` as your current
   Kubernetes context. Look for `[quickstart] [OK] quickstart complete`.

   If the cluster already contains an installation or database, the helper
   stops. You can keep using that installation or follow the upgrade procedure
   at the end of this page.

2. Check the resources before you open the Console.

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     get deployments,statefulsets,daemonsets,pvc
   ```

   For the OrbitJob Deployments and StatefulSet, both numbers in `READY`
   should match. For the log collector DaemonSet, `READY` should match
   `DESIRED`. The archive PVC should show `Bound`.

   If a component is not ready, inspect its Pod events and logs before
   continuing. Keep the first error from the helper if installation failed.

<a id="obtain-access"></a>

## Open the Console

1. In another terminal, start a port-forward and leave it running. Open
   `http://localhost:18080/console/` when `kubectl` starts forwarding.

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     port-forward service/orbitjob-admin-api 18080:8080
   ```

2. On a fresh installation, read the initial password in the first terminal.
   Keep the password private.

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     get secret orbitjob-initial-admin \
     -o 'go-template={{.data.password | base64decode}}{{"\n"}}'
   ```

3. Sign in as `admin`. In **Account → Change password**, enter a new password
   of at least 15 characters and select **Change password and sign out**.
4. Sign in with the new password. Under **Account**, select the Default
   workspace and choose **Open workspace**. Then remove the initial credential
   from the cluster.

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     delete secret orbitjob-initial-admin
   ```

<a id="follow-one-execution"></a>

## Run a Shell job

1. In the Default workspace, open **Jobs → Create a job**. Enter the name,
   namespace and script. The local chart maps the `default` namespace to
   this workspace.

   | Setting | Value |
   | --- | --- |
   | Name | `hello-orbitjob` |
   | Namespace | `default` |
   | Shell script | `printf 'hello from OrbitJob\n'` |

   Keep the defaults. The job uses **Manual only**, the **Shell** runtime
   (`busybox:1.37.0`), a 120-second timeout, one attempt and a Kubernetes Job
   backoff limit of zero.

2. Select **Review and save**, then **Check against cluster**. The Admin API
   needs registry access to resolve the image tag, and the kind nodes need
   access to pull the resolved image. Review the image digest, select
   **Save definition**, and choose **Confirm save**.
3. Wait for **Saved version is ready**. Select **Run once**, then
   **Confirm run**. Open **View run** from the receipt and wait for
   `Succeeded`.
4. In **Execution logs**, select **Refresh output** if needed and find
   `hello from OrbitJob`. The job has no schedule, so you can run it again
   whenever you need a check. When you finish, stop the port-forward with
   Ctrl+C in its terminal.

## Next steps

Use Local development (repository: `local-deployment.md`) to rebuild and redeploy from your
checkout. For a team cluster, follow Install OrbitJob (repository: `setup/installation.md`).
If kind already holds an OrbitJob installation you want to keep, follow
Upgrade OrbitJob (repository: `operations/upgrading.md`). If the initial install failed,
see Installation recovery (repository: `setup/installation.md#if-installation-fails`).

If your team already gave you an account, follow
Run your first job (repository: `tutorials/first-job.md`) on their installation.
