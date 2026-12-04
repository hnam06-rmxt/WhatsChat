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

    @GetMapping("/{id}/state")
    public ConversationState state(Authentication actor, @PathVariable Long id) {
        return conversations.state(uid(actor), id);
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
}
