package com.example.chat.service;

import com.example.chat.dto.Dtos.MemberRequestDto;
import com.example.chat.entity.Conversation;
import com.example.chat.entity.ConversationMember;
import com.example.chat.entity.ConversationMember.Role;
import com.example.chat.entity.User;
import com.example.chat.repository.ConversationMemberRepository;
import com.example.chat.repository.ConversationRepository;
import com.example.chat.repository.UserRepository;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GroupService {
    private final ConversationRepository conversations;
    private final ConversationMemberRepository members;
    private final UserRepository users;
    private final ConversationNotifications notifications;
    private final JdbcTemplate jdbc;

    public GroupService(ConversationRepository conversations, ConversationMemberRepository members,
                        UserRepository users, ConversationNotifications notifications, JdbcTemplate jdbc) {
        this.conversations = conversations;
        this.members = members;
        this.users = users;
        this.notifications = notifications;
        this.jdbc = jdbc;
    }

    @Transactional
    public void rename(Long id, Long actorId, String name) {
        Conversation group = requireLockedGroup(id);
        requireManager(id, actorId);
        String trimmed = name.strip();
        if (!Objects.equals(group.getName(), trimmed)) {
            group.setName(trimmed);
            notifications.changed(id);
        }
    }

    @Transactional
    public void add(Long id, Long actorId, Long userId) {
        requireManager(lockGroup(id), actorId);
        ensureCanAdd(id, userId);
        addMember(id, userId);
    }

    @Transactional
    public void request(Long id, Long actorId, Long userId) {
        requireMember(lockGroup(id), actorId);
        ensureCanAdd(id, userId);
        int inserted = jdbc.update("""
                INSERT INTO group_member_requests (conversation_id, user_id, requested_by)
                VALUES (?, ?, ?) ON CONFLICT (conversation_id, user_id) DO NOTHING
                """, id, userId, actorId);
        if (inserted == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Đã có yêu cầu đang chờ duyệt");
        notifications.changed(id);
    }

    @Transactional
    public void review(Long id, Long actorId, Long userId, boolean approve) {
        requireManager(lockGroup(id), actorId);
        if (deleteRequest(id, userId) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy yêu cầu đang chờ");
        }
        if (approve) {
            ensureCanAdd(id, userId);
            addMember(id, userId);
        } else {
            notifications.changed(id);
        }
    }

    @Transactional
    public void remove(Long id, Long actorId, Long userId) {
        Role actor = requireManager(lockGroup(id), actorId).getRole();
        ConversationMember target = requireMember(id, userId);
        if (target.getRole() == Role.OWNER || (target.getRole() == Role.ADMIN && actor != Role.OWNER)) {
            throw forbidden();
        }
        removeMember(id, target);
    }

    @Transactional
    public void leave(Long id, Long actorId) {
        ConversationMember member = requireMember(lockGroup(id), actorId);
        if (member.getRole() == Role.OWNER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chủ nhóm có thể xóa nhóm trong phần quản lý");
        }
        removeMember(id, member);
    }

    private void removeMember(Long id, ConversationMember target) {
        members.delete(target);
        Long userId = target.getUserId();
        jdbc.update("DELETE FROM group_member_requests WHERE conversation_id = ? AND requested_by = ?", id, userId);
        notifications.changed(id);
        notifications.closed(id, List.of(userId));
    }

    @Transactional
    public void changeRole(Long id, Long actorId, Long userId, Role role) {
        requireOwner(lockGroup(id), actorId);
        ConversationMember target = requireMember(id, userId);
        if (role == Role.OWNER || target.getRole() == Role.OWNER) throw forbidden();
        target.setRole(role);
        notifications.changed(id);
    }

    @Transactional
    public void delete(Long id, Long actorId) {
        requireOwner(lockGroup(id), actorId);
        List<Long> recipients = notifications.memberIds(id);
        conversations.deleteById(id);
        notifications.closed(id, recipients);
    }

    List<MemberRequestDto> requests(Long id, Long viewerId, boolean canManage) {
        List<PendingMember> pending = jdbc.query("""
                SELECT user_id, requested_by FROM group_member_requests
                WHERE conversation_id = ? AND (? OR requested_by = ?) ORDER BY user_id
                """, (rs, row) -> new PendingMember(rs.getLong(1), rs.getLong(2)), id, canManage, viewerId);
        var candidates = users.findAllById(pending.stream().map(PendingMember::userId).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        return pending.stream()
                .map(item -> new MemberRequestDto(AuthService.toDto(candidates.get(item.userId())), item.requestedBy()))
                .toList();
    }

    private Long lockGroup(Long id) {
        return requireLockedGroup(id).getId();
    }

    private Conversation requireLockedGroup(Long id) {
        return conversations.findLockedById(id).filter(conversation -> conversation.getType() == Conversation.Type.GROUP)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy nhóm"));
    }

    private ConversationMember requireMember(Long id, Long userId) {
        return members.findByConversationIdAndUserId(id, userId).orElseThrow(GroupService::forbidden);
    }

    private ConversationMember requireManager(Long id, Long userId) {
        ConversationMember member = requireMember(id, userId);
        if (!member.getRole().canManage()) throw forbidden();
        return member;
    }

    private void requireOwner(Long id, Long userId) {
        if (requireMember(id, userId).getRole() != Role.OWNER) throw forbidden();
    }

    private void ensureCanAdd(Long id, Long userId) {
        if (!users.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng");
        }
        if (members.existsByConversationIdAndUserId(id, userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Người dùng đã tham gia nhóm");
        }
    }

    private void addMember(Long id, Long userId) {
        members.save(new ConversationMember(id, userId));
        deleteRequest(id, userId);
        notifications.changed(id);
    }

    private int deleteRequest(Long id, Long userId) {
        return jdbc.update("DELETE FROM group_member_requests WHERE conversation_id = ? AND user_id = ?", id, userId);
    }

    private static ResponseStatusException forbidden() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền thực hiện thao tác này");
    }

    private record PendingMember(Long userId, Long requestedBy) {}
}
