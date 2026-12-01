const paths = {
  concepts: [
    ['concepts/execution-model', 'See how a saved definition becomes a Run, when the Operator retries it and what each phase means.', '了解已保存的定义如何产生 Run、Operator 何时重试，以及各个阶段的含义。'],
    ['concepts/architecture', 'Find which component creates a resource, runs the workload or stores the result.', '查明由哪个组件创建资源、运行工作负载或保存结果。'],
    ['concepts/security', 'Review the trust boundaries before granting access to API clients or Kubernetes writers.', '给 API 客户端或 Kubernetes 写入方授权前，先核对各层的权限范围。'],
  ],
  tasks: [
    ['tasks/manage-access', 'Give a person access to the workspace or issue a key to an automation client.', '为成员开通工作区权限，或为自动化客户端签发密钥。'],
    ['tasks/manage-jobs', 'Save a checked definition, confirm that it is ready and set its schedule or retry policy.', '保存已通过检查的定义，确认就绪，并设置调度或重试策略。'],
    ['tasks/trigger-and-observe', 'Look up a Run by its occurrence key and check why it may still be missing.', '用触发回执中的标识定位运行记录，排查尚未出现的记录。'],
    ['tasks/read-logs', 'Find retained output for an Attempt and check for collection gaps.', '查找某次 Attempt 的保留输出，并检查采集缺口。'],
    ['tasks/cancel-a-run', 'Cancel a job or Workflow run and check whether its execution stopped.', '取消作业或 Workflow 的运行，并确认执行是否停止。'],
    ['tasks/functions-and-workflows', 'Invoke a container through the API or run several jobs in dependency order.', '通过 API 调用容器 Function，或按依赖顺序运行多个作业。'],
    ['tasks/checks-and-slos', 'Probe an HTTP endpoint, define a success rate and use an SLO to track its error budget.', '探测 HTTP 端点，定义成功率指标，通过 SLO 查看错误预算。'],
    ['tasks/call-api', 'Authenticate a client, trigger a job with a stable key and look up the result.', '配置客户端认证，携带幂等键触发作业并查询结果。'],
  ],
  tutorials: [
    ['tutorials/first-job', 'Run one assigned job or author a small Shell job. Confirm its terminal phase and check its output.', '运行团队提供的作业，或创建一个 Shell 示例。确认执行终态并查看输出。'],
  ],
  setup: [
    ['setup/prerequisites', 'Choose a version and check access to Kubernetes, PostgreSQL and storage.', '选择要安装的版本，确认具备 Kubernetes、PostgreSQL 和存储访问权限。'],
    ['setup/installation', 'Install from release artifacts or build from source, then set up access and verify a run.', '使用发行产物或从源码安装，配置访问权限并试运行作业。'],
    ['operations/upgrading', 'Check compatibility, back up data and plan the upgrade of an existing installation.', '检查兼容性、备份数据，规划已有安装的升级步骤。'],
  ],
  operations: [
    ['operations/accounts', 'Set up the first administrator and give team members access to their workspace.', '创建首位管理员，并为团队开通工作区权限。'],
    ['operations/troubleshooting', 'Start with the observed failure and collect evidence from the affected component.', '根据故障现象定位组件，查阅对应的事件、日志和运行记录。'],
    ['operations/monitoring', 'Check whether Prometheus is scraping current metrics and which alerts are firing.', '查看 Prometheus 是否采集到了最新指标，以及有哪些告警正在触发。'],
    ['operations/backup-and-recovery', 'Stop writers, back up the database and execution data, then test a separate restore.', '停止写入，备份数据库和执行数据，再在隔离环境中验证恢复。'],
    ['operations/upgrading', 'Stop submissions and writers, migrate data and verify the upgrade before resuming work.', '停止提交和写入，迁移数据并验证升级结果，再恢复工作。'],
    ['operations/limitations', 'Check which upgrades, recovery procedures and workload conditions have been verified.', '查看哪些升级、恢复和工作负载场景已经验证。'],
    ['operations/maintenance', 'Maintain an existing local kind installation without discarding its data.', '维护已有的本地 kind 安装并保留其中的数据。'],
  ],
};

export function guideIndex(group, pages, prefix, zh) {
  const listed = new Set();
  const lines = (paths[group] || []).map(([id, english, chinese]) => {
    const route = `${prefix}/docs/${id}/`;
    const page = pages.find(page => page.route === route);
    if (!page) throw new Error(`Unknown guide index topic: ${route}`);
    listed.add(route);
    return `- [${page.title}](${route})${zh ? '。' : '. '}${zh ? chinese : english}`;
  });
  for (const { route, title } of pages) {
    if (route.startsWith(`${prefix}/docs/${group}/`) && !listed.has(route)) {
      lines.push(`- [${title}](${route})`);
    }
  }
  return lines.join('\n');
}
