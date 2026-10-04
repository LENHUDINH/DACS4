package com.datingapp.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.ui.Model;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;

@Controller
public class PageController {

    @GetMapping("/login")
    public String login() {
        return "login";
    }

    @GetMapping("/register")
    public String register() {
        return "register";
    }

    @GetMapping("/")
    public String landing(Authentication authentication) {
        return authentication != null && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken)
                ? "redirect:/home" : "landing";
    }

    @GetMapping("/home")
    public String home() {
        return "home";
    }

    @GetMapping("/onboarding")
    public String onboarding() {
        return "onboarding";
    }

    @GetMapping("/profile")
    public String profile() {
        return "profile";
    }

    @GetMapping("/profile/edit")
    public String editProfile() {
        return "profile-edit";
    }

    @GetMapping("/profiles/{userId}")
    public String publicProfile(@PathVariable Long userId, Model model) {
        model.addAttribute("userId", userId);
        return "public-profile";
    }

    @GetMapping("/discovery")
    public String discovery() {
        return "discovery";
    }

    @GetMapping("/random-match")
    public String randomMatch() {
        return "random-match";
    }

    @GetMapping("/matches")
    public String matches() {
        return "matches";
    }

    @GetMapping("/chat/{matchId}")
    public String chat(@PathVariable Long matchId, Model model) {
        model.addAttribute("matchId", matchId);
        return "chat";
    }

    @GetMapping("/map/{matchId}")
    public String map(@PathVariable Long matchId, Model model) {
        model.addAttribute("matchId", matchId);
        return "map";
    }

    @GetMapping("/call/{callId}")
    public String call(@PathVariable Long callId, Model model) {
        model.addAttribute("callId", callId);
        return "call";
    }

    @GetMapping("/notifications")
    public String notifications() {
        return "notifications";
    }

    @GetMapping("/settings")
    public String settings() {
        return "settings";
    }

    @GetMapping("/likes")
    public String likes() {
        return "likes";
    }

    @GetMapping("/admin")
    public String admin() {
        return "admin";
    }

    @GetMapping("/forgot-password")
    public String forgotPassword(Model model) {
        model.addAttribute("mode", "forgot");
        return "recovery";
    }

    @GetMapping("/reset-password")
    public String resetPassword(@org.springframework.web.bind.annotation.RequestParam(required = false) String token,
                                Model model) {
        model.addAttribute("mode", "reset");
        model.addAttribute("token", token);
        return "recovery";
    }

    @GetMapping("/verify-email")
    public String verifyEmail(@org.springframework.web.bind.annotation.RequestParam(required = false) String token,
                              Model model) {
        model.addAttribute("mode", "verify");
        model.addAttribute("token", token);
        return "recovery";
    }
}
