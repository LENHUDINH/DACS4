package com.datingapp.dto.chat;

import java.util.List;

public record ChatIcebreakersResponse(List<String> sharedInterests, List<String> suggestions) {}
