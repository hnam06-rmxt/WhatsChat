package com.example.chat.controller;

import com.example.chat.service.CallService;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/conversations/{id}/calls")
public class CallController {
    private final CallService calls;

    public CallController(CallService calls) { this.calls = calls; }

    @PostMapping
    public CallService.Session join(Authentication actor, @PathVariable long id,
                                    @RequestParam(required = false) UUID callId) {
        return calls.join(id, uid(actor), callId);
    }

    @PutMapping("/{callId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void keepAlive(Authentication actor, @PathVariable long id, @PathVariable UUID callId) {
        calls.keepAlive(id, uid(actor), callId);
    }

    @PostMapping("/{callId}/signal")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void signal(Authentication actor, @PathVariable long id, @PathVariable UUID callId,
                       @Valid @RequestBody Signal signal) {
        calls.signal(id, uid(actor), callId, signal.peer(), signal.type(), signal.data());
    }

    @PostMapping("/{callId}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void decline(Authentication actor, @PathVariable long id, @PathVariable UUID callId) {
        calls.decline(id, uid(actor), callId);
    }

    @DeleteMapping("/{callId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(Authentication actor, @PathVariable long id, @PathVariable UUID callId) {
        calls.leave(id, uid(actor), callId);
    }

    private static long uid(Authentication auth) { return (Long) auth.getPrincipal(); }

    public record Signal(@NotNull Long peer, @NotNull String type, @NotNull JsonNode data) {}
}
