package com.example.chat.service;

import com.example.chat.dto.Dtos.MessageDto;
import com.example.chat.dto.Dtos.MessageAction;
import com.example.chat.dto.Dtos.ReactionDto;
import com.example.chat.dto.Dtos.ReactionKind;
import com.example.chat.entity.Conversation;
import com.example.chat.entity.ConversationMember;
import com.example.chat.entity.Message;
import com.example.chat.repository.ConversationMemberRepository;
import com.example.chat.repository.ConversationRepository;
import com.example.chat.repository.MessageRepository;
import com.example.chat.repository.UserRepository;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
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
    private final ContactService contacts;
    private final NamedParameterJdbcTemplate namedJdbc;

    public MessageService(MessageRepository messages, ConversationRepository conversations,
                          ConversationMemberRepository members, UserRepository users,
                          SimpMessagingTemplate broker, ApplicationEventPublisher events,
                          ConversationNotifications notifications, JdbcTemplate jdbc, ContactService contacts,
                          NamedParameterJdbcTemplate namedJdbc) {
        this.messages = messages;
        this.conversations = conversations;
        this.members = members;
        this.users = users;
        this.broker = broker;
        this.events = events;
        this.notifications = notifications;
        this.jdbc = jdbc;
        this.contacts = contacts;
        this.namedJdbc = namedJdbc;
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
        requireFriendsForDirect(conversation, userId);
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
        sender.setChatHidden(false);
        sender.setLastReadMessageId(saved.getId());
        sender.setLastDeliveredMessageId(saved.getId());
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
        ConversationMember viewer = requireMember(conversationId, userId);
        int size = Math.min(Math.max(limit, 1), 100);
        var page = messages.page(conversationId, userId, viewer.getClearedThroughMessageId(),
                beforeId == null ? Long.MAX_VALUE : beforeId, size);
        if (page.isEmpty()) return List.of();
        var reactions = reactions(page.stream().map(Message::getId).toList(), userId);
        return page.stream().map(message -> toDto(message, reactions.getOrDefault(message.getId(), List.of()))).toList();
    }

    @Transactional(readOnly = true)
    public MessageDto get(Long userId, Long conversationId, Long messageId) {
        var message = visibleMessage(requireMember(conversationId, userId), messageId);
        return withReactions(message, userId);
    }

    public enum BrowseKind { SEARCH, IMAGES, FILES, LINKS }

    @Transactional(readOnly = true)
    public List<MessageDto> browse(Long userId, Long conversationId, Long beforeId, int limit,
                                   BrowseKind kind, String query) {
        ConversationMember viewer = requireMember(conversationId, userId);
        if (kind == BrowseKind.SEARCH && (query.isBlank() || query.length() > 200)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhập nội dung tìm kiếm từ 1 đến 200 ký tự");
        }
        return messages.browse(conversationId, userId, viewer.getClearedThroughMessageId(),
                beforeId == null ? Long.MAX_VALUE : beforeId, kind.name(),
                query.strip(), Math.min(Math.max(limit, 1), 50)).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public Attachment attachment(Long userId, Long conversationId, Long messageId) {
        Message message = visibleMessage(requireMember(conversationId, userId), messageId);
        if (message.getFileName() == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tệp");
        return jdbc.query("SELECT content FROM message_files WHERE message_id = ?",
                        (rs, row) -> rs.getBytes(1), messageId)
                .stream().findFirst().map(bytes -> new Attachment(message.getFileName(), bytes))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tệp"));
    }

    @Transactional
    public void markDelivered(Long userId, Long conversationId, Long messageId) {
        lockConversation(conversationId);
        ConversationMember member = requireMember(conversationId, userId);
        requireMessage(conversationId, messageId);
        if (member.getLastDeliveredMessageId() == null || messageId > member.getLastDeliveredMessageId()) {
            member.setLastDeliveredMessageId(messageId);
            notifications.changed(conversationId, notifications.memberIds(conversationId).stream()
                    .filter(id -> !id.equals(userId)).toList());
        }
    }

    @Transactional
    public void markRead(Long userId, Long conversationId, Long messageId) {
        lockConversation(conversationId);
        ConversationMember member = requireMember(conversationId, userId);
        requireMessage(conversationId, messageId);
        if (member.getLastReadMessageId() == null || messageId > member.getLastReadMessageId()) {
            member.setLastReadMessageId(messageId);
            if (member.getLastDeliveredMessageId() == null || messageId > member.getLastDeliveredMessageId()) {
                member.setLastDeliveredMessageId(messageId);
            }
            notifications.changed(conversationId);
        }
    }

    @Transactional
    public void pin(Long userId, Long conversationId, Long messageId) {
        Conversation conversation = lockConversation(conversationId);
        var viewer = requireMember(conversationId, userId);
        if (messageId != null) requireNotRecalled(visibleMessage(viewer, messageId));
        if (!java.util.Objects.equals(conversation.getPinnedMessageId(), messageId)) {
            conversation.setPinnedMessageId(messageId);
            notifications.changed(conversationId);
        }
    }

    @Transactional
    public void hide(Long userId, Long conversationId, Long messageId) {
        lockConversation(conversationId);
        var viewer = requireMember(conversationId, userId);
        requireMessage(conversationId, messageId);
        if (messageId <= viewer.getClearedThroughMessageId()) return;
        int inserted = jdbc.update("""
                INSERT INTO hidden_messages (user_id, message_id) VALUES (?, ?) ON CONFLICT DO NOTHING
                """, userId, messageId);
        if (inserted != 0) notifications.messageChanged(conversationId, messageId, MessageAction.HIDE, List.of(userId));
    }

    @Transactional
    public MessageDto recall(Long userId, Long conversationId, Long messageId) {
        Conversation conversation = lockConversation(conversationId);
        var viewer = requireMember(conversationId, userId);
        Message message = visibleMessage(viewer, messageId);
        if (!userId.equals(message.getSenderId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ người gửi mới có thể thu hồi tin nhắn");
        }
        if (message.getRecalledAt() == null) {
            message.recall(Instant.now());
            jdbc.update("DELETE FROM message_files WHERE message_id = ?", messageId);
            jdbc.update("DELETE FROM message_reactions WHERE message_id = ?", messageId);
            if (messageId.equals(conversation.getPinnedMessageId())) conversation.setPinnedMessageId(null);
            notifications.messageChanged(conversationId, messageId, MessageAction.RECALL, notifications.memberIds(conversationId));
        }
        return toDto(message);
    }

    @Transactional
    public MessageDto react(Long userId, Long conversationId, Long messageId, ReactionKind emoji) {
        var conversation = lockConversation(conversationId);
        Message message = visibleMessage(requireMember(conversationId, userId), messageId);
        requireNotRecalled(message);
        requireFriendsForDirect(conversation, userId);
        int changed = emoji == null
                ? jdbc.update("DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?", messageId, userId)
                : jdbc.update("""
                    INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)
                    ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji
                    WHERE message_reactions.emoji <> EXCLUDED.emoji
                    """, messageId, userId, emoji.name());
        if (changed != 0) {
            message.recordEdit();
            notifications.messageChanged(conversationId, messageId, MessageAction.REACTION, notifications.memberIds(conversationId));
        }
        return withReactions(message, userId);
    }

    private void requireFriendsForDirect(Conversation conversation, Long userId) {
        if (conversation.getType() != Conversation.Type.DIRECT) return;
        Long peer = members.findByConversationId(conversation.getId()).stream().map(ConversationMember::getUserId)
                .filter(id -> !id.equals(userId)).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Cuộc trò chuyện không còn hoạt động"));
        contacts.lockPair(userId, peer);
        contacts.requireFriends(userId, peer);
    }

    private Message visibleMessage(ConversationMember viewer, Long messageId) {
        return messages.visible(viewer.getConversationId(), viewer.getUserId(), viewer.getClearedThroughMessageId(), messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tin nhắn"));
    }

    private static void requireNotRecalled(Message message) {
        if (message.getRecalledAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tin nhắn đã được thu hồi");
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
        return toDto(message, List.of());
    }

    private MessageDto withReactions(Message message, Long viewer) {
        return toDto(message, reactions(List.of(message.getId()), viewer).getOrDefault(message.getId(), List.of()));
    }

    private Map<Long, List<ReactionDto>> reactions(List<Long> ids, Long viewer) {
        return namedJdbc.query("""
                SELECT message_id, emoji, count(*) AS total, bool_or(user_id = :viewer) AS mine
                FROM message_reactions WHERE message_id IN (:ids)
                GROUP BY message_id, emoji ORDER BY emoji
                """, Map.of("ids", ids, "viewer", viewer), (rs, row) -> new ReactionRow(rs.getLong("message_id"),
                new ReactionDto(ReactionKind.valueOf(rs.getString("emoji")), rs.getLong("total"), rs.getBoolean("mine"))))
                .stream().collect(Collectors.groupingBy(ReactionRow::messageId,
                        Collectors.mapping(ReactionRow::reaction, Collectors.toList())));
    }

    private MessageDto toDto(Message message, List<ReactionDto> reactions) {
        String name = users.findById(message.getSenderId()).map(user -> user.getDisplayName()).orElse("?");
        return new MessageDto(message.getId(), message.getConversationId(), message.getSenderId(), name,
                message.getContent(), message.getCreatedAt(), message.getFileName(), message.getFileSize(),
                message.getRecalledAt(), message.getEditVersion(), reactions);
    }

    public record Attachment(String filename, byte[] bytes) {}
    private record ReactionRow(Long messageId, ReactionDto reaction) {}
}
