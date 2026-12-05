package com.example.chat.controller;

import com.example.chat.dto.Dtos.*;
import com.example.chat.service.ConversationService;
import com.example.chat.service.MessageService;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/conversations")
public class ConversationController {
    private final ConversationService conversations;
    private final MessageService messages;

    public ConversationController(ConversationService conversations, MessageService messages) {
        this.conversations = conversations; this.messages = messages;
    }

    private static Long uid(Authentication a) { return (Long) a.getPrincipal(); }

    @GetMapping
    public List<ConversationDto> list(Authentication a) { return conversations.list(uid(a)); }

    @PostMapping("/direct")
    public ConversationDto direct(Authentication a, @Valid @RequestBody DirectRequest r) {
        return conversations.openDirect(uid(a), r.userId());
    }

    @PostMapping("/group")
    public ConversationDto group(Authentication a, @Valid @RequestBody GroupRequest r) {
        return conversations.createGroup(uid(a), r);
    }

    /** Lich su, moi nhat truoc. Trang tiep theo: truyen beforeId = id nho nhat da nhan. */
    @GetMapping("/{id}/messages")
    public List<MessageDto> history(Authentication a, @PathVariable Long id,
                                    @RequestParam(required = false) Long beforeId,
                                    @RequestParam(defaultValue = "30") int limit) {
        return messages.history(uid(a), id, beforeId, limit);
    }

    @PostMapping("/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageDto send(Authentication a, @PathVariable Long id, @Valid @RequestBody SendRequest r) {
        return messages.send(uid(a), id, r.content());
    }

    @GetMapping("/{id}/messages/{messageId}")
    public MessageDto message(Authentication actor, @PathVariable Long id, @PathVariable Long messageId) {
        return messages.get(uid(actor), id, messageId);
    }

    @DeleteMapping("/{id}/messages/{messageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void hide(Authentication actor, @PathVariable Long id, @PathVariable Long messageId) {
        messages.hide(uid(actor), id, messageId);
    }

    @PutMapping("/{id}/messages/{messageId}/recall")
    public MessageDto recall(Authentication actor, @PathVariable Long id, @PathVariable Long messageId) {
        return messages.recall(uid(actor), id, messageId);
    }

    @PutMapping("/{id}/messages/{messageId}/reaction")
    public MessageDto react(Authentication actor, @PathVariable Long id, @PathVariable Long messageId,
                            @Valid @RequestBody ReactionRequest request) {
        return messages.react(uid(actor), id, messageId, request.emoji());
    }

    @DeleteMapping("/{id}/messages/{messageId}/reaction")
    public MessageDto removeReaction(Authentication actor, @PathVariable Long id, @PathVariable Long messageId) {
        return messages.react(uid(actor), id, messageId, null);
    }

    @GetMapping("/{id}/state")
    public ConversationState state(Authentication actor, @PathVariable Long id) {
        return conversations.state(uid(actor), id);
    }

    @PutMapping("/{id}/nickname")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void nickname(Authentication actor, @PathVariable Long id, @Valid @RequestBody NicknameRequest request) {
        conversations.updatePeerNickname(uid(actor), id, request.nickname());
    }

    @PutMapping("/{id}/mute")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void mute(Authentication actor, @PathVariable Long id, @Valid @RequestBody MuteRequest request) {
        conversations.updateMute(uid(actor), id, request.muted());
    }

    @PutMapping("/{id}/chat-pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pinChat(Authentication actor, @PathVariable Long id, @Valid @RequestBody ChatPinRequest request) {
        conversations.setChatPinned(uid(actor), id, request.pinned());
    }

    @DeleteMapping("/{id}/history")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearHistory(Authentication actor, @PathVariable Long id) {
        conversations.clearChat(uid(actor), id);
    }

    @PutMapping("/{id}/visibility")
    public ConversationDto reopen(Authentication actor, @PathVariable Long id) {
        return conversations.reopenChat(uid(actor), id);
    }

    @GetMapping("/{id}/browse")
    public List<MessageDto> browse(Authentication actor, @PathVariable Long id,
                                    @RequestParam MessageService.BrowseKind kind,
                                    @RequestParam(defaultValue = "") String q,
                                    @RequestParam(required = false) Long beforeId,
                                    @RequestParam(defaultValue = "15") int limit) {
        return messages.browse(uid(actor), id, beforeId, limit, kind, q);
    }

    @PostMapping(value = "/{id}/messages/attachment", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public MessageDto attach(Authentication actor, @PathVariable Long id, @RequestParam MultipartFile file,
                             @RequestParam(defaultValue = "") String content) {
        return messages.sendFile(uid(actor), id, content, file);
    }

    @GetMapping("/{id}/messages/{messageId}/attachment")
    public ResponseEntity<byte[]> attachment(Authentication actor, @PathVariable Long id,
                                              @PathVariable Long messageId) {
        var attachment = messages.attachment(uid(actor), id, messageId);
        String disposition = ContentDisposition.attachment()
                .filename(attachment.filename(), StandardCharsets.UTF_8).build().toString();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header("Content-Disposition", disposition).body(attachment.bytes());
    }

    @PutMapping("/{id}/pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pin(Authentication actor, @PathVariable Long id, @Valid @RequestBody PinRequest request) {
        messages.pin(uid(actor), id, request.messageId());
    }

    @DeleteMapping("/{id}/pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unpin(Authentication actor, @PathVariable Long id) {
        messages.pin(uid(actor), id, null);
    }

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(Authentication a, @PathVariable Long id, @Valid @RequestBody ReadRequest r) {
        messages.markRead(uid(a), id, r.messageId());
    }

    @PostMapping("/{id}/delivered")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delivered(Authentication a, @PathVariable Long id, @Valid @RequestBody ReadRequest r) {
        messages.markDelivered(uid(a), id, r.messageId());
    }
}
