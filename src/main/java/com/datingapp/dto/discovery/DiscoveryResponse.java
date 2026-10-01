package com.datingapp.dto.discovery;

import java.util.List;

public record DiscoveryResponse(List<DiscoveryCardResponse> items, int page, int size, boolean hasNext) {
}
