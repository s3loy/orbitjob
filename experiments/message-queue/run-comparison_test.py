import runpy
import unittest
from pathlib import Path

bench_timeout_seconds = runpy.run_path(
    str(Path(__file__).with_name("run-comparison.py"))
)["bench_timeout_seconds"]


class ComparisonTimeoutTest(unittest.TestCase):
    def test_maximum_batch_accounts_for_simulated_wait(self):
        for broker in ("direct", "http", "rabbitmq", "redis", "nats", "kafka"):
            with self.subTest(broker=broker):
                self.assertEqual(bench_timeout_seconds(broker, 100000, 8, 4, 5), 245)

    def test_synchronous_wait_is_limited_by_publishers(self):
        self.assertEqual(bench_timeout_seconds("direct", 100000, 2, 4, 5), 370)
        self.assertEqual(bench_timeout_seconds("rabbitmq", 100000, 2, 4, 5), 245)

    def test_immediate_work_keeps_baseline_deadline(self):
        self.assertEqual(bench_timeout_seconds("direct", 300, 8, 4, 0), 120)


if __name__ == "__main__":
    unittest.main()
