#!/usr/bin/env python3
"""Share a single local Spring Boot instance through a temporary HTTPS tunnel.

Requires JDK 21, a built JAR, running XAMPP and cloudflared. Ctrl+C stops only
the children started here. It does not stop XAMPP or kill existing servers.
"""
import os
import queue
import re
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    port = int(os.environ.get('SERVER_PORT', '8080'))
    jar = ROOT / 'target/dating-app-0.0.1-SNAPSHOT.jar'
    bundled = ROOT / '.tools/cloudflared'
    connector = os.environ.get('CLOUDFLARED_BIN') or shutil.which('cloudflared')
    if not connector and bundled.is_file():
        connector = str(bundled)
    if not connector:
        raise RuntimeError('Chưa có cloudflared. Xem README, phần chia sẻ Internet.')
    if not jar.is_file():
        raise RuntimeError('Chưa có JAR. Chạy ./mvnw package trước.')
    sources = list((ROOT / 'src/main').rglob('*')) + [ROOT / 'pom.xml']
    if any(p.is_file() and p.stat().st_mtime > jar.stat().st_mtime for p in sources):
        raise RuntimeError('JAR cũ hơn source/config. Chạy ./mvnw package trước.')
    if not shutil.which('java'):
        raise RuntimeError('Cần cài JDK 21 và đặt java trong PATH.')
    with socket.socket() as probe:
        if probe.connect_ex(('127.0.0.1', port)) == 0:
            raise RuntimeError(f'Cổng {port} đang được dùng. Dừng app cũ hoặc đổi SERVER_PORT. Chỉ chạy một instance cho mỗi database.')

    log_dir = ROOT / 'logs' / ('public-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
    log_dir.mkdir(parents=True, exist_ok=False)
    events = queue.Queue()
    children = []

    def interrupted(signum, frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupted)

    def capture(process, target, parse_url=False):
        with target.open('w') as output:
            for line in process.stdout:
                output.write(line)
                output.flush()
                if parse_url:
                    match = re.search(r'https://[a-z0-9-]+[.]trycloudflare[.]com', line)
                    if match:
                        events.put(match.group(0))

    try:
        tunnel = subprocess.Popen([connector, '--no-autoupdate', 'tunnel', '--url',
                                   f'http://127.0.0.1:{port}', '--protocol', 'http2'],
                                  cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                  text=True, bufsize=1)
        children.append(tunnel)
        threading.Thread(target=capture, args=(tunnel, log_dir / 'tunnel.log', True), daemon=True).start()
        print('Đang tạo đường dẫn HTTPS…', flush=True)
        deadline = time.monotonic() + 90
        public_url = None
        while time.monotonic() < deadline:
            if tunnel.poll() is not None:
                raise RuntimeError(f'Tunnel dừng. Xem {log_dir}/tunnel.log')
            try:
                public_url = events.get(timeout=1)
                break
            except queue.Empty:
                pass
        if not public_url:
            raise RuntimeError(f'Không lấy được URL sau 90 giây. Xem {log_dir}/tunnel.log')

        env = os.environ.copy()
        env.update(PUBLIC_ORIGIN=public_url, SERVER_PORT=str(port))
        app = subprocess.Popen(['java', '-jar', str(jar), '--spring.profiles.active=share'],
                               cwd=ROOT, env=env, stdout=subprocess.PIPE,
                               stderr=subprocess.STDOUT, text=True, bufsize=1)
        children.append(app)
        threading.Thread(target=capture, args=(app, log_dir / 'app.log'), daemon=True).start()
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            if app.poll() is not None or tunnel.poll() is not None:
                raise RuntimeError(f'Ứng dụng/tunnel dừng. Kiểm tra XAMPP và log tại {log_dir}')
            try:
                with urllib.request.urlopen(f'http://127.0.0.1:{port}/login', timeout=2) as response:
                    if response.status == 200:
                        break
            except (OSError, urllib.error.URLError):
                time.sleep(1)
        else:
            raise RuntimeError(f'Ứng dụng chưa sẵn sàng. Xem {log_dir}/app.log')

        (log_dir / 'url.txt').write_text(public_url + '\n')
        print(f'\nLink chia sẻ: {public_url}\nLog: {log_dir}\nGiữ terminal và XAMPP chạy; Ctrl+C để dừng chia sẻ.', flush=True)
        while True:
            if app.poll() is not None or tunnel.poll() is not None:
                raise RuntimeError(f'Kết nối đã dừng. Xem log: {log_dir}')
            time.sleep(1)
    finally:
        for process in reversed(children):
            if process.poll() is None:
                process.terminate()
        for process in reversed(children):
            try:
                process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('\nĐã dừng phiên chia sẻ.')
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
