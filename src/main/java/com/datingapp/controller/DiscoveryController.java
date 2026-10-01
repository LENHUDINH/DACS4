package com.datingapp.controller;

import com.datingapp.dto.discovery.DiscoveryResponse;
import com.datingapp.entity.enums.Gender;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.DiscoveryService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/discovery")
public class DiscoveryController {

    private final DiscoveryService discoveryService;

    public DiscoveryController(DiscoveryService discoveryService) {
        this.discoveryService = discoveryService;
    }

    @GetMapping
    public DiscoveryResponse discover(@AuthenticationPrincipal DatingUserPrincipal principal,
                                      @RequestParam(required = false) Gender gender,
                                      @RequestParam(required = false) Integer minAge,
                                      @RequestParam(required = false) Integer maxAge,
                                      @RequestParam(required = false) Integer maxDistanceKm,
                                      @RequestParam(required = false) String city,
                                      @RequestParam(required = false) Integer page,
                                      @RequestParam(required = false) Integer size,
                                      @RequestParam(required = false) java.util.List<Long> interestIds,
                                      @RequestParam(required = false) Integer activeWithinHours) {
        return discoveryService.discover(principal, gender, minAge, maxAge,
                maxDistanceKm, city, page, size, interestIds, activeWithinHours);
    }
}
