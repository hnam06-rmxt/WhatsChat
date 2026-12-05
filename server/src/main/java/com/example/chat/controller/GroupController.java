package com.example.chat.controller;

import com.example.chat.dto.Dtos.DirectRequest;
import com.example.chat.dto.Dtos.GroupNameRequest;
import com.example.chat.dto.Dtos.ReviewMemberRequest;
import com.example.chat.dto.Dtos.RoleRequest;
import com.example.chat.service.GroupService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/conversations/{id}")
public class GroupController {
    private final GroupService groups;

    public GroupController(GroupService groups) { this.groups = groups; }

    @PutMapping("/name")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void rename(Authentication actor, @PathVariable Long id, @Valid @RequestBody GroupNameRequest request) {
        groups.rename(id, uid(actor), request.name());
    }

    @PostMapping("/members")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void add(Authentication actor, @PathVariable Long id, @Valid @RequestBody DirectRequest request) {
        groups.add(id, uid(actor), request.userId());
    }

    @PostMapping("/member-requests")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void request(Authentication actor, @PathVariable Long id, @Valid @RequestBody DirectRequest request) {
        groups.request(id, uid(actor), request.userId());
    }

    @PostMapping("/member-requests/{userId}/review")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void review(Authentication actor, @PathVariable Long id, @PathVariable Long userId,
                       @Valid @RequestBody ReviewMemberRequest request) {
        groups.review(id, uid(actor), userId, request.approve());
    }

    @DeleteMapping("/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(Authentication actor, @PathVariable Long id, @PathVariable Long userId) {
        groups.remove(id, uid(actor), userId);
    }

    @DeleteMapping("/membership")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(Authentication actor, @PathVariable Long id) { groups.leave(id, uid(actor)); }

    @PutMapping("/members/{userId}/role")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeRole(Authentication actor, @PathVariable Long id, @PathVariable Long userId,
                           @Valid @RequestBody RoleRequest request) {
        groups.changeRole(id, uid(actor), userId, request.role());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(Authentication actor, @PathVariable Long id) {
        groups.delete(id, uid(actor));
    }

    private static Long uid(Authentication actor) { return (Long) actor.getPrincipal(); }
}
