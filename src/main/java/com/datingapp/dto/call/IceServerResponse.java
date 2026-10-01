package com.datingapp.dto.call;

import java.util.List;

public record IceServerResponse(List<IceServer> iceServers) {
    public record IceServer(List<String> urls, String username, String credential) {
        public IceServer(List<String> urls) {
            this(urls, null, null);
        }
    }
}
