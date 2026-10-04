/*
 * JDK 21 source-file smoke for the deployed HTTP session + native WSS/STOMP path.
 * Uses an existing @example.test account. It sends only CONNECT, SUBSCRIBE,
 * heartbeats and DISCONNECT: no chat messages, calls or other app actions.
 * Login/logout and online/last-seen presence change as they do for a normal visit.
 * No cookies, credentials, CSRF tokens or received message bodies are logged.
 *
 * PUBLIC_TEST_URL=https://your-host DEMO_EMAIL=demo.nam05@example.test \
 * DEMO_PASSWORD='your-demo-password' java scripts/RealtimeSubscriptionSmoke.java
 */
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.WebSocket;
import java.net.http.WebSocketHandshakeException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

class RealtimeSubscriptionSmoke {
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(15);
    private static final int STABLE_SECONDS = 35;
    private static final List<String> QUEUES = List.of(
            "chat", "chat-seen", "chat-reaction", "chat-updated", "typing", "presence",
            "matching", "notifications", "matches", "errors", "calls");
    private static final Pattern TOKEN = Pattern.compile("\"token\"\\s*:\\s*\"([A-Za-z0-9_-]{16,256})\"");

    public static void main(String[] args) {
        try {
            run();
            pass("REALTIME_SUBSCRIPTION_SMOKE");
        } catch (Exception error) {
            System.err.println("FAIL " + errorCode(error));
            System.exit(1);
        }
    }

    private static void run() throws Exception {
        String endpoint = System.getenv("PUBLIC_TEST_URL");
        String email = System.getenv("DEMO_EMAIL"), password = System.getenv("DEMO_PASSWORD");
        if (endpoint == null || email == null || !email.endsWith("@example.test")
                || password == null || password.isEmpty()) throw new SmokeFailure("ENV_REQUIRED");
        URI parsed = URI.create(endpoint);
        if (!"https".equals(parsed.getScheme()) || parsed.getHost() == null || parsed.getUserInfo() != null
                || parsed.getQuery() != null || parsed.getFragment() != null
                || !(parsed.getPath().isEmpty() || "/".equals(parsed.getPath()))) {
            throw new SmokeFailure("HTTPS_ORIGIN_REQUIRED");
        }
        URI origin = new URI("https", null, parsed.getHost(), parsed.getPort(), null, null, null);
        CookieManager cookies = new CookieManager(null, CookiePolicy.ACCEPT_ALL);
        HttpClient http = HttpClient.newBuilder().cookieHandler(cookies).connectTimeout(REQUEST_TIMEOUT)
                .followRedirects(HttpClient.Redirect.NEVER).build();
        boolean authenticated = false;
        WebSocket socket = null;
        StompListener listener = new StompListener();
        Exception failure = null;
        try {
            String csrf = csrf(http, origin);
            pass("HTTP_CSRF");
            String form = "email=" + encode(email) + "&password=" + encode(password);
            request(http, origin, "/api/auth/login", "POST", form, csrf, 200, "HTTP_LOGIN");
            authenticated = true;
            pass("HTTP_LOGIN");
            csrf = csrf(http, origin); // Authentication rotates the CSRF token and session cookie.
            pass("HTTP_SESSION_CSRF");
            String cookieHeader = cookies.getCookieStore().get(origin.resolve("/ws")).stream()
                    .filter(cookie -> List.of("JSESSIONID", "XSRF-TOKEN").contains(cookie.getName()))
                    .map(cookie -> cookie.getName() + "=" + cookie.getValue()).collect(Collectors.joining("; "));
            if (!cookieHeader.contains("JSESSIONID=") || !cookieHeader.contains("XSRF-TOKEN=")) {
                throw new SmokeFailure("SESSION_COOKIE_MISSING");
            }
            URI websocketUri = new URI("wss", null, origin.getHost(), origin.getPort(), "/ws", null, null);
            // Separate client: Cookie is explicit and must not be duplicated by CookieManager.
            HttpClient websocketHttp = HttpClient.newBuilder().connectTimeout(REQUEST_TIMEOUT).build();
            socket = websocketHttp.newWebSocketBuilder().connectTimeout(REQUEST_TIMEOUT)
                    .header("Origin", origin.toString()).header("Cookie", cookieHeader)
                    .subprotocols("v12.stomp", "v11.stomp", "v10.stomp")
                    .buildAsync(websocketUri, listener).get(20, TimeUnit.SECONDS);
            pass("WSS_UPGRADE_101");
            send(socket, "CONNECT\naccept-version:1.2\nhost:" + origin.getHost()
                    + "\nheart-beat:10000,10000\nX-XSRF-TOKEN:" + csrf + "\n\n\0");
            listener.connected.get(15, TimeUnit.SECONDS);
            listener.check();
            pass("STOMP_CONNECTED");
            for (int i = 0; i < QUEUES.size(); i++) {
                send(socket, "SUBSCRIBE\nid:smoke-" + i + "\ndestination:/user/queue/" + QUEUES.get(i)
                        + "\nack:auto\n\n\0");
                listener.check();
            }
            pass("STOMP_SUBSCRIBED_11");
            long started = System.nanoTime(), nextHeartbeat = started + TimeUnit.SECONDS.toNanos(10);
            while (System.nanoTime() - started < TimeUnit.SECONDS.toNanos(STABLE_SECONDS)) {
                listener.check();
                if (socket.isInputClosed() || socket.isOutputClosed()) throw new SmokeFailure("WSS_UNEXPECTED_CLOSED");
                if (System.nanoTime() >= nextHeartbeat) {
                    send(socket, "\n");
                    nextHeartbeat += TimeUnit.SECONDS.toNanos(10);
                }
                Thread.sleep(200);
            }
            listener.check();
            pass("WSS_SINGLE_CONNECTION_STABLE_35S");
        } catch (Exception error) {
            failure = error;
        } finally {
            listener.closing.set(true);
            if (socket != null) close(socket, listener);
            if (authenticated) {
                try {
                    String csrf = csrf(http, origin);
                    request(http, origin, "/api/auth/logout", "POST", "", csrf, 204, "HTTP_LOGOUT");
                    pass("HTTP_LOGOUT");
                } catch (Exception error) {
                    if (failure == null) failure = error;
                    else System.err.println("FAIL CLEANUP_" + errorCode(error));
                }
            }
        }
        if (failure != null) throw failure;
    }

    private static String csrf(HttpClient http, URI origin) throws Exception {
        String body = request(http, origin, "/api/auth/csrf", "GET", null, null, 200, "HTTP_CSRF");
        var matcher = TOKEN.matcher(body);
        if (!matcher.find()) throw new SmokeFailure("HTTP_CSRF_FORMAT");
        return matcher.group(1);
    }

    private static String request(HttpClient http, URI origin, String path, String method, String body,
                                  String csrf, int expected, String code) throws Exception {
        var builder = HttpRequest.newBuilder(origin.resolve(path)).timeout(REQUEST_TIMEOUT);
        if (csrf != null) builder.header("X-XSRF-TOKEN", csrf);
        if ("POST".equals(method)) builder.header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
        else builder.GET();
        HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() != expected) throw new SmokeFailure(code + "_" + response.statusCode());
        return response.body();
    }

    private static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }
    private static void pass(String code) { System.out.println("PASS " + code); }
    private static void send(WebSocket socket, String frame) throws Exception {
        socket.sendText(frame, true).get(10, TimeUnit.SECONDS);
    }
    private static void close(WebSocket socket, StompListener listener) {
        try {
            if (!socket.isOutputClosed()) send(socket, "DISCONNECT\n\n\0");
            if (!socket.isOutputClosed()) socket.sendClose(WebSocket.NORMAL_CLOSURE, "smoke complete").get(3, TimeUnit.SECONDS);
            listener.closed.get(3, TimeUnit.SECONDS);
        } catch (Exception ignored) {
            // A remote close after DISCONNECT is expected. Abort releases a remaining transport.
        } finally { socket.abort(); }
    }

    private static String errorCode(Throwable error) {
        while ((error instanceof ExecutionException || error instanceof CompletionException) && error.getCause() != null) {
            error = error.getCause();
        }
        if (error instanceof SmokeFailure failure) return failure.getMessage();
        if (error instanceof WebSocketHandshakeException failure) return "WSS_HANDSHAKE_" + failure.getResponse().statusCode();
        if (error instanceof TimeoutException || error instanceof java.net.http.HttpTimeoutException) return "TIMEOUT";
        return "TRANSPORT_" + error.getClass().getSimpleName(); // Never print raw exception messages/frames.
    }

    private static class SmokeFailure extends Exception {
        SmokeFailure(String code) { super(code); }
    }

    private static class StompListener implements WebSocket.Listener {
        final CompletableFuture<Void> connected = new CompletableFuture<>(), closed = new CompletableFuture<>();
        final AtomicBoolean closing = new AtomicBoolean();
        final AtomicReference<SmokeFailure> failure = new AtomicReference<>();
        final StringBuilder text = new StringBuilder();

        @Override public void onOpen(WebSocket socket) { socket.request(1); }
        @Override public CompletionStage<?> onText(WebSocket socket, CharSequence data, boolean last) {
            text.append(data);
            if (text.length() > 1024 * 1024) fail("STOMP_FRAME_LIMIT");
            else {
                while (true) {
                    int leading = 0;
                    while (leading < text.length() && (text.charAt(leading) == '\n' || text.charAt(leading) == '\r')) leading++;
                    if (leading > 0) text.delete(0, leading);
                    int end = text.indexOf("\0");
                    if (end < 0) break;
                    int newline = text.indexOf("\n");
                    String command = text.substring(0, newline >= 0 && newline < end ? newline : end).trim();
                    // Bodies can contain real private notifications. Discard them without parsing or logging.
                    text.delete(0, end + 1);
                    switch (command) {
                        case "CONNECTED" -> {
                            if (!connected.complete(null)) fail("STOMP_DUPLICATE_CONNECTED");
                        }
                        case "ERROR" -> fail("STOMP_ERROR");
                        case "MESSAGE", "RECEIPT" -> { }
                        default -> fail("STOMP_UNEXPECTED_COMMAND");
                    }
                }
            }
            socket.request(1);
            return CompletableFuture.completedFuture(null);
        }
        @Override public CompletionStage<?> onBinary(WebSocket socket, java.nio.ByteBuffer data, boolean last) {
            fail("WSS_UNEXPECTED_BINARY");
            socket.request(1);
            return CompletableFuture.completedFuture(null);
        }
        @Override public CompletionStage<?> onClose(WebSocket socket, int status, String reason) {
            if (!closing.get()) fail("WSS_UNEXPECTED_CLOSE_" + status);
            closed.complete(null);
            return CompletableFuture.completedFuture(null);
        }
        @Override public void onError(WebSocket socket, Throwable error) {
            if (!closing.get()) fail("WSS_TRANSPORT_ERROR");
            closed.complete(null);
        }
        private void fail(String code) {
            var rejected = new SmokeFailure(code);
            failure.compareAndSet(null, rejected);
            connected.completeExceptionally(rejected);
        }
        void check() throws SmokeFailure {
            SmokeFailure rejected = failure.get();
            if (rejected != null) throw rejected;
        }
    }
}
