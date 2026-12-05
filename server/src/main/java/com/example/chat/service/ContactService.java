package com.example.chat.service;

import com.example.chat.dto.Dtos.ContactDto;
import com.example.chat.entity.User;
import com.example.chat.repository.UserRepository;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ContactService {
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final ConversationNotifications notifications;

    public ContactService(JdbcTemplate jdbc, UserRepository users, ConversationNotifications notifications) {
        this.jdbc = jdbc;
        this.users = users;
        this.notifications = notifications;
    }

    @Transactional(readOnly = true)
    public List<ContactDto> list(long me) {
        var contacts = jdbc.query("""
                SELECT CASE WHEN user_low = ? THEN user_high ELSE user_low END AS peer,
                       CASE WHEN accepted THEN 'FRIEND' WHEN requested_by = ? THEN 'OUTGOING' ELSE 'INCOMING' END AS status
                FROM friendships WHERE user_low = ? OR user_high = ?
                UNION ALL SELECT blocked_id, 'BLOCKED' FROM user_blocks WHERE blocker_id = ?
                """, (rs, row) -> new Contact(rs.getLong("peer"), rs.getString("status")), me, me, me, me, me);
        Map<Long, User> accounts = users.findAllById(contacts.stream().map(Contact::peer).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        return contacts.stream().filter(contact -> accounts.containsKey(contact.peer()))
                .map(contact -> new ContactDto(AuthService.toDto(accounts.get(contact.peer())), contact.status()))
                .sorted((a, b) -> a.user().displayName().compareToIgnoreCase(b.user().displayName())).toList();
    }

    @Transactional(readOnly = true)
    public ContactDto find(long me, String identifier) {
        String normalized = identifier.strip().toLowerCase(Locale.ROOT);
        User peer = (normalized.contains("@") ? users.findByEmail(normalized) : users.findByUsername(normalized))
                .filter(user -> user.getId() != me)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản"));
        return new ContactDto(AuthService.toDto(peer), status(me, peer.getId()));
    }

    public String status(long me, long peer) {
        return jdbc.queryForObject("""
                SELECT CASE
                  WHEN EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?) THEN 'BLOCKED'
                  WHEN EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?) THEN 'UNAVAILABLE'
                  WHEN f.accepted THEN 'FRIEND'
                  WHEN f.requested_by = ? THEN 'OUTGOING'
                  WHEN f.requested_by IS NOT NULL THEN 'INCOMING'
                  ELSE 'NONE' END
                FROM (VALUES (1)) AS lookup(row_id)
                LEFT JOIN friendships f ON f.user_low = ? AND f.user_high = ?
                """, String.class, me, peer, peer, me, me, Math.min(me, peer), Math.max(me, peer));
    }

    public void requireFriends(long me, long peer) {
        if (!"FRIEND".equals(status(me, peer))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hai người cần kết bạn để nhắn tin hoặc gọi điện");
        }
    }

    @Transactional
    public void request(long me, long peer) {
        lockPair(me, peer);
        switch (status(me, peer)) {
            case "NONE" -> jdbc.update("INSERT INTO friendships (user_low, user_high, requested_by) VALUES (?, ?, ?)",
                    Math.min(me, peer), Math.max(me, peer), me);
            case "OUTGOING", "FRIEND" -> { return; }
            case "INCOMING" -> throw new ResponseStatusException(HttpStatus.CONFLICT, "Người này đã gửi bạn một lời mời");
            default -> throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không thể gửi lời mời cho tài khoản này");
        }
        notifications.socialChanged(List.of(me, peer));
    }

    @Transactional
    public void accept(long me, long peer) {
        lockPair(me, peer);
        String status = status(me, peer);
        if ("FRIEND".equals(status)) return;
        if (!"INCOMING".equals(status)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không có lời mời đang chờ");
        }
        jdbc.update("UPDATE friendships SET accepted = TRUE WHERE user_low = ? AND user_high = ?",
                Math.min(me, peer), Math.max(me, peer));
        notifications.socialChanged(List.of(me, peer));
    }

    @Transactional
    public void remove(long me, long peer) {
        lockPair(me, peer);
        if (deleteFriendship(me, peer) != 0) notifications.socialChanged(List.of(me, peer));
    }

    @Transactional
    public void block(long me, long peer, boolean blocked) {
        lockPair(me, peer);
        if (blocked) {
            jdbc.update("INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?) ON CONFLICT DO NOTHING", me, peer);
            deleteFriendship(me, peer);
        } else {
            jdbc.update("DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", me, peer);
        }
        notifications.socialChanged(List.of(me, peer));
    }

    public void lockPair(long me, long peer) {
        if (me == peer) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hãy chọn một người khác");
        if (users.findLockedById(Math.min(me, peer)).isEmpty() || !users.existsById(Math.max(me, peer))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng");
        }
    }

    private int deleteFriendship(long me, long peer) {
        return jdbc.update("DELETE FROM friendships WHERE user_low = ? AND user_high = ?",
                Math.min(me, peer), Math.max(me, peer));
    }

    private record Contact(long peer, String status) {}
}
