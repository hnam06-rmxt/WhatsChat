package com.example.chat.service;

import com.example.chat.dto.Dtos.*;
import com.example.chat.entity.Conversation;
import com.example.chat.entity.ConversationMember;
import com.example.chat.entity.ConversationMember.Role;
import com.example.chat.entity.User;
import com.example.chat.repository.ConversationMemberRepository;
import com.example.chat.repository.ConversationRepository;
import com.example.chat.repository.MessageRepository;
import com.example.chat.repository.UserRepository;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ConversationService {
    private final ConversationRepository conversations;
    private final ConversationMemberRepository members;
    private final MessageRepository messages;
    private final UserRepository users;
    private final MessageService messageService;
    private final GroupService groups;
    private final ConversationNotifications notifications;

    public ConversationService(ConversationRepository conversations, ConversationMemberRepository members,
                               MessageRepository messages, UserRepository users, MessageService messageService,
                               GroupService groups, ConversationNotifications notifications) {
        this.conversations = conversations;
        this.members = members;
        this.messages = messages;
        this.users = users;
        this.messageService = messageService;
        this.groups = groups;
        this.notifications = notifications;
    }

    @Transactional
    public ConversationDto openDirect(Long me, Long other) {
        if (me.equals(other)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không thể chat với chính mình");
        }
        // Both participants acquire the same lock before finding or creating their direct chat.
        users.findLockedById(Math.min(me, other)).orElseThrow(ConversationService::userNotFound);
        if (!users.existsById(other)) throw userNotFound();
        Long id = conversations.findDirectId(me, other).orElseGet(() -> {
            Conversation conversation = new Conversation();
            conversation.setType(Conversation.Type.DIRECT);
            conversation = conversations.save(conversation);
            members.save(new ConversationMember(conversation.getId(), me));
            members.save(new ConversationMember(conversation.getId(), other));
            notifications.changed(conversation.getId());
            return conversation.getId();
        });
        return toDto(conversations.findById(id).orElseThrow(), me);
    }

    @Transactional
    public ConversationDto createGroup(Long me, GroupRequest request) {
        var ids = new LinkedHashSet<>(request.memberIds());
        ids.add(me);
        if (ids.size() < 3) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhóm cần ít nhất 3 người, kể cả bạn");
        }
        if (users.findAllById(ids).size() != ids.size()) throw userNotFound();

        Conversation conversation = new Conversation();
        conversation.setType(Conversation.Type.GROUP);
        conversation.setName(request.name().trim());
        conversation = conversations.save(conversation);
        for (Long userId : ids) {
            ConversationMember member = new ConversationMember(conversation.getId(), userId);
            if (userId.equals(me)) member.setRole(Role.OWNER);
            members.save(member);
        }
        notifications.changed(conversation.getId());
        return toDto(conversation, me);
    }

    @Transactional(readOnly = true)
    public List<ConversationDto> list(Long me) {
        return conversations.findByMember(me).stream().map(conversation -> toDto(conversation, me)).toList();
    }

    @Transactional(readOnly = true)
    public ConversationState state(Long me, Long conversationId) {
        ConversationMember viewer = members.findByConversationIdAndUserId(conversationId, me)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không tham gia cuộc trò chuyện này"));
        Conversation conversation = conversations.findById(conversationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy hội thoại"));
        var participants = members.findByConversationId(conversationId);
        var accounts = users.findAllById(participants.stream().map(ConversationMember::getUserId).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        var details = participants.stream().sorted(Comparator.comparing(ConversationMember::getRole)
                        .thenComparing(member -> accounts.get(member.getUserId()).getUsername()))
                .map(member -> new MemberDto(AuthService.toDto(accounts.get(member.getUserId())),
                        member.getRole(), member.getLastReadMessageId()))
                .toList();
        MessageDto pinned = conversation.getPinnedMessageId() == null ? null
                : messages.findById(conversation.getPinnedMessageId()).map(messageService::toDto).orElse(null);
        var requests = conversation.getType() == Conversation.Type.GROUP
                ? groups.requests(conversationId, me, viewer.getRole().canManage())
                : List.<MemberRequestDto>of();
        return new ConversationState(details, pinned, requests);
    }

    private ConversationDto toDto(Conversation conversation, Long me) {
        String name = conversation.getName();
        Long peerId = null;
        if (conversation.getType() == Conversation.Type.DIRECT) {
            var peer = members.findByConversationId(conversation.getId()).stream()
                    .map(ConversationMember::getUserId).filter(id -> !id.equals(me)).findFirst()
                    .flatMap(users::findById);
            name = peer.map(User::getDisplayName).orElse("?");
            peerId = peer.map(User::getId).orElse(null);
        }
        MessageDto last = conversation.getLastMessageId() == null ? null
                : messages.findById(conversation.getLastMessageId()).map(messageService::toDto).orElse(null);
        long lastRead = members.findByConversationIdAndUserId(conversation.getId(), me)
                .map(ConversationMember::getLastReadMessageId).orElse(0L);
        long unread = messages.countUnread(conversation.getId(), me, lastRead);
        return new ConversationDto(conversation.getId(), conversation.getType().name(), name, last, unread, peerId);
    }

    private static ResponseStatusException userNotFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng");
    }
}
