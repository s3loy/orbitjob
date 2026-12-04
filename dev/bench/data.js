window.BENCHMARK_DATA = {
  "lastUpdate": 1796366577659,
  "repoUrl": "https://github.com/s3loy/orbitjob",
  "entries": {
    "Benchmark": [
      {
        "commit": {
          "author": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "committer": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "distinct": true,
          "id": "4a11d9112640b0712f4b2fddd837fda78b83ba78",
          "message": "docs: install v0.2.1 in quick start",
          "timestamp": "2026-09-21T21:48:26+08:00",
          "tree_id": "a9922de4b6ba8e4710f864c885da0a39cd5e4c02",
          "url": "https://github.com/s3loy/orbitjob/commit/4a11d9112640b0712f4b2fddd837fda78b83ba78"
        },
        "date": 1789998776430,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1517,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1517,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1648,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "903921 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1648,
            "unit": "ns/op",
            "extra": "903921 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "903921 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "903921 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1600,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1600,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 36.85,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "34388678 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 36.85,
            "unit": "ns/op",
            "extra": "34388678 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "34388678 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "34388678 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 33.32,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "37546508 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 33.32,
            "unit": "ns/op",
            "extra": "37546508 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "37546508 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "37546508 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 242.4,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "4565331 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 242.4,
            "unit": "ns/op",
            "extra": "4565331 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "4565331 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "4565331 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 203.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "5731410 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 203.8,
            "unit": "ns/op",
            "extra": "5731410 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "5731410 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "5731410 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 14.28,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "83830675 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 14.28,
            "unit": "ns/op",
            "extra": "83830675 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "83830675 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "83830675 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 14299,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "84534 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 14299,
            "unit": "ns/op",
            "extra": "84534 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "84534 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "84534 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2450,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "468744 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2450,
            "unit": "ns/op",
            "extra": "468744 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "468744 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "468744 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2884,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "406017 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2884,
            "unit": "ns/op",
            "extra": "406017 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "406017 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "406017 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 347.7,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3423298 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 347.7,
            "unit": "ns/op",
            "extra": "3423298 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3423298 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3423298 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 257.8,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4626487 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 257.8,
            "unit": "ns/op",
            "extra": "4626487 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4626487 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4626487 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 251.1,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "4980258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 251.1,
            "unit": "ns/op",
            "extra": "4980258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "4980258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4980258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 152.4,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "7907388 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 152.4,
            "unit": "ns/op",
            "extra": "7907388 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "7907388 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7907388 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1240,
            "unit": "ns/op\t    2384 B/op\t       9 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1240,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2384,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 9,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 1794,
            "unit": "ns/op\t    2720 B/op\t      13 allocs/op",
            "extra": "625911 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1794,
            "unit": "ns/op",
            "extra": "625911 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 2720,
            "unit": "B/op",
            "extra": "625911 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 13,
            "unit": "allocs/op",
            "extra": "625911 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 5.927,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "202005184 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 5.927,
            "unit": "ns/op",
            "extra": "202005184 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "202005184 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "202005184 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 75.69,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "16024808 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 75.69,
            "unit": "ns/op",
            "extra": "16024808 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "16024808 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "16024808 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 52.15,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "22949629 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 52.15,
            "unit": "ns/op",
            "extra": "22949629 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "22949629 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "22949629 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 268.9,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "4591179 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 268.9,
            "unit": "ns/op",
            "extra": "4591179 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "4591179 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "4591179 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 70.75,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "14715130 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 70.75,
            "unit": "ns/op",
            "extra": "14715130 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "14715130 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "14715130 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 827.6,
            "unit": "ns/op\t     311 B/op\t       7 allocs/op",
            "extra": "1396039 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 827.6,
            "unit": "ns/op",
            "extra": "1396039 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 311,
            "unit": "B/op",
            "extra": "1396039 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1396039 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 2955,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "391504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 2955,
            "unit": "ns/op",
            "extra": "391504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "391504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "391504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 99.5,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "28728204 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 99.5,
            "unit": "ns/op",
            "extra": "28728204 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "28728204 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "28728204 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 118.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "9930572 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 118.7,
            "unit": "ns/op",
            "extra": "9930572 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "9930572 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "9930572 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 156.9,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "16351339 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 156.9,
            "unit": "ns/op",
            "extra": "16351339 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "16351339 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "16351339 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "committer": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "distinct": true,
          "id": "d12cca01a2e16eba808043dc98358f35ace4709e",
          "message": "fix(release): accept missing docker hub repositories",
          "timestamp": "2026-09-21T22:13:05+08:00",
          "tree_id": "912d1a52dccc09807f313590cb5f50439b5943ee",
          "url": "https://github.com/s3loy/orbitjob/commit/d12cca01a2e16eba808043dc98358f35ace4709e"
        },
        "date": 1790000196781,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1456,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1456,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1644,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "744615 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1644,
            "unit": "ns/op",
            "extra": "744615 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "744615 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "744615 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1584,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "643281 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1584,
            "unit": "ns/op",
            "extra": "643281 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "643281 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "643281 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 40.85,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "28160574 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 40.85,
            "unit": "ns/op",
            "extra": "28160574 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "28160574 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "28160574 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 32.57,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "42344571 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 32.57,
            "unit": "ns/op",
            "extra": "42344571 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "42344571 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "42344571 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 244.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "4898534 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 244.7,
            "unit": "ns/op",
            "extra": "4898534 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "4898534 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "4898534 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 204.4,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "5848873 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 204.4,
            "unit": "ns/op",
            "extra": "5848873 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "5848873 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "5848873 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 14.33,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "84756769 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 14.33,
            "unit": "ns/op",
            "extra": "84756769 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "84756769 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "84756769 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 13682,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "86203 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 13682,
            "unit": "ns/op",
            "extra": "86203 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "86203 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "86203 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2460,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "460794 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2460,
            "unit": "ns/op",
            "extra": "460794 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "460794 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "460794 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2803,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "405151 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2803,
            "unit": "ns/op",
            "extra": "405151 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "405151 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "405151 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 349.2,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3417372 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 349.2,
            "unit": "ns/op",
            "extra": "3417372 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3417372 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3417372 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 258.2,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4566296 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 258.2,
            "unit": "ns/op",
            "extra": "4566296 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4566296 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4566296 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 241.6,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "4965228 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 241.6,
            "unit": "ns/op",
            "extra": "4965228 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "4965228 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4965228 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 149.2,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "8013678 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 149.2,
            "unit": "ns/op",
            "extra": "8013678 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "8013678 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "8013678 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1184,
            "unit": "ns/op\t    2384 B/op\t       9 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1184,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2384,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 9,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 1701,
            "unit": "ns/op\t    2720 B/op\t      13 allocs/op",
            "extra": "629004 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1701,
            "unit": "ns/op",
            "extra": "629004 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 2720,
            "unit": "B/op",
            "extra": "629004 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 13,
            "unit": "allocs/op",
            "extra": "629004 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 5.985,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "199316590 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 5.985,
            "unit": "ns/op",
            "extra": "199316590 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "199316590 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "199316590 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 74.98,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "16015324 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 74.98,
            "unit": "ns/op",
            "extra": "16015324 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "16015324 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "16015324 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 52.91,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "23016102 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 52.91,
            "unit": "ns/op",
            "extra": "23016102 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "23016102 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "23016102 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 253,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "4741190 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 253,
            "unit": "ns/op",
            "extra": "4741190 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "4741190 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "4741190 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 69.14,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "16897338 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 69.14,
            "unit": "ns/op",
            "extra": "16897338 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "16897338 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "16897338 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 729.6,
            "unit": "ns/op\t     303 B/op\t       7 allocs/op",
            "extra": "1534656 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 729.6,
            "unit": "ns/op",
            "extra": "1534656 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 303,
            "unit": "B/op",
            "extra": "1534656 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1534656 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 2847,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "503218 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 2847,
            "unit": "ns/op",
            "extra": "503218 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "503218 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "503218 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 68.26,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "24762102 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 68.26,
            "unit": "ns/op",
            "extra": "24762102 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "24762102 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "24762102 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 111.9,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "13987046 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 111.9,
            "unit": "ns/op",
            "extra": "13987046 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "13987046 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "13987046 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 154.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "13072690 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 154.7,
            "unit": "ns/op",
            "extra": "13072690 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "13072690 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "13072690 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "109007497+s3loy@users.noreply.github.com",
            "name": "s3loy7351",
            "username": "s3loy"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "ee7537f511ae7556d5383896cb305e93e598d9d5",
          "message": "Automate repository governance (#65)\n\nOrbitJob's merge and issue-triage paths still depended on maintainer\nmemory after the first release.\n\nThis adds structured issue forms and path-based area labels, and gives\nthe existing CI chain a single required pull-request gate. Push checks\nuse separate names so a successful dev build cannot satisfy the main PR\nruleset for the same commit.\n\nThe repository now requires up-to-date pull requests into main, resolved\nconversations, linear squash history, and the existing integration,\nlint, vulnerability, and dependency checks. Auto-merge, branch updates,\nbranch cleanup, and secret push protection are enabled.",
          "timestamp": "2026-09-21T23:53:14+08:00",
          "tree_id": "060764bfe3d842eb7aa5cc26d0f2db224fbb4f7d",
          "url": "https://github.com/s3loy/orbitjob/commit/ee7537f511ae7556d5383896cb305e93e598d9d5"
        },
        "date": 1790006141624,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1398,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1398,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1695,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "731229 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1695,
            "unit": "ns/op",
            "extra": "731229 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "731229 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "731229 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1680,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "767569 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1680,
            "unit": "ns/op",
            "extra": "767569 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "767569 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "767569 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 36.36,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "28472172 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 36.36,
            "unit": "ns/op",
            "extra": "28472172 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "28472172 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "28472172 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 35.38,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "29216776 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 35.38,
            "unit": "ns/op",
            "extra": "29216776 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "29216776 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "29216776 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 242.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "4989544 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 242.7,
            "unit": "ns/op",
            "extra": "4989544 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "4989544 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "4989544 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 203.6,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "5850978 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 203.6,
            "unit": "ns/op",
            "extra": "5850978 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "5850978 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "5850978 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 14.18,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "84971241 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 14.18,
            "unit": "ns/op",
            "extra": "84971241 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "84971241 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "84971241 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 13436,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "89041 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 13436,
            "unit": "ns/op",
            "extra": "89041 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "89041 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "89041 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2387,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "467888 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2387,
            "unit": "ns/op",
            "extra": "467888 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "467888 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "467888 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2744,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "415999 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2744,
            "unit": "ns/op",
            "extra": "415999 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "415999 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "415999 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 347.1,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3310320 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 347.1,
            "unit": "ns/op",
            "extra": "3310320 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3310320 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3310320 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 258.6,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4664484 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 258.6,
            "unit": "ns/op",
            "extra": "4664484 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4664484 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4664484 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 238.1,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "5041328 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 238.1,
            "unit": "ns/op",
            "extra": "5041328 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "5041328 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "5041328 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 146.3,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "8032761 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 146.3,
            "unit": "ns/op",
            "extra": "8032761 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "8032761 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "8032761 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1201,
            "unit": "ns/op\t    2384 B/op\t       9 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1201,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2384,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 9,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 1703,
            "unit": "ns/op\t    2720 B/op\t      13 allocs/op",
            "extra": "692601 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1703,
            "unit": "ns/op",
            "extra": "692601 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 2720,
            "unit": "B/op",
            "extra": "692601 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 13,
            "unit": "allocs/op",
            "extra": "692601 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 5.939,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "199306994 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 5.939,
            "unit": "ns/op",
            "extra": "199306994 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "199306994 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "199306994 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 75.25,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "15848330 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 75.25,
            "unit": "ns/op",
            "extra": "15848330 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "15848330 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "15848330 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 52.51,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "23149080 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 52.51,
            "unit": "ns/op",
            "extra": "23149080 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "23149080 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "23149080 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 253.7,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "4719223 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 253.7,
            "unit": "ns/op",
            "extra": "4719223 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "4719223 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "4719223 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 69.05,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "17053552 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 69.05,
            "unit": "ns/op",
            "extra": "17053552 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "17053552 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "17053552 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 710.7,
            "unit": "ns/op\t     301 B/op\t       7 allocs/op",
            "extra": "1582234 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 710.7,
            "unit": "ns/op",
            "extra": "1582234 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 301,
            "unit": "B/op",
            "extra": "1582234 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1582234 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 3039,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "523209 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 3039,
            "unit": "ns/op",
            "extra": "523209 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "523209 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "523209 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 75.55,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "28312162 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 75.55,
            "unit": "ns/op",
            "extra": "28312162 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "28312162 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "28312162 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 75.66,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "20413966 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 75.66,
            "unit": "ns/op",
            "extra": "20413966 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "20413966 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "20413966 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 105.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "15071872 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 105.8,
            "unit": "ns/op",
            "extra": "15071872 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "15071872 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "15071872 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "109007497+s3loy@users.noreply.github.com",
            "name": "s3loy7351",
            "username": "s3loy"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "c9fcab4ffd6d7f45ef736942b85a85bae8da82e1",
          "message": "chore(release): prepare v0.3.0",
          "timestamp": "2026-12-02T01:10:20+08:00",
          "tree_id": "92d6cda6ed216ba35217ad79a1322aa7d5e76553",
          "url": "https://github.com/s3loy/orbitjob/commit/c9fcab4ffd6d7f45ef736942b85a85bae8da82e1"
        },
        "date": 1796145192128,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1374,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1374,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1624,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "911301 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1624,
            "unit": "ns/op",
            "extra": "911301 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "911301 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "911301 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1698,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "731181 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1698,
            "unit": "ns/op",
            "extra": "731181 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "731181 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "731181 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 24.79,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "49908386 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 24.79,
            "unit": "ns/op",
            "extra": "49908386 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "49908386 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "49908386 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 22.61,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "46610239 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 22.61,
            "unit": "ns/op",
            "extra": "46610239 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "46610239 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "46610239 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 190.2,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "6184774 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 190.2,
            "unit": "ns/op",
            "extra": "6184774 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "6184774 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "6184774 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 630.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "1942952 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 630.8,
            "unit": "ns/op",
            "extra": "1942952 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "1942952 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "1942952 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 38.6,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "33211006 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 38.6,
            "unit": "ns/op",
            "extra": "33211006 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "33211006 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "33211006 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 15134,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "79509 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 15134,
            "unit": "ns/op",
            "extra": "79509 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "79509 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "79509 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2452,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "462307 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2452,
            "unit": "ns/op",
            "extra": "462307 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "462307 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "462307 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2805,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "403250 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2805,
            "unit": "ns/op",
            "extra": "403250 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "403250 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "403250 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 330.1,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3631149 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 330.1,
            "unit": "ns/op",
            "extra": "3631149 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3631149 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3631149 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 247.7,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4799005 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 247.7,
            "unit": "ns/op",
            "extra": "4799005 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4799005 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4799005 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 252.3,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "4644802 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 252.3,
            "unit": "ns/op",
            "extra": "4644802 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "4644802 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4644802 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 151.6,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "7992980 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 151.6,
            "unit": "ns/op",
            "extra": "7992980 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "7992980 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7992980 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1503,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "688208 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1503,
            "unit": "ns/op",
            "extra": "688208 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "688208 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "688208 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 2799,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "416487 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 2799,
            "unit": "ns/op",
            "extra": "416487 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "416487 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "416487 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 14.06,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "84864536 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 14.06,
            "unit": "ns/op",
            "extra": "84864536 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "84864536 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "84864536 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 160.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "7497493 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 160.7,
            "unit": "ns/op",
            "extra": "7497493 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "7497493 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "7497493 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 100.6,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "11945424 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 100.6,
            "unit": "ns/op",
            "extra": "11945424 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "11945424 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "11945424 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 229.6,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "5166537 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 229.6,
            "unit": "ns/op",
            "extra": "5166537 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "5166537 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "5166537 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 66.63,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "17823622 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 66.63,
            "unit": "ns/op",
            "extra": "17823622 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "17823622 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "17823622 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 1024,
            "unit": "ns/op\t     341 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 1024,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 341,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 2828,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "361672 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 2828,
            "unit": "ns/op",
            "extra": "361672 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "361672 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "361672 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 66.39,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "15698504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 66.39,
            "unit": "ns/op",
            "extra": "15698504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "15698504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "15698504 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 65.25,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "18654015 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 65.25,
            "unit": "ns/op",
            "extra": "18654015 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "18654015 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "18654015 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 131.2,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "14954376 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 131.2,
            "unit": "ns/op",
            "extra": "14954376 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "14954376 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "14954376 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "109007497+s3loy@users.noreply.github.com",
            "name": "s3loy7351",
            "username": "s3loy"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "ee7537f511ae7556d5383896cb305e93e598d9d5",
          "message": "Automate repository governance (#65)\n\nOrbitJob's merge and issue-triage paths still depended on maintainer\nmemory after the first release.\n\nThis adds structured issue forms and path-based area labels, and gives\nthe existing CI chain a single required pull-request gate. Push checks\nuse separate names so a successful dev build cannot satisfy the main PR\nruleset for the same commit.\n\nThe repository now requires up-to-date pull requests into main, resolved\nconversations, linear squash history, and the existing integration,\nlint, vulnerability, and dependency checks. Auto-merge, branch updates,\nbranch cleanup, and secret push protection are enabled.",
          "timestamp": "2026-09-21T23:53:14+08:00",
          "tree_id": "060764bfe3d842eb7aa5cc26d0f2db224fbb4f7d",
          "url": "https://github.com/s3loy/orbitjob/commit/ee7537f511ae7556d5383896cb305e93e598d9d5"
        },
        "date": 1796146610525,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 749.1,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1470280 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 749.1,
            "unit": "ns/op",
            "extra": "1470280 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1470280 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1470280 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 877.1,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "1336243 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 877.1,
            "unit": "ns/op",
            "extra": "1336243 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "1336243 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1336243 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 935.7,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "1246606 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 935.7,
            "unit": "ns/op",
            "extra": "1246606 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "1246606 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1246606 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 18.07,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "58398129 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 18.07,
            "unit": "ns/op",
            "extra": "58398129 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "58398129 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "58398129 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 13.31,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "89093618 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 13.31,
            "unit": "ns/op",
            "extra": "89093618 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "89093618 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "89093618 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 106.2,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "11386294 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 106.2,
            "unit": "ns/op",
            "extra": "11386294 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "11386294 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "11386294 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 124.2,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "9491583 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 124.2,
            "unit": "ns/op",
            "extra": "9491583 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "9491583 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "9491583 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 7.04,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "172739764 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 7.04,
            "unit": "ns/op",
            "extra": "172739764 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "172739764 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "172739764 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 9972,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "118333 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 9972,
            "unit": "ns/op",
            "extra": "118333 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "118333 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "118333 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 1399,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "790302 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1399,
            "unit": "ns/op",
            "extra": "790302 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "790302 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "790302 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 1744,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "605077 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1744,
            "unit": "ns/op",
            "extra": "605077 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "605077 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "605077 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 161,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "7495398 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 161,
            "unit": "ns/op",
            "extra": "7495398 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "7495398 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7495398 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 129.9,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "9356312 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 129.9,
            "unit": "ns/op",
            "extra": "9356312 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "9356312 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "9356312 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 123.4,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "9648904 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 123.4,
            "unit": "ns/op",
            "extra": "9648904 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "9648904 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "9648904 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 79.29,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "14630172 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 79.29,
            "unit": "ns/op",
            "extra": "14630172 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "14630172 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "14630172 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 660,
            "unit": "ns/op\t    2384 B/op\t       9 allocs/op",
            "extra": "1807426 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 660,
            "unit": "ns/op",
            "extra": "1807426 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2384,
            "unit": "B/op",
            "extra": "1807426 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 9,
            "unit": "allocs/op",
            "extra": "1807426 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 969,
            "unit": "ns/op\t    2720 B/op\t      13 allocs/op",
            "extra": "1215454 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 969,
            "unit": "ns/op",
            "extra": "1215454 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 2720,
            "unit": "B/op",
            "extra": "1215454 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 13,
            "unit": "allocs/op",
            "extra": "1215454 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 3.235,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "370886902 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 3.235,
            "unit": "ns/op",
            "extra": "370886902 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "370886902 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "370886902 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 49.89,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "23854630 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 49.89,
            "unit": "ns/op",
            "extra": "23854630 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "23854630 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "23854630 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 35.08,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "35031001 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 35.08,
            "unit": "ns/op",
            "extra": "35031001 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "35031001 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "35031001 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 138.4,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "8418861 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 138.4,
            "unit": "ns/op",
            "extra": "8418861 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "8418861 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "8418861 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 38.11,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "30848528 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 38.11,
            "unit": "ns/op",
            "extra": "30848528 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "30848528 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "30848528 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 677,
            "unit": "ns/op\t     300 B/op\t       7 allocs/op",
            "extra": "1605364 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 677,
            "unit": "ns/op",
            "extra": "1605364 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 300,
            "unit": "B/op",
            "extra": "1605364 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1605364 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 1554,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "679087 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 1554,
            "unit": "ns/op",
            "extra": "679087 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "679087 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "679087 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 77.29,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "16488696 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 77.29,
            "unit": "ns/op",
            "extra": "16488696 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "16488696 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "16488696 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 121.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "9845738 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 121.7,
            "unit": "ns/op",
            "extra": "9845738 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "9845738 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "9845738 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 144.4,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "13398535 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 144.4,
            "unit": "ns/op",
            "extra": "13398535 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "13398535 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "13398535 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "109007497+s3loy@users.noreply.github.com",
            "name": "s3loy7351",
            "username": "s3loy"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "0e4eca97f7aeff89bd469496e8de65b0d0e44b3b",
          "message": "Merge pull request #90 from s3loy/dev\n\nPrepare the v0.3.0 release",
          "timestamp": "2026-12-02T01:58:24+08:00",
          "tree_id": "04bd6f7a384367f268fa18d3b4d984fd36feeeba",
          "url": "https://github.com/s3loy/orbitjob/commit/0e4eca97f7aeff89bd469496e8de65b0d0e44b3b"
        },
        "date": 1796148068783,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1430,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "773766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1430,
            "unit": "ns/op",
            "extra": "773766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "773766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "773766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1527,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "765648 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1527,
            "unit": "ns/op",
            "extra": "765648 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "765648 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "765648 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1591,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "860146 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1591,
            "unit": "ns/op",
            "extra": "860146 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "860146 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "860146 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 25.47,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "43357735 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 25.47,
            "unit": "ns/op",
            "extra": "43357735 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "43357735 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "43357735 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 19.98,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "50127661 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 19.98,
            "unit": "ns/op",
            "extra": "50127661 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "50127661 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "50127661 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 202.5,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "6264902 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 202.5,
            "unit": "ns/op",
            "extra": "6264902 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "6264902 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "6264902 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 682.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "1813911 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 682.8,
            "unit": "ns/op",
            "extra": "1813911 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "1813911 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "1813911 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 15.28,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "77802170 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 15.28,
            "unit": "ns/op",
            "extra": "77802170 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "77802170 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "77802170 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 15047,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "78265 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 15047,
            "unit": "ns/op",
            "extra": "78265 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "78265 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "78265 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2415,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "465088 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2415,
            "unit": "ns/op",
            "extra": "465088 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "465088 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "465088 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2822,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "405652 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2822,
            "unit": "ns/op",
            "extra": "405652 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "405652 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "405652 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 329.9,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3628664 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 329.9,
            "unit": "ns/op",
            "extra": "3628664 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3628664 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3628664 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 246.8,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4846868 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 246.8,
            "unit": "ns/op",
            "extra": "4846868 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4846868 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4846868 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 257.4,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "4805360 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 257.4,
            "unit": "ns/op",
            "extra": "4805360 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "4805360 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4805360 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 153.4,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "7898106 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 153.4,
            "unit": "ns/op",
            "extra": "7898106 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "7898106 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7898106 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1428,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "838339 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1428,
            "unit": "ns/op",
            "extra": "838339 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "838339 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "838339 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 2673,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "427119 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 2673,
            "unit": "ns/op",
            "extra": "427119 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "427119 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "427119 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 14.16,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "85074175 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 14.16,
            "unit": "ns/op",
            "extra": "85074175 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "85074175 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "85074175 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 161.5,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "7493937 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 161.5,
            "unit": "ns/op",
            "extra": "7493937 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "7493937 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "7493937 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 102.4,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "11774756 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 102.4,
            "unit": "ns/op",
            "extra": "11774756 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "11774756 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "11774756 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 236.8,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "5157774 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 236.8,
            "unit": "ns/op",
            "extra": "5157774 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "5157774 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "5157774 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 66.7,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "16752325 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 66.7,
            "unit": "ns/op",
            "extra": "16752325 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "16752325 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "16752325 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 899.8,
            "unit": "ns/op\t     315 B/op\t       7 allocs/op",
            "extra": "1324722 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 899.8,
            "unit": "ns/op",
            "extra": "1324722 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 315,
            "unit": "B/op",
            "extra": "1324722 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1324722 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 2546,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "437258 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 2546,
            "unit": "ns/op",
            "extra": "437258 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "437258 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "437258 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 52.57,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "20350629 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 52.57,
            "unit": "ns/op",
            "extra": "20350629 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "20350629 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "20350629 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 143.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "8027655 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 143.7,
            "unit": "ns/op",
            "extra": "8027655 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "8027655 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "8027655 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 117.9,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "13327281 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 117.9,
            "unit": "ns/op",
            "extra": "13327281 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "13327281 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "13327281 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "109007497+s3loy@users.noreply.github.com",
            "name": "s3loy7351",
            "username": "s3loy"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "678a6225bfa4ea86a899770a2b875c74650a9c4a",
          "message": "Merge pull request #91 from s3loy/dev\n\nfix(project): align documentation, contracts and diagnostics",
          "timestamp": "2026-12-03T01:01:31+08:00",
          "tree_id": "73afe25f7ddac9973cc17ed12b8563210a034ec7",
          "url": "https://github.com/s3loy/orbitjob/commit/678a6225bfa4ea86a899770a2b875c74650a9c4a"
        },
        "date": 1796231066397,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1340,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "996405 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1340,
            "unit": "ns/op",
            "extra": "996405 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "996405 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "996405 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1584,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "957513 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1584,
            "unit": "ns/op",
            "extra": "957513 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "957513 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "957513 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1560,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "887965 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1560,
            "unit": "ns/op",
            "extra": "887965 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "887965 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "887965 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 24.85,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "49479752 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 24.85,
            "unit": "ns/op",
            "extra": "49479752 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "49479752 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "49479752 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 21.11,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "56207791 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 21.11,
            "unit": "ns/op",
            "extra": "56207791 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "56207791 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "56207791 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 202,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "6266128 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 202,
            "unit": "ns/op",
            "extra": "6266128 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "6266128 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "6266128 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 763.3,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "1837390 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 763.3,
            "unit": "ns/op",
            "extra": "1837390 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "1837390 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "1837390 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 36.44,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "36181660 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 36.44,
            "unit": "ns/op",
            "extra": "36181660 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "36181660 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "36181660 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 14842,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "72325 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 14842,
            "unit": "ns/op",
            "extra": "72325 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "72325 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "72325 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2482,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "490918 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2482,
            "unit": "ns/op",
            "extra": "490918 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "490918 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "490918 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2800,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "398612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2800,
            "unit": "ns/op",
            "extra": "398612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "398612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "398612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 330.9,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3630204 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 330.9,
            "unit": "ns/op",
            "extra": "3630204 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3630204 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3630204 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 250.5,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4822478 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 250.5,
            "unit": "ns/op",
            "extra": "4822478 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4822478 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4822478 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 250.5,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "4762404 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 250.5,
            "unit": "ns/op",
            "extra": "4762404 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "4762404 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4762404 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 153.2,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "7727001 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 153.2,
            "unit": "ns/op",
            "extra": "7727001 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "7727001 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7727001 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1458,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "734571 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1458,
            "unit": "ns/op",
            "extra": "734571 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "734571 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "734571 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 2756,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "424075 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 2756,
            "unit": "ns/op",
            "extra": "424075 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "424075 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "424075 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 14.13,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "84973443 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 14.13,
            "unit": "ns/op",
            "extra": "84973443 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "84973443 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "84973443 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 160.4,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "7509734 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 160.4,
            "unit": "ns/op",
            "extra": "7509734 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "7509734 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "7509734 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 99.94,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "12047264 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 99.94,
            "unit": "ns/op",
            "extra": "12047264 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "12047264 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "12047264 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 230.5,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "5203420 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 230.5,
            "unit": "ns/op",
            "extra": "5203420 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "5203420 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "5203420 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 66.59,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "17872602 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 66.59,
            "unit": "ns/op",
            "extra": "17872602 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "17872602 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "17872602 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 936.5,
            "unit": "ns/op\t     318 B/op\t       7 allocs/op",
            "extra": "1277989 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 936.5,
            "unit": "ns/op",
            "extra": "1277989 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 318,
            "unit": "B/op",
            "extra": "1277989 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1277989 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 2565,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "530366 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 2565,
            "unit": "ns/op",
            "extra": "530366 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "530366 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "530366 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 74.26,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "17323712 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 74.26,
            "unit": "ns/op",
            "extra": "17323712 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "17323712 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "17323712 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 142.1,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "17095875 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 142.1,
            "unit": "ns/op",
            "extra": "17095875 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "17095875 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "17095875 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 125.3,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "13943562 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 125.3,
            "unit": "ns/op",
            "extra": "13943562 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "13943562 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "13943562 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "109007497+s3loy@users.noreply.github.com",
            "name": "s3loy7351",
            "username": "s3loy"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "89381d0df1bdcbf0ad1615cde2f08dc42c2bbff0",
          "message": "Merge pull request #92 from s3loy/dev\n\ndocs(release): finalize notes and known limitations",
          "timestamp": "2026-12-03T02:35:09+08:00",
          "tree_id": "343fe5b5b2db51b96d644196242e1c36c857a410",
          "url": "https://github.com/s3loy/orbitjob/commit/89381d0df1bdcbf0ad1615cde2f08dc42c2bbff0"
        },
        "date": 1796236732508,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1377,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "834646 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1377,
            "unit": "ns/op",
            "extra": "834646 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "834646 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "834646 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1485,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "701766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1485,
            "unit": "ns/op",
            "extra": "701766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "701766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "701766 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1682,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "874508 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1682,
            "unit": "ns/op",
            "extra": "874508 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "874508 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "874508 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 26.42,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "47592033 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 26.42,
            "unit": "ns/op",
            "extra": "47592033 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "47592033 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "47592033 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 20.72,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "53286925 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 20.72,
            "unit": "ns/op",
            "extra": "53286925 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "53286925 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "53286925 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 182.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "5657492 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 182.8,
            "unit": "ns/op",
            "extra": "5657492 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "5657492 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "5657492 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 634.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "1776346 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 634.8,
            "unit": "ns/op",
            "extra": "1776346 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "1776346 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "1776346 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 15.55,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "66413778 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 15.55,
            "unit": "ns/op",
            "extra": "66413778 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "66413778 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "66413778 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 15274,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "75733 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 15274,
            "unit": "ns/op",
            "extra": "75733 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "75733 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "75733 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2500,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "462194 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2500,
            "unit": "ns/op",
            "extra": "462194 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "462194 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "462194 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2838,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "403598 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2838,
            "unit": "ns/op",
            "extra": "403598 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "403598 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "403598 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 337.2,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3522152 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 337.2,
            "unit": "ns/op",
            "extra": "3522152 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3522152 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3522152 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 254.3,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4755616 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 254.3,
            "unit": "ns/op",
            "extra": "4755616 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4755616 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4755616 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 260.5,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "4540605 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 260.5,
            "unit": "ns/op",
            "extra": "4540605 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "4540605 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4540605 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 157.6,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "7523526 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 157.6,
            "unit": "ns/op",
            "extra": "7523526 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "7523526 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7523526 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1971,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "703070 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1971,
            "unit": "ns/op",
            "extra": "703070 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "703070 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "703070 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 2867,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "367309 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 2867,
            "unit": "ns/op",
            "extra": "367309 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "367309 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "367309 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 14.22,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "82867147 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 14.22,
            "unit": "ns/op",
            "extra": "82867147 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "82867147 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "82867147 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 160.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "7420600 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 160.7,
            "unit": "ns/op",
            "extra": "7420600 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "7420600 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "7420600 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 100.6,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "11983132 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 100.6,
            "unit": "ns/op",
            "extra": "11983132 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "11983132 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "11983132 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 241.6,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "4878501 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 241.6,
            "unit": "ns/op",
            "extra": "4878501 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "4878501 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "4878501 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 67.93,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "17367997 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 67.93,
            "unit": "ns/op",
            "extra": "17367997 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "17367997 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "17367997 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 1036,
            "unit": "ns/op\t     341 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 1036,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 341,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 2613,
            "unit": "ns/op\t     256 B/op\t       7 allocs/op",
            "extra": "465321 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 2613,
            "unit": "ns/op",
            "extra": "465321 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 256,
            "unit": "B/op",
            "extra": "465321 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "465321 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 103.9,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "18681018 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 103.9,
            "unit": "ns/op",
            "extra": "18681018 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "18681018 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "18681018 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 114.1,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "9728850 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 114.1,
            "unit": "ns/op",
            "extra": "9728850 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "9728850 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "9728850 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 123.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "11832172 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 123.8,
            "unit": "ns/op",
            "extra": "11832172 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "11832172 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "11832172 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "committer": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "distinct": true,
          "id": "74593277e485e9a44da7872f4a32f55b0de67744",
          "message": "ci(release): enable complete pre-release verification",
          "timestamp": "2026-12-04T02:39:02+08:00",
          "tree_id": "6d810be2d7ce785d928bc1462447f6f960fe6634",
          "url": "https://github.com/s3loy/orbitjob/commit/74593277e485e9a44da7872f4a32f55b0de67744"
        },
        "date": 1796323298051,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 665.8,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1564152 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 665.8,
            "unit": "ns/op",
            "extra": "1564152 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1564152 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1564152 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 847.4,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "1475658 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 847.4,
            "unit": "ns/op",
            "extra": "1475658 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "1475658 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1475658 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 872.4,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "1221621 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 872.4,
            "unit": "ns/op",
            "extra": "1221621 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "1221621 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1221621 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 13.02,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "81698334 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 13.02,
            "unit": "ns/op",
            "extra": "81698334 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "81698334 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "81698334 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 8.79,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "134545270 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 8.79,
            "unit": "ns/op",
            "extra": "134545270 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "134545270 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "134545270 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 80.37,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "15013180 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 80.37,
            "unit": "ns/op",
            "extra": "15013180 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "15013180 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "15013180 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 158.6,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "7748722 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 158.6,
            "unit": "ns/op",
            "extra": "7748722 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "7748722 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "7748722 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 7.854,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "150293251 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 7.854,
            "unit": "ns/op",
            "extra": "150293251 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "150293251 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "150293251 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 9218,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "127021 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 9218,
            "unit": "ns/op",
            "extra": "127021 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "127021 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "127021 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 1343,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "771486 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1343,
            "unit": "ns/op",
            "extra": "771486 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "771486 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "771486 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 1695,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "605922 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1695,
            "unit": "ns/op",
            "extra": "605922 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "605922 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "605922 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 156.1,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "7397812 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 156.1,
            "unit": "ns/op",
            "extra": "7397812 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "7397812 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7397812 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 123.3,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "9682099 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 123.3,
            "unit": "ns/op",
            "extra": "9682099 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "9682099 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "9682099 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 118.6,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "10020967 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 118.6,
            "unit": "ns/op",
            "extra": "10020967 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "10020967 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "10020967 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 75,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "16281052 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 75,
            "unit": "ns/op",
            "extra": "16281052 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "16281052 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "16281052 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 920.1,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "1438398 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 920.1,
            "unit": "ns/op",
            "extra": "1438398 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "1438398 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "1438398 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 1538,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "741673 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1538,
            "unit": "ns/op",
            "extra": "741673 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "741673 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "741673 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 7.769,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "154516366 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 7.769,
            "unit": "ns/op",
            "extra": "154516366 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "154516366 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "154516366 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 94.77,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "12343538 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 94.77,
            "unit": "ns/op",
            "extra": "12343538 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "12343538 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "12343538 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 61.18,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "19185746 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 61.18,
            "unit": "ns/op",
            "extra": "19185746 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "19185746 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "19185746 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 130.9,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "9504517 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 130.9,
            "unit": "ns/op",
            "extra": "9504517 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "9504517 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "9504517 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 34.85,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "32520246 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 34.85,
            "unit": "ns/op",
            "extra": "32520246 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "32520246 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "32520246 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 642.2,
            "unit": "ns/op\t     289 B/op\t       7 allocs/op",
            "extra": "1931594 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 642.2,
            "unit": "ns/op",
            "extra": "1931594 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 289,
            "unit": "B/op",
            "extra": "1931594 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1931594 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 1534,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "826528 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 1534,
            "unit": "ns/op",
            "extra": "826528 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "826528 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "826528 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 54.43,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "18550219 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 54.43,
            "unit": "ns/op",
            "extra": "18550219 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "18550219 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "18550219 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 122.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "15935808 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 122.7,
            "unit": "ns/op",
            "extra": "15935808 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "15935808 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "15935808 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 108.6,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "14545717 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 108.6,
            "unit": "ns/op",
            "extra": "14545717 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "14545717 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "14545717 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "committer": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "distinct": true,
          "id": "d932d4a391738900e98b3a7cf84aa05b76096da6",
          "message": "docs(generated): sync translations and workload references",
          "timestamp": "2026-12-04T13:19:24+08:00",
          "tree_id": "b6b28486c6c3bc2d756659cd4feec4cd49c02343",
          "url": "https://github.com/s3loy/orbitjob/commit/d932d4a391738900e98b3a7cf84aa05b76096da6"
        },
        "date": 1796361725237,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 851.1,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1411263 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 851.1,
            "unit": "ns/op",
            "extra": "1411263 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1411263 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1411263 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1001,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1001,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1010,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1010,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 20.04,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "52081999 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 20.04,
            "unit": "ns/op",
            "extra": "52081999 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "52081999 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "52081999 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 13.55,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "85087521 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 13.55,
            "unit": "ns/op",
            "extra": "85087521 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "85087521 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "85087521 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 125.2,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "9611628 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 125.2,
            "unit": "ns/op",
            "extra": "9611628 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "9611628 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "9611628 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 234.9,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "5145397 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 234.9,
            "unit": "ns/op",
            "extra": "5145397 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "5145397 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "5145397 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 14.06,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "86763654 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 14.06,
            "unit": "ns/op",
            "extra": "86763654 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "86763654 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "86763654 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 8685,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "133614 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 8685,
            "unit": "ns/op",
            "extra": "133614 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "133614 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "133614 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 1521,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "728258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1521,
            "unit": "ns/op",
            "extra": "728258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "728258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "728258 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 1798,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "645798 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1798,
            "unit": "ns/op",
            "extra": "645798 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "645798 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "645798 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 249,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "4790103 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 249,
            "unit": "ns/op",
            "extra": "4790103 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "4790103 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4790103 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 190.1,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "6369850 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 190.1,
            "unit": "ns/op",
            "extra": "6369850 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "6369850 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "6369850 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 185.7,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "6524694 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 185.7,
            "unit": "ns/op",
            "extra": "6524694 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "6524694 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "6524694 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 106.1,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "11319283 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 106.1,
            "unit": "ns/op",
            "extra": "11319283 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "11319283 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "11319283 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1129,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1129,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 2034,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "576694 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 2034,
            "unit": "ns/op",
            "extra": "576694 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "576694 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "576694 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 8.975,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "132590794 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 8.975,
            "unit": "ns/op",
            "extra": "132590794 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "132590794 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "132590794 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 122.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "9741246 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 122.7,
            "unit": "ns/op",
            "extra": "9741246 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "9741246 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "9741246 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 76.59,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "15704976 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 76.59,
            "unit": "ns/op",
            "extra": "15704976 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "15704976 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "15704976 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 164.7,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "7238829 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 164.7,
            "unit": "ns/op",
            "extra": "7238829 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "7238829 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "7238829 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 44.99,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "26445109 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 44.99,
            "unit": "ns/op",
            "extra": "26445109 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "26445109 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "26445109 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 641.1,
            "unit": "ns/op\t     290 B/op\t       7 allocs/op",
            "extra": "1874511 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 641.1,
            "unit": "ns/op",
            "extra": "1874511 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 290,
            "unit": "B/op",
            "extra": "1874511 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1874511 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 1472,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "884096 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 1472,
            "unit": "ns/op",
            "extra": "884096 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "884096 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "884096 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 181.1,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "5731330 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 181.1,
            "unit": "ns/op",
            "extra": "5731330 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "5731330 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "5731330 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 191.1,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "5806340 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 191.1,
            "unit": "ns/op",
            "extra": "5806340 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "5806340 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "5806340 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 227.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "6184506 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 227.7,
            "unit": "ns/op",
            "extra": "6184506 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "6184506 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "6184506 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "committer": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "distinct": true,
          "id": "90faa2cb06ffc9a283a70a923c93d43873b6691d",
          "message": "test(slo): align create fixtures with threshold validation",
          "timestamp": "2026-12-04T13:24:13+08:00",
          "tree_id": "dd405314e31b7d66f4d3698f5784b5d351e2dfcf",
          "url": "https://github.com/s3loy/orbitjob/commit/90faa2cb06ffc9a283a70a923c93d43873b6691d"
        },
        "date": 1796362004498,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 762.4,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1477674 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 762.4,
            "unit": "ns/op",
            "extra": "1477674 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1477674 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1477674 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 965.1,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "1432723 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 965.1,
            "unit": "ns/op",
            "extra": "1432723 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "1432723 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1432723 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 972.4,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "1209685 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 972.4,
            "unit": "ns/op",
            "extra": "1209685 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "1209685 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1209685 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 13,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "88166802 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 13,
            "unit": "ns/op",
            "extra": "88166802 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "88166802 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "88166802 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 9.129,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "130720542 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 9.129,
            "unit": "ns/op",
            "extra": "130720542 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "130720542 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "130720542 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 84.65,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "14385963 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 84.65,
            "unit": "ns/op",
            "extra": "14385963 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "14385963 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "14385963 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 167.6,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "7236170 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 167.6,
            "unit": "ns/op",
            "extra": "7236170 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "7236170 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "7236170 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 8.046,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "151416192 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 8.046,
            "unit": "ns/op",
            "extra": "151416192 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "151416192 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "151416192 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 9901,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "114162 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 9901,
            "unit": "ns/op",
            "extra": "114162 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "114162 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "114162 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 1389,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "754057 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1389,
            "unit": "ns/op",
            "extra": "754057 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "754057 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "754057 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 1658,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "674622 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 1658,
            "unit": "ns/op",
            "extra": "674622 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "674622 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "674622 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 168,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "7184324 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 168,
            "unit": "ns/op",
            "extra": "7184324 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "7184324 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7184324 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 131.2,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "9287612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 131.2,
            "unit": "ns/op",
            "extra": "9287612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "9287612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "9287612 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 121.2,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "9650282 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 121.2,
            "unit": "ns/op",
            "extra": "9650282 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "9650282 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "9650282 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 77.16,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "16277470 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 77.16,
            "unit": "ns/op",
            "extra": "16277470 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "16277470 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "16277470 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 937.3,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "1241043 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 937.3,
            "unit": "ns/op",
            "extra": "1241043 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "1241043 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "1241043 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 1687,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "672348 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1687,
            "unit": "ns/op",
            "extra": "672348 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "672348 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "672348 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 8.154,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "148907146 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 8.154,
            "unit": "ns/op",
            "extra": "148907146 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "148907146 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "148907146 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 101.3,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "11355712 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 101.3,
            "unit": "ns/op",
            "extra": "11355712 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "11355712 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "11355712 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 64.93,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "18899556 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 64.93,
            "unit": "ns/op",
            "extra": "18899556 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "18899556 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "18899556 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 133.9,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "9007947 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 133.9,
            "unit": "ns/op",
            "extra": "9007947 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "9007947 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "9007947 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 37.17,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "32111335 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 37.17,
            "unit": "ns/op",
            "extra": "32111335 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "32111335 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "32111335 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 706.1,
            "unit": "ns/op\t     299 B/op\t       7 allocs/op",
            "extra": "1642317 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 706.1,
            "unit": "ns/op",
            "extra": "1642317 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 299,
            "unit": "B/op",
            "extra": "1642317 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1642317 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 1763,
            "unit": "ns/op\t     255 B/op\t       7 allocs/op",
            "extra": "670729 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 1763,
            "unit": "ns/op",
            "extra": "670729 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 255,
            "unit": "B/op",
            "extra": "670729 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "670729 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 126.2,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "13292439 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 126.2,
            "unit": "ns/op",
            "extra": "13292439 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "13292439 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "13292439 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 78.14,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "25824750 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 78.14,
            "unit": "ns/op",
            "extra": "25824750 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "25824750 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "25824750 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 101.8,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "16359768 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 101.8,
            "unit": "ns/op",
            "extra": "16359768 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "16359768 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "16359768 times\n4 procs"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "committer": {
            "email": "1915276056@qq.com",
            "name": "s3loy",
            "username": "s3loy"
          },
          "distinct": true,
          "id": "6e5af016da61b0e47a8e55e62c51f99fd2c4db4a",
          "message": "fix(release): preserve clean source metadata during packaging",
          "timestamp": "2026-12-04T14:39:46+08:00",
          "tree_id": "1c8e5ccd40d5a03dd128e61489227d39df8cc4f3",
          "url": "https://github.com/s3loy/orbitjob/commit/6e5af016da61b0e47a8e55e62c51f99fd2c4db4a"
        },
        "date": 1796366576838,
        "tool": "go",
        "benches": [
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1370,
            "unit": "ns/op\t     288 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1370,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 288,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/check-source-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination)",
            "value": 1624,
            "unit": "ns/op\t     352 B/op\t       7 allocs/op",
            "extra": "858633 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1624,
            "unit": "ns/op",
            "extra": "858633 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 352,
            "unit": "B/op",
            "extra": "858633 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/kubernetes-cr-uid (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "858633 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination)",
            "value": 1774,
            "unit": "ns/op\t     384 B/op\t       7 allocs/op",
            "extra": "625381 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - ns/op",
            "value": 1774,
            "unit": "ns/op",
            "extra": "625381 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - B/op",
            "value": 384,
            "unit": "B/op",
            "extra": "625381 times\n4 procs"
          },
          {
            "name": "BenchmarkOccurrenceKey/long-namespaced-name (orbitjob/internal/core/domain/coordination) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "625381 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun)",
            "value": 26.89,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "37975831 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 26.89,
            "unit": "ns/op",
            "extra": "37975831 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "37975831 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/single-edge (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "37975831 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun)",
            "value": 21.84,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "56651478 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 21.84,
            "unit": "ns/op",
            "extra": "56651478 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "56651478 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/invalid/terminal-rewrite (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "56651478 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun)",
            "value": 193.7,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "6720524 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 193.7,
            "unit": "ns/op",
            "extra": "6720524 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "6720524 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/valid/full-lifecycle (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "6720524 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun)",
            "value": 641.2,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "1813540 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 641.2,
            "unit": "ns/op",
            "extra": "1813540 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "1813540 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/can-transition/full-matrix (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "1813540 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun)",
            "value": 37.81,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "31325292 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - ns/op",
            "value": 37.81,
            "unit": "ns/op",
            "extra": "31325292 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "31325292 times\n4 procs"
          },
          {
            "name": "BenchmarkTransition/terminal/all-phases (orbitjob/internal/core/domain/jobrun) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "31325292 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check)",
            "value": 17649,
            "unit": "ns/op\t    6466 B/op\t      63 allocs/op",
            "extra": "58906 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 17649,
            "unit": "ns/op",
            "extra": "58906 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 6466,
            "unit": "B/op",
            "extra": "58906 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/cron-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 63,
            "unit": "allocs/op",
            "extra": "58906 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check)",
            "value": 2431,
            "unit": "ns/op\t     472 B/op\t      17 allocs/op",
            "extra": "468120 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2431,
            "unit": "ns/op",
            "extra": "468120 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - B/op",
            "value": 472,
            "unit": "B/op",
            "extra": "468120 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/valid/interval-schedule (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 17,
            "unit": "allocs/op",
            "extra": "468120 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check)",
            "value": 2783,
            "unit": "ns/op\t    1080 B/op\t      36 allocs/op",
            "extra": "409106 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - ns/op",
            "value": 2783,
            "unit": "ns/op",
            "extra": "409106 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - B/op",
            "value": 1080,
            "unit": "B/op",
            "extra": "409106 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeCreate/invalid/malformed-cron (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 36,
            "unit": "allocs/op",
            "extra": "409106 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check)",
            "value": 339.9,
            "unit": "ns/op\t     152 B/op\t       2 allocs/op",
            "extra": "3528847 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - ns/op",
            "value": 339.9,
            "unit": "ns/op",
            "extra": "3528847 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - B/op",
            "value": 152,
            "unit": "B/op",
            "extra": "3528847 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/full-config (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "3528847 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check)",
            "value": 264.1,
            "unit": "ns/op\t     144 B/op\t       1 allocs/op",
            "extra": "4643574 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - ns/op",
            "value": 264.1,
            "unit": "ns/op",
            "extra": "4643574 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - B/op",
            "value": 144,
            "unit": "B/op",
            "extra": "4643574 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/valid/url-only-defaults (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "4643574 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check)",
            "value": 256.1,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "4649313 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - ns/op",
            "value": 256.1,
            "unit": "ns/op",
            "extra": "4649313 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "4649313 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/bad-scheme (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "4649313 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check)",
            "value": 154.3,
            "unit": "ns/op\t     192 B/op\t       2 allocs/op",
            "extra": "7764816 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - ns/op",
            "value": 154.3,
            "unit": "ns/op",
            "extra": "7764816 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - B/op",
            "value": 192,
            "unit": "B/op",
            "extra": "7764816 times\n4 procs"
          },
          {
            "name": "BenchmarkNormalizeProbeConfig/invalid/relative-url (orbitjob/internal/core/domain/check) - allocs/op",
            "value": 2,
            "unit": "allocs/op",
            "extra": "7764816 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution)",
            "value": 1574,
            "unit": "ns/op\t    2824 B/op\t      14 allocs/op",
            "extra": "692610 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - ns/op",
            "value": 1574,
            "unit": "ns/op",
            "extra": "692610 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - B/op",
            "value": 2824,
            "unit": "B/op",
            "extra": "692610 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/name-within-dns-limit (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 14,
            "unit": "allocs/op",
            "extra": "692610 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution)",
            "value": 2885,
            "unit": "ns/op\t    3512 B/op\t      23 allocs/op",
            "extra": "397686 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - ns/op",
            "value": 2885,
            "unit": "ns/op",
            "extra": "397686 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - B/op",
            "value": 3512,
            "unit": "B/op",
            "extra": "397686 times\n4 procs"
          },
          {
            "name": "BenchmarkBuildJob/long-name-hashed (orbitjob/internal/core/app/execution) - allocs/op",
            "value": 23,
            "unit": "allocs/op",
            "extra": "397686 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve)",
            "value": 14.13,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "81543354 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 14.13,
            "unit": "ns/op",
            "extra": "81543354 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "81543354 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/availability-default (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "81543354 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve)",
            "value": 160.5,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "7509433 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 160.5,
            "unit": "ns/op",
            "extra": "7509433 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "7509433 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/latency-threshold (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "7509433 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve)",
            "value": 99.54,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "11628913 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 99.54,
            "unit": "ns/op",
            "extra": "11628913 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "11628913 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/status-criterion (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "11628913 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve)",
            "value": 249.8,
            "unit": "ns/op\t      96 B/op\t       3 allocs/op",
            "extra": "5102364 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 249.8,
            "unit": "ns/op",
            "extra": "5102364 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 96,
            "unit": "B/op",
            "extra": "5102364 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/is-good/unknown-producer-key (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 3,
            "unit": "allocs/op",
            "extra": "5102364 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve)",
            "value": 67.76,
            "unit": "ns/op\t      48 B/op\t       1 allocs/op",
            "extra": "17687157 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - ns/op",
            "value": 67.76,
            "unit": "ns/op",
            "extra": "17687157 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - B/op",
            "value": 48,
            "unit": "B/op",
            "extra": "17687157 times\n4 procs"
          },
          {
            "name": "BenchmarkTerminalOutcomeDerivation/occurrence-run-id (orbitjob/internal/core/app/checkobserve) - allocs/op",
            "value": 1,
            "unit": "allocs/op",
            "extra": "17687157 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election)",
            "value": 1016,
            "unit": "ns/op\t     341 B/op\t       7 allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - ns/op",
            "value": 1016,
            "unit": "ns/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - B/op",
            "value": 341,
            "unit": "B/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkCampaign (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "1000000 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election)",
            "value": 2850,
            "unit": "ns/op\t     256 B/op\t       7 allocs/op",
            "extra": "557316 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - ns/op",
            "value": 2850,
            "unit": "ns/op",
            "extra": "557316 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - B/op",
            "value": 256,
            "unit": "B/op",
            "extra": "557316 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLock (orbitjob/internal/platform/election) - allocs/op",
            "value": 7,
            "unit": "allocs/op",
            "extra": "557316 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election)",
            "value": 124.9,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "23977351 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - ns/op",
            "value": 124.9,
            "unit": "ns/op",
            "extra": "23977351 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "23977351 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=2 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "23977351 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election)",
            "value": 76.99,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "15129349 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - ns/op",
            "value": 76.99,
            "unit": "ns/op",
            "extra": "15129349 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "15129349 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=4 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "15129349 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election)",
            "value": 147,
            "unit": "ns/op\t       0 B/op\t       0 allocs/op",
            "extra": "10826911 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - ns/op",
            "value": 147,
            "unit": "ns/op",
            "extra": "10826911 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - B/op",
            "value": 0,
            "unit": "B/op",
            "extra": "10826911 times\n4 procs"
          },
          {
            "name": "BenchmarkTryLockContention/concurrency=8 (orbitjob/internal/platform/election) - allocs/op",
            "value": 0,
            "unit": "allocs/op",
            "extra": "10826911 times\n4 procs"
          }
        ]
      }
    ]
  }
}