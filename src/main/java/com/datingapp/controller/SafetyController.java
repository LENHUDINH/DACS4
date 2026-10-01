package com.datingapp.controller;

import com.datingapp.dto.safety.BlockResponse;
import com.datingapp.dto.safety.ReportRequest;
import com.datingapp.dto.safety.ReportResponse;
import com.datingapp.security.DatingUserPrincipal;
import com.datingapp.service.BlockService;
import com.datingapp.service.ReportService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class SafetyController {

    private final BlockService blockService;
    private final ReportService reportService;

    public SafetyController(BlockService blockService, ReportService reportService) {
        this.blockService = blockService;
        this.reportService = reportService;
    }

    @PostMapping("/users/{userId}/block")
    @ResponseStatus(HttpStatus.CREATED)
    public BlockResponse block(@AuthenticationPrincipal DatingUserPrincipal principal,
                               @PathVariable Long userId) {
        return blockService.block(principal, userId);
    }

    @DeleteMapping("/users/{userId}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(@AuthenticationPrincipal DatingUserPrincipal principal,
                        @PathVariable Long userId) {
        blockService.unblock(principal, userId);
    }

    @GetMapping("/blocks")
    public List<BlockResponse> blocks(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return blockService.list(principal);
    }

    @org.springframework.web.bind.annotation.GetMapping("/reports/me")
    public List<ReportResponse> myReports(@AuthenticationPrincipal DatingUserPrincipal principal) {
        return reportService.history(principal);
    }

    @PostMapping("/users/{userId}/reports")
    @ResponseStatus(HttpStatus.CREATED)
    public ReportResponse report(@AuthenticationPrincipal DatingUserPrincipal principal,
                                 @PathVariable Long userId,
                                 @Valid @RequestBody ReportRequest request) {
        return reportService.report(principal, userId, request);
    }
}
