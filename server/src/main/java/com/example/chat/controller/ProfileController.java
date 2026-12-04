package com.example.chat.controller;

import com.example.chat.dto.Dtos.PresenceDto;
import com.example.chat.dto.Dtos.ProfilePasswordRequest;
import com.example.chat.dto.Dtos.UserDto;
import com.example.chat.service.AuthService;
import com.example.chat.service.PresenceService;
import com.example.chat.service.ProfileService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/users")
public class ProfileController {
    private final ProfileService profiles;
    private final AuthService auth;
    private final PresenceService presence;

    public ProfileController(ProfileService profiles, AuthService auth, PresenceService presence) {
        this.profiles = profiles;
        this.auth = auth;
        this.presence = presence;
    }

    @GetMapping
    public List<UserDto> list(@RequestParam(defaultValue = "") String q,
                              @RequestParam(defaultValue = "0") int page,
                              @RequestParam(defaultValue = "20") int limit) {
        return profiles.list(q.trim(), page, limit);
    }

    @GetMapping("/presence")
    public PresenceDto presence() { return presence.snapshot(); }

    @GetMapping("/me")
    public UserDto me(Authentication auth) { return profiles.me((Long) auth.getPrincipal()); }

    @PutMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public UserDto updateAvatar(Authentication auth, @RequestParam("file") MultipartFile file) {
        return profiles.updateAvatar((Long) auth.getPrincipal(), file);
    }

    @GetMapping(value = "/{id}/avatar", produces = MediaType.IMAGE_PNG_VALUE)
    public byte[] avatar(@PathVariable Long id) { return profiles.avatar(id); }

    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(Authentication authentication, @Valid @RequestBody ProfilePasswordRequest request) {
        auth.changeProfilePassword((Long) authentication.getPrincipal(), request);
    }
}
