package com.example.chat.service;

import com.example.chat.dto.Dtos.MessageDto;
import com.example.chat.entity.Conversation;
import com.example.chat.entity.ConversationMember;
import com.example.chat.entity.Message;
import com.example.chat.repository.ConversationMemberRepository;
import com.example.chat.repository.ConversationRepository;
import com.example.chat.repository.MessageRepository;
import com.example.chat.repository.UserRepository;
import java.io.IOException;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MessageService {
    private final MessageRepository messages;
    private final ConversationRepository conversations;
    private final ConversationMemberRepository members;
    private final UserRepository users;
    private final SimpMessagingTemplate broker;
    private final ApplicationEventPublisher events;
    private final ConversationNotifications notifications;
    private final JdbcTemplate jdbc;

    public MessageService(MessageRepository messages, ConversationRepository conversations,
                          ConversationMemberRepository members, UserRepository users,
                          SimpMessagingTemplate broker, ApplicationEventPublisher events,
                          ConversationNotifications notifications, JdbcTemplate jdbc) {
        this.messages = messages;
        this.conversations = conversations;
        this.members = members;
        this.users = users;
        this.broker = broker;
        this.events = events;
        this.notifications = notifications;
        this.jdbc = jdbc;
    }

    @Transactional
    public MessageDto send(Long userId, Long conversationId, String content) {
        if (content.isBlank() || content.length() > 5000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tin nhắn phải dài từ 1 đến 5000 ký tự");
        }
        return save(userId, conversationId, content, null, null);
    }

    @Transactional
    public MessageDto sendFile(Long userId, Long conversationId, String content, MultipartFile file) {
        if (content.length() > 5000 || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hãy chọn tệp và nhập tối đa 5000 ký tự");
        }
        if (file.getSize() > 10 * 1024 * 1024) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Tệp đính kèm tối đa 10 MB");
        }
        try {
            assertMember(conversationId, userId);
            return save(userId, conversationId, content, safeFilename(file.getOriginalFilename()), file.getBytes());
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không đọc được tệp đính kèm");
        }
    }

    private MessageDto save(Long userId, Long conversationId, String content, String fileName, byte[] bytes) {
        Conversation conversation = lockConversation(conversationId);
        ConversationMember sender = requireMember(conversationId, userId);
        Message message = new Message();
        message.setConversationId(conversationId);
        message.setSenderId(userId);
        message.setContent(content.trim());
        if (bytes != null) message.setFile(fileName, bytes.length);

        Message saved = messages.save(message);
        if (bytes != null) {
            jdbc.update("INSERT INTO message_files (message_id, content) VALUES (?, ?)", saved.getId(), bytes);
        }
        conversation.setLastMessageId(saved.getId());
        sender.setLastReadMessageId(saved.getId());
        MessageDto dto = toDto(saved);
        events.publishEvent(dto);
        notifications.changed(conversationId);
        return dto;
    }

    private static String safeFilename(String original) {
        if (original == null) return "tep-dinh-kem";
        String path = original.replace('\\', '/');
        String name = path.substring(path.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}]", "").strip();
        if (name.isBlank() || name.equals(".") || name.equals("..")) return "tep-dinh-kem";
        int length = name.codePointCount(0, name.length());
        return name.substring(0, name.offsetByCodePoints(0, Math.min(length, 255)));
    }

    @TransactionalEventListener
    public void broadcast(MessageDto message) {
        broker.convertAndSend("/topic/conversations." + message.conversationId(), message);
    }

    @Transactional(readOnly = true)
    public List<MessageDto> history(Long userId, Long conversationId, Long beforeId, int limit) {
        assertMember(conversationId, userId);
        int size = Math.min(Math.max(limit, 1), 100);
        return messages.page(conversationId, beforeId, PageRequest.of(0, size)).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public Attachment attachment(Long userId, Long conversationId, Long messageId) {
        assertMember(conversationId, userId);
        Message message = requireMessage(conversationId, messageId);
        return jdbc.query("SELECT content FROM message_files WHERE message_id = ?",
                        (rs, row) -> rs.getBytes(1), messageId)
                .stream().findFirst().map(bytes -> new Attachment(message.getFileName(), bytes))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tệp"));
    }

    @Transactional
    public void markRead(Long userId, Long conversationId, Long messageId) {
        lockConversation(conversationId);
        ConversationMember member = requireMember(conversationId, userId);
        requireMessage(conversationId, messageId);
        if (member.getLastReadMessageId() == null || messageId > member.getLastReadMessageId()) {
            member.setLastReadMessageId(messageId);
            notifications.changed(conversationId);
        }
    }

    @Transactional
    public void pin(Long userId, Long conversationId, Long messageId) {
        Conversation conversation = lockConversation(conversationId);
        assertMember(conversationId, userId);
        if (messageId != null) requireMessage(conversationId, messageId);
        if (!java.util.Objects.equals(conversation.getPinnedMessageId(), messageId)) {
            conversation.setPinnedMessageId(messageId);
            notifications.changed(conversationId);
        }
    }

    private Message requireMessage(Long conversationId, Long messageId) {
        return messages.findByIdAndConversationId(messageId, conversationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tin nhắn"));
    }

    private Conversation lockConversation(Long conversationId) {
        return conversations.findLockedById(conversationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy hội thoại"));
    }

    public void assertMember(Long conversationId, Long userId) {
        if (!members.existsByConversationIdAndUserId(conversationId, userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không tham gia cuộc trò chuyện này");
        }
    }

    private ConversationMember requireMember(Long conversationId, Long userId) {
        return members.findByConversationIdAndUserId(conversationId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không tham gia cuộc trò chuyện này"));
    }

    MessageDto toDto(Message message) {
        String name = users.findById(message.getSenderId()).map(user -> user.getDisplayName()).orElse("?");
        return new MessageDto(message.getId(), message.getConversationId(), message.getSenderId(), name,
                message.getContent(), message.getCreatedAt(), message.getFileName(), message.getFileSize());
    }

    public record Attachment(String filename, byte[] bytes) {}
}
