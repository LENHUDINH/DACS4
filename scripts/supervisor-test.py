"""Exercise the supervisor lifecycle without starting processes or touching the database."""
import importlib.util
import io
import signal
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location('supervisor', Path(__file__).with_name('serve-forever.py'))
supervisor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(supervisor)


class SupervisorTest(unittest.TestCase):
    def simulate(self, healthy, duration, launch_error=None):
        now = [0]
        handlers = {}
        app, tunnel = Mock(), Mock()
        app.poll.return_value = tunnel.poll.return_value = None

        def sleep(seconds):
            now[0] += seconds
            if now[0] >= duration:
                handlers[signal.SIGTERM](signal.SIGTERM, None)

        overrides = {
            'log': Mock(), 'connector_path': Mock(return_value='cloudflared'),
            'start_caffeinate': Mock(return_value=None),
            'port_open': Mock(side_effect=lambda port: port == 3306),
            'read_saved_link': Mock(return_value=None), 'read_tunnel_pid': Mock(return_value=None),
            'find_running_tunnels': Mock(return_value=[]),
            'start_tunnel': Mock(return_value=(tunnel, 'https://fixture.trycloudflare.com')),
            'save_link': Mock(), 'save_tunnel_pid': Mock(),
            'start_app': Mock(return_value=app, side_effect=launch_error), 'stop': Mock(),
            'http_ok': Mock(side_effect=lambda port: healthy(now[0])),
            'public_ok': Mock(return_value=False), 'internet_ok': Mock(return_value=True),
        }
        with patch.multiple(supervisor, **overrides), \
                patch.object(supervisor.time, 'monotonic', side_effect=lambda: now[0]), \
                patch.object(supervisor.time, 'sleep', side_effect=sleep), \
                patch.object(supervisor.signal, 'signal', side_effect=lambda key, fn: handlers.update({key: fn})), \
                patch.object(supervisor.shutil, 'which', return_value='/usr/bin/java'):
            self.assertEqual(supervisor.main(), 0)
        return overrides

    def test_slow_start_does_not_restart_app_or_replace_tunnel(self):
        result = self.simulate(lambda elapsed: elapsed >= 35, 45)
        self.assertEqual(result['start_app'].call_count, 1)
        self.assertEqual(result['start_tunnel'].call_count, 1)
        result['stop'].assert_any_call(unittest.mock.ANY, 'app')
        self.assertFalse(any('không phản hồi' in str(call) for call in result['stop'].call_args_list))

    def test_startup_grace_expires_for_a_stuck_app(self):
        result = self.simulate(lambda elapsed: False, 85)
        self.assertGreater(result['start_app'].call_count, 1)
        self.assertEqual(result['start_tunnel'].call_count, 1)
        result['public_ok'].assert_not_called()

    def test_healthy_then_unhealthy_keeps_normal_recovery(self):
        result = self.simulate(lambda elapsed: elapsed < 10, 30)
        self.assertGreater(result['start_app'].call_count, 1)
        self.assertEqual(result['start_tunnel'].call_count, 1)

    def test_invalid_build_retries_without_replacing_tunnel_or_link(self):
        result = self.simulate(lambda elapsed: False, 20, RuntimeError('JAR đang build'))
        self.assertGreater(result['start_app'].call_count, 1)
        self.assertEqual(result['start_tunnel'].call_count, 1)
        self.assertEqual(result['save_link'].call_count, 1)
        result['public_ok'].assert_not_called()


class RuntimeJarTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        root = Path(self.directory.name)
        self.jar, self.runtime = root / 'target.jar', root / 'runtime'
        self.paths = patch.multiple(supervisor, JAR=self.jar, RUNTIME=self.runtime, APP_LOG=root / 'app.log')
        self.paths.start()
        self.addCleanup(self.paths.stop)

    def executable_jar(self, value):
        output = io.BytesIO()
        with zipfile.ZipFile(output, 'w') as jar:
            jar.writestr('META-INF/MANIFEST.MF', 'Manifest-Version: 1.0\nMain-Class: app.Main\n\n')
            jar.writestr('app/Main.class', value)
        return output.getvalue()

    def process(self):
        process = Mock()
        process.poll.return_value = None
        return process

    def test_running_artifact_survives_replace_of_target_and_restart_gets_new_version(self):
        original, replacement = self.executable_jar('original'), self.executable_jar('replacement')
        self.jar.write_bytes(original)
        with patch.object(supervisor.subprocess, 'Popen', side_effect=[self.process(), self.process()]) as launch:
            first = supervisor.start_app('https://fixture.trycloudflare.com', 8090)
            first_path = Path(launch.call_args.args[0][2])
            # Maven can atomically replace the source artifact while Java still uses its own copy.
            staged = self.jar.with_suffix('.new')
            staged.write_bytes(replacement)
            staged.replace(self.jar)
            second = supervisor.start_app('https://fixture.trycloudflare.com', 8090)
            second_path = Path(launch.call_args.args[0][2])
        self.assertNotEqual(first_path, self.jar)
        self.assertNotEqual(first_path, second_path)
        self.assertEqual(first_path.read_bytes(), original)
        self.assertEqual(second_path.read_bytes(), replacement)
        self.assertEqual(first._runtime_jar, first_path)
        self.assertEqual(second._runtime_jar, second_path)
        supervisor.cleanup_app_snapshot(first)
        self.assertTrue(first_path.exists(), 'A live Java process must keep its JAR')
        first.poll.return_value = 0
        supervisor.cleanup_app_snapshot(first)
        self.assertFalse(first_path.exists())
        self.assertTrue(second_path.exists(), 'Do not remove another process artifact')

    def test_invalid_or_partial_archives_are_never_launched(self):
        archive = self.executable_jar('original')
        damaged = archive.replace(b'original', b'corrupt!')  # Same length, invalid entry CRC.
        no_manifest = io.BytesIO()
        with zipfile.ZipFile(no_manifest, 'w') as jar:
            jar.writestr('app/Main.class', 'original')
        for value in (b'not a zip', archive[:len(archive) // 2], damaged, no_manifest.getvalue()):
            with self.subTest(value=value[:15]):
                self.jar.write_bytes(value)
                with patch.object(supervisor.subprocess, 'Popen') as launch:
                    with self.assertRaises(RuntimeError):
                        supervisor.start_app('https://fixture.trycloudflare.com', 8090)
                    launch.assert_not_called()
                self.assertEqual(list(self.runtime.iterdir()), [])

    def test_source_changing_during_copy_is_retried_instead_of_launched(self):
        self.jar.write_bytes(self.executable_jar('original'))
        copy = supervisor.shutil.copyfileobj
        def change_source(source, destination, length):
            copy(source, destination, length)
            self.jar.write_bytes(self.executable_jar('replacement'))
        with patch.object(supervisor.shutil, 'copyfileobj', side_effect=change_source), \
                patch.object(supervisor.subprocess, 'Popen') as launch:
            with self.assertRaisesRegex(RuntimeError, 'đang được build'):
                supervisor.start_app('https://fixture.trycloudflare.com', 8090)
            launch.assert_not_called()
        self.assertEqual(list(self.runtime.iterdir()), [])

    def test_failed_process_launch_removes_unused_snapshot(self):
        self.jar.write_bytes(self.executable_jar('original'))
        with patch.object(supervisor.subprocess, 'Popen', side_effect=OSError('java unavailable')):
            with self.assertRaises(OSError):
                supervisor.start_app('https://fixture.trycloudflare.com', 8090)
        self.assertEqual(list(self.runtime.iterdir()), [])

    def test_stop_waits_for_java_exit_before_removing_its_jar(self):
        self.jar.write_bytes(self.executable_jar('original'))
        process = self.process()
        with patch.object(supervisor.subprocess, 'Popen', return_value=process):
            supervisor.start_app('https://fixture.trycloudflare.com', 8090)
        snapshot = process._runtime_jar
        def exited(timeout):
            self.assertTrue(snapshot.exists(), 'Java may still read its JAR before wait completes')
            process.poll.return_value = 0
        process.wait.side_effect = exited
        with patch.object(supervisor, 'log'):
            supervisor.stop(process, 'app')
        process.terminate.assert_called_once()
        process.wait.assert_called_once_with(timeout=15)
        self.assertFalse(snapshot.exists())


if __name__ == '__main__':
    unittest.main()
