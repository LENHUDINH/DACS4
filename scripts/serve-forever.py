#!/usr/bin/env python3
"""Keep the Hẹn Gặp server and its public tunnel alive.

Design goal: the share link must stay stable. The link belongs to the *tunnel*
process, not to the Java app, so this supervisor:

  * starts one Cloudflare Quick Tunnel and then never restarts it unless it dies;
  * restarts only the Java app when it crashes or stops responding;
  * adopts an already-running tunnel after a supervisor restart, so the link
    survives `launchctl kickstart`, a supervisor crash, or a logout/login;
  * writes the current link to logs/current-link.txt on every change.

The link changes only when the tunnel itself has to be restarted (machine reboot,
tunnel crash, or the Cloudflare edge dropping the connection).

Run it in the foreground for debugging, or let launchd supervise it in the
background (see scripts/install-service.sh).
"""
import os
import queue
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOGS = ROOT / 'logs'
LINK_FILE = LOGS / 'current-link.txt'
SUPERVISOR_LOG = LOGS / 'serve-forever.log'
TUNNEL_LOG = LOGS / 'tunnel-current.log'
TUNNEL_PID_FILE = LOGS / 'tunnel.pid'
APP_LOG = LOGS / 'app-current.log'
RUNTIME = LOGS / 'runtime'
JAR = ROOT / 'target/dating-app-0.0.1-SNAPSHOT.jar'
BUNDLED_CLOUDFLARED = ROOT / '.tools/cloudflared'
URL_PATTERN = re.compile(r'https://(?!api[.]|www[.]|developers[.])[a-z0-9][a-z0-9-]{9,}[.]trycloudflare[.]com')

HEALTH_INTERVAL = 5          # seconds between local health checks
UNHEALTHY_RESTARTS = 3       # consecutive failures before restarting the app
STARTUP_GRACE_SECONDS = 60   # allow Hibernate/Tomcat to initialize on a busy machine
DB_RETRY_SECONDS = 30        # backoff when the database is unreachable
PUBLIC_CHECK_EVERY = 6       # check the public URL every N cycles (~30s)
# Replacing the tunnel changes the public link, so be patient: roughly four minutes of
# continuous failure, and never while the machine itself has no Internet.
PUBLIC_FAILURES_BEFORE_REPLACE = 8


def internet_ok():
    """Cheap reachability probe that does not depend on DNS.

    Without this, a laptop that briefly loses Wi-Fi would be blamed on the tunnel and
    the public link would be replaced for no reason.
    """
    try:
        with socket.create_connection(('1.1.1.1', 443), timeout=5):
            return True
    except OSError:
        return False


def process_alive(pid):
    if not pid:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def public_ok(url):
    """Ask Cloudflare whether the tunnel still reaches our origin."""
    if not url:
        return False
    try:
        with urllib.request.urlopen(url + '/login', timeout=10) as response:
            return response.status == 200
    except urllib.error.HTTPError as error:
        # A 5xx from the edge means the tunnel is not connected; 2xx/3xx is fine.
        return error.code < 500
    except (OSError, urllib.error.URLError):
        return False


def log(message):
    line = f'{datetime.now():%Y-%m-%d %H:%M:%S} {message}'
    print(line, flush=True)
    try:
        LOGS.mkdir(parents=True, exist_ok=True)
        with SUPERVISOR_LOG.open('a') as handle:
            handle.write(line + '\n')
    except OSError:
        pass


def connector_path():
    override = os.environ.get('CLOUDFLARED_BIN')
    if override:
        return override
    found = shutil.which('cloudflared')
    if found:
        return found
    if BUNDLED_CLOUDFLARED.is_file():
        return str(BUNDLED_CLOUDFLARED)
    return None


def port_open(port):
    with socket.socket() as probe:
        probe.settimeout(1)
        return probe.connect_ex(('127.0.0.1', port)) == 0


def http_ok(port):
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/login', timeout=3) as response:
            return response.status == 200
    except (OSError, urllib.error.URLError):
        return False


def find_running_tunnels(port):
    """PIDs of tunnels already pointing at our port, oldest first.

    Quick-tunnel hostnames are long random words; Cloudflare's own API host
    (api.trycloudflare.com) is deliberately not matched by URL_PATTERN.
    """
    try:
        result = subprocess.run(['pgrep', '-f', f'cloudflared.*--url http://127.0.0.1:{port}'],
                                capture_output=True, text=True, timeout=5)
    except (OSError, subprocess.SubprocessError):
        return []
    return sorted(int(line) for line in result.stdout.split() if line.isdigit())


def read_saved_link():
    try:
        value = LINK_FILE.read_text().strip()
        return value if URL_PATTERN.fullmatch(value) else None
    except OSError:
        return None


def save_link(url):
    try:
        LOGS.mkdir(parents=True, exist_ok=True)
        LINK_FILE.write_text(url + '\n')
    except OSError:
        pass


def start_tunnel(port, connector):
    """Start a Quick Tunnel and return (process, public_url).

    The tunnel writes to a log FILE, not a pipe, and runs in its own session:
    a pipe would close when the supervisor exits, killing cloudflared with SIGPIPE
    and changing the public link. This way the tunnel outlives the supervisor and
    the next supervisor can adopt it.
    """
    output = TUNNEL_LOG.open('w')
    process = subprocess.Popen(
        [connector, '--no-autoupdate', 'tunnel', '--url', f'http://127.0.0.1:{port}', '--protocol', 'http2'],
        cwd=ROOT, stdout=output, stderr=subprocess.STDOUT, text=True,
        start_new_session=True)
    deadline = time.monotonic() + 90
    seen = 0
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError('Tunnel dừng ngay sau khi khởi động. Xem ' + str(TUNNEL_LOG))
        try:
            content = TUNNEL_LOG.read_text(errors='replace')
        except OSError:
            content = ''
        match = URL_PATTERN.search(content[seen:]) or URL_PATTERN.search(content)
        if match:
            save_tunnel_pid(process.pid)
            return process, match.group(0)
        seen = len(content)
        time.sleep(0.5)
    process.terminate()
    raise RuntimeError('Không lấy được URL tunnel sau 90 giây. Xem ' + str(TUNNEL_LOG))


def save_tunnel_pid(pid):
    try:
        TUNNEL_PID_FILE.write_text(str(pid) + '\n')
    except OSError:
        pass


def read_tunnel_pid():
    try:
        value = TUNNEL_PID_FILE.read_text().strip()
        return int(value) if value.isdigit() else None
    except OSError:
        return None


def snapshot_jar():
    """Publish a validated, private copy; Maven may replace target while Java runs."""
    RUNTIME.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with JAR.open('rb') as source, tempfile.NamedTemporaryFile(
                prefix='app-', suffix='.jar.tmp', dir=RUNTIME, delete=False) as copied:
            temporary = Path(copied.name)
            before = os.fstat(source.fileno())
            shutil.copyfileobj(source, copied, length=1024 * 1024)
            copied.flush()
            os.fsync(copied.fileno())
            after = os.fstat(source.fileno())
            current = JAR.stat()
        def identity(stat):
            return stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns
        if identity(before) != identity(after) or identity(before) != identity(current):
            raise RuntimeError('JAR đang được build; chờ bản hoàn chỉnh rồi thử lại.')
        with zipfile.ZipFile(temporary) as archive:
            corrupt = archive.testzip()
            if corrupt:
                raise RuntimeError(f'JAR có entry bị lỗi CRC: {corrupt}')
            manifest = archive.read('META-INF/MANIFEST.MF').decode('utf-8')
            # Continuation lines belong to the previous manifest attribute.
            manifest = manifest.replace('\r\n', '\n').replace('\n ', '')
            attributes = dict(line.split(': ', 1) for line in manifest.split('\n\n', 1)[0].splitlines()
                              if ': ' in line)
            main = attributes.get('Main-Class', '')
            if not main or main.replace('.', '/') + '.class' not in archive.namelist():
                raise RuntimeError('JAR chưa có Main-Class hợp lệ; cần bản executable đã repackage.')
            start = attributes.get('Start-Class')
            if start and 'BOOT-INF/classes/' + start.replace('.', '/') + '.class' not in archive.namelist():
                raise RuntimeError('JAR chưa có Start-Class của ứng dụng.')
        temporary.chmod(0o444)
        snapshot = temporary.with_suffix('')
        os.replace(temporary, snapshot)
        return snapshot
    except (zipfile.BadZipFile, KeyError, UnicodeError) as error:
        raise RuntimeError('JAR chưa hoàn chỉnh hoặc không phải executable archive.') from error
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def cleanup_app_snapshot(process):
    """Only our own artifact, and only after its Java process has actually exited."""
    if process is None or process.poll() is None:
        return
    snapshot = getattr(process, '_runtime_jar', None)
    if isinstance(snapshot, Path):
        try:
            snapshot.unlink(missing_ok=True)
            process._runtime_jar = None
        except OSError as error:
            log(f'Chưa dọn được JAR đã dừng: {error}')


def start_app(url, port):
    snapshot = snapshot_jar()
    process = None
    env = os.environ.copy()
    env.update(PUBLIC_ORIGIN=url, SERVER_PORT=str(port))
    try:
        with APP_LOG.open('a') as log_file:
            log_file.write(f'\n===== app start {datetime.now():%Y-%m-%d %H:%M:%S} (origin {url}, jar {snapshot.name}) =====\n')
            log_file.flush()
            process = subprocess.Popen(['java', '-jar', str(snapshot), '--spring.profiles.active=share'],
                                       cwd=ROOT, env=env, stdout=log_file, stderr=subprocess.STDOUT, text=True)
        process._runtime_jar = snapshot
        return process
    except BaseException:
        if process is None:
            snapshot.unlink(missing_ok=True)
        else:
            cleanup_app_snapshot(process)
        raise


def start_caffeinate():
    """Ask macOS not to idle-sleep while the server is supposed to be reachable.

    Without this a laptop that sleeps after a minute drops the tunnel every time,
    which changes the public link and makes the site unreachable. This needs no
    sudo, unlike `pmset`. `-i` covers idle sleep; `-s` covers system sleep on AC.
    """
    if not shutil.which('caffeinate'):
        return None
    try:
        return subprocess.Popen(['caffeinate', '-i', '-m', '-s'],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                start_new_session=True)
    except OSError:
        return None


def stop(process, name, timeout=15):
    if process is None or process.poll() is not None:
        cleanup_app_snapshot(process)
        return
    log(f'Dừng {name} (pid {process.pid})')
    process.terminate()
    try:
        process.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
    cleanup_app_snapshot(process)


def main():
    port = int(os.environ.get('SERVER_PORT', '8080'))
    connector = connector_path()
    if not connector:
        log('LỖI: chưa có cloudflared. Xem README phần chia sẻ Internet.')
        return 2
    if not JAR.is_file():
        log('LỖI: chưa có JAR. Chạy ./mvnw package trước.')
        return 2
    if not shutil.which('java'):
        log('LỖI: chưa có java trong PATH (cần JDK 21).')
        return 2

    sources = list((ROOT / 'src/main').rglob('*')) + [ROOT / 'pom.xml']
    if any(p.is_file() and p.stat().st_mtime > JAR.stat().st_mtime for p in sources):
        log('CẢNH BÁO: JAR cũ hơn source. Nên chạy ./mvnw package rồi khởi động lại dịch vụ.')

    LOGS.mkdir(parents=True, exist_ok=True)
    log(f'Bộ giám sát bắt đầu — cổng {port}, cloudflared: {connector}')

    stopping = {'now': False}

    def handle_stop(signum, frame):
        stopping['now'] = True

    signal.signal(signal.SIGTERM, handle_stop)
    signal.signal(signal.SIGINT, handle_stop)

    tunnel = None            # Popen when we launched the tunnel ourselves
    tunnel_pid = None        # pid of an adopted tunnel
    app = None
    app_started_at = None
    current_url = None
    unhealthy = 0
    db_warned = False
    monitoring_external_app = False
    public_failures = 0
    cycle = 0
    keep_awake = None

    def tunnel_alive():
        if tunnel is not None and tunnel.poll() is None:
            return True
        return bool(tunnel_pid) and process_alive(tunnel_pid)

    def launch_tunnel(reason):
        nonlocal tunnel, tunnel_pid, current_url, app
        # Never leave an old tunnel behind: two tunnels on one port means two live links.
        if tunnel is not None and tunnel.poll() is None:
            stop(tunnel, 'tunnel cũ')
        tunnel = None
        if tunnel_pid:
            try:
                os.kill(tunnel_pid, signal.SIGTERM)
            except OSError:
                pass
            tunnel_pid = None
        log(reason)
        tunnel, current_url = start_tunnel(port, connector)
        save_link(current_url)
        log(f'LINK MỚI: {current_url}')
        # The websocket origin is baked into the app, so it must restart with the new URL.
        stop(app, 'app (đổi origin)', timeout=20)
        app = None

    try:
        while not stopping['now']:
            cycle += 1

            # --- stop the Mac from idle-sleeping, which would drop the tunnel ---
            if keep_awake is None or keep_awake.poll() is not None:
                keep_awake = start_caffeinate()
                if keep_awake is not None:
                    log(f'Bật chống ngủ (caffeinate pid {keep_awake.pid}) để link không bị đổi.')

            # --- database first: nothing works without it ---
            if not port_open(3306):
                if not db_warned:
                    log('MySQL chưa chạy — hãy bật MySQL trong XAMPP. Sẽ thử lại mỗi 30 giây.')
                    db_warned = True
                time.sleep(DB_RETRY_SECONDS)
                continue
            db_warned = False

            # --- tunnel: adopt an existing one so the link survives a supervisor restart ---
            if not tunnel_alive():
                saved = read_saved_link()
                running = find_running_tunnels(port)
                # Trust the pid we recorded ourselves; pgrep is only a fallback.
                recorded = read_tunnel_pid()
                adopted = recorded if (recorded and process_alive(recorded)) else (running[0] if running else None)
                for extra in running:
                    if adopted is not None and extra != adopted:
                        log(f'Dọn tunnel trùng (pid {extra}).')
                        try:
                            os.kill(extra, signal.SIGTERM)
                        except OSError:
                            pass
                if adopted and saved:
                    tunnel_pid = adopted
                    tunnel = None
                    current_url = saved
                    save_tunnel_pid(adopted)
                    log(f'Kế thừa tunnel đang chạy (pid {adopted}) — giữ nguyên link {saved}')
                else:
                    if adopted:
                        log('Có tunnel cũ nhưng không đọc được link hợp lệ — thay bằng tunnel mới.')
                        try:
                            os.kill(adopted, signal.SIGTERM)
                        except OSError:
                            pass
                    launch_tunnel('Chưa có tunnel — tạo tunnel mới…')

            # --- app: start once, then only restart when it actually dies ---
            if app is None or app.poll() is not None:
                if app is not None:
                    log(f'App đã dừng (exit {app.returncode}) — khởi động lại…')
                    cleanup_app_snapshot(app)
                    app = None
                if port_open(port):
                    if not monitoring_external_app:
                        log('Cổng đang được một tiến trình khác phục vụ — chỉ giám sát, không khởi động thêm.')
                        monitoring_external_app = True
                else:
                    log('Khởi động app Java…')
                    monitoring_external_app = False
                    try:
                        app = start_app(current_url, port)
                    except (OSError, RuntimeError) as error:
                        log(f'Chưa khởi động app: {error} Thử lại sau {HEALTH_INTERVAL} giây; giữ tunnel và link.')
                        time.sleep(HEALTH_INTERVAL)
                        continue
                    app_started_at = time.monotonic()
                    unhealthy = 0

            # --- local health ---
            local_healthy = http_ok(port)
            if local_healthy:
                unhealthy = 0
                app_started_at = None
            elif (app is not None and app.poll() is None and app_started_at is not None
                  and time.monotonic() - app_started_at < STARTUP_GRACE_SECONDS):
                unhealthy = 0
            else:
                unhealthy += 1
                if unhealthy >= UNHEALTHY_RESTARTS:
                    log(f'App không phản hồi {unhealthy} lần liên tiếp — khởi động lại.')
                    stop(app, 'app (không phản hồi)')
                    app = None
                    monitoring_external_app = False
                    unhealthy = 0

            # --- public health: a tunnel can stay "alive" while the edge drops it ---
            # An unavailable origin is an app problem; replacing the tunnel would
            # only invalidate the shared link without fixing it.
            if not local_healthy:
                public_failures = 0
            if local_healthy and current_url and cycle % PUBLIC_CHECK_EVERY == 0:
                # Safety sweep: two tunnels on one port would mean two live links.
                # Only ever remove extras when our own tunnel is positively identified,
                # otherwise leave everything alone rather than risk killing the only one.
                duplicates = find_running_tunnels(port)
                if len(duplicates) > 1:
                    mine = tunnel.pid if (tunnel is not None and tunnel.poll() is None) else tunnel_pid
                    if mine in duplicates:
                        for extra in duplicates:
                            if extra != mine:
                                log(f'Dọn tunnel trùng (pid {extra}).')
                                try:
                                    os.kill(extra, signal.SIGTERM)
                                except OSError:
                                    pass
                if public_ok(current_url):
                    public_failures = 0
                elif not internet_ok():
                    # Blame the network, not the tunnel: keep the current link and wait.
                    if public_failures:
                        log('Mất kết nối Internet — giữ nguyên tunnel, chưa thay link.')
                        public_failures = 0
                else:
                    public_failures += 1
                    log(f'Tunnel không phản hồi công khai ({public_failures}/{PUBLIC_FAILURES_BEFORE_REPLACE}).')
                    if public_failures >= PUBLIC_FAILURES_BEFORE_REPLACE:
                        launch_tunnel('Tạo tunnel thay thế…')
                        public_failures = 0

            time.sleep(HEALTH_INTERVAL)
    finally:
        stop(app, 'app')
        stop(keep_awake, 'caffeinate')
        # The tunnel is intentionally left running so the link stays valid after a
        # supervisor stop; use scripts/stop-server.sh to take everything down.
        log('Bộ giám sát đã dừng. Tunnel được giữ lại để không đổi link.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
