package com.example.chat.service;

import com.example.chat.entity.Conversation;
import com.example.chat.entity.ConversationMember;
import com.example.chat.repository.ConversationMemberRepository;
import com.example.chat.repository.ConversationRepository;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CallService {
    public static final String SUBSCRIPTION = "/user/queue/calls";
    private static final String QUEUE = "/queue/calls";
    private static final int MAX_PARTICIPANTS = 8;
    private static final long LEASE_SECONDS = 55;
    private final Map<Long, Room> rooms = new HashMap<>();
    private final ConversationRepository conversations;
    private final ConversationMemberRepository members;
    private final ContactService contacts;
    private final SimpMessagingTemplate broker;

    public CallService(ConversationRepository conversations, ConversationMemberRepository members,
                       ContactService contacts, SimpMessagingTemplate broker) {
        this.conversations = conversations;
        this.members = members;
        this.contacts = contacts;
        this.broker = broker;
    }

    public synchronized Session join(long conversationId, long actor, UUID expected) {
        var conversation = authorize(conversationId, actor);
        Room room = rooms.get(conversationId);
        if (expected != null && (room == null || !room.id.equals(expected))) throw expired();
        if (rooms.values().stream().anyMatch(r -> r.leases.containsKey(actor))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tài khoản đang tham gia một cuộc gọi");
        }
        if (room == null) {
            room = new Room(UUID.randomUUID(), conversationId, conversation.getType() == Conversation.Type.GROUP);
            room.leases.put(actor, expiry());
            rooms.put(conversationId, room);
            for (var member : members.findByConversationId(conversationId)) {
                if (member.getUserId() != actor && !member.isMuted()) {
                    send(member.getUserId(), room, actor, "invite", null);
                }
            }
            return new Session(room.id, List.of());
        }
        if (room.leases.size() >= MAX_PARTICIPANTS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cuộc gọi đã đủ 8 người");
        }
        List<Long> peers = List.copyOf(room.leases.keySet());
        room.leases.put(actor, expiry());
        return new Session(room.id, peers);
    }

    public synchronized void signal(long conversationId, long actor, UUID id, long peer, String type, JsonNode data) {
        authorize(conversationId, actor);
        Room room = requireRoom(conversationId, id);
        if (actor == peer || !room.leases.containsKey(actor) || !room.leases.containsKey(peer)) throw expired();
        if (!members.existsByConversationIdAndUserId(conversationId, peer)) throw expired();
        if (!List.of("offer", "answer", "ice").contains(type) || data == null || !data.isObject()
                || data.toString().length() > 30_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tín hiệu cuộc gọi không hợp lệ");
        }
        send(peer, room, actor, type, data);
    }

    public synchronized void keepAlive(long conversationId, long actor, UUID id) {
        authorize(conversationId, actor);
        Room room = requireRoom(conversationId, id);
        if (!room.leases.containsKey(actor)) throw expired();
        room.leases.put(actor, expiry());
    }

    public synchronized void decline(long conversationId, long actor, UUID id) {
        authorize(conversationId, actor);
        Room room = requireRoom(conversationId, id);
        if (!room.group && !room.leases.containsKey(actor)) end(room, actor, "declined");
    }

    public synchronized void leave(long conversationId, long actor, UUID id) {
        Room room = rooms.get(conversationId);
        if (room == null || !room.id.equals(id) || room.leases.remove(actor) == null) return;
        if (!room.group || room.leases.isEmpty()) {
            end(room, actor, "ended");
        } else {
            for (Long peer : room.leases.keySet()) send(peer, room, actor, "left", null);
        }
    }

    @Scheduled(fixedDelay = 10_000)
    public synchronized void expireInactive() {
        Instant now = Instant.now();
        for (Room room : List.copyOf(rooms.values())) {
            for (var entry : List.copyOf(room.leases.entrySet())) {
                long user = entry.getKey();
                if (entry.getValue().isBefore(now)) {
                    leave(room.conversationId, user, room.id);
                    send(user, room, user, "ended", null);
                }
            }
        }
    }

    private Conversation authorize(long conversationId, long actor) {
        if (!members.existsByConversationIdAndUserId(conversationId, actor)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không tham gia cuộc trò chuyện này");
        }
        var conversation = conversations.findById(conversationId).orElseThrow(CallService::expired);
        if (conversation.getType() == Conversation.Type.DIRECT) {
            long peer = members.findByConversationId(conversationId).stream().map(ConversationMember::getUserId)
                    .filter(user -> user != actor).findFirst().orElseThrow(CallService::expired);
            contacts.requireFriends(actor, peer);
        }
        return conversation;
    }

    private Room requireRoom(long conversationId, UUID id) {
        Room room = rooms.get(conversationId);
        if (room == null || !room.id.equals(id)) throw expired();
        return room;
    }

    private void end(Room room, long actor, String reason) {
        rooms.remove(room.conversationId);
        for (Long peer : room.leases.keySet()) send(peer, room, actor, reason, null);
        for (var member : members.findByConversationId(room.conversationId)) {
            if (!room.leases.containsKey(member.getUserId()) && member.getUserId() != actor) {
                send(member.getUserId(), room, actor, reason, null);
            }
        }
    }

    private void send(long user, Room room, long actor, String type, JsonNode data) {
        broker.convertAndSendToUser(Long.toString(user), QUEUE, new Event(room.id, room.conversationId, actor, type, data));
    }

    private static Instant expiry() { return Instant.now().plusSeconds(LEASE_SECONDS); }
    private static ResponseStatusException expired() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuộc gọi đã kết thúc hoặc người tham gia đã rời đi");
    }

    private static final class Room {
        final UUID id;
        final long conversationId;
        final boolean group;
        final Map<Long, Instant> leases = new HashMap<>();

        Room(UUID id, long conversationId, boolean group) {
            this.id = id;
            this.conversationId = conversationId;
            this.group = group;
        }
    }

    public record Session(UUID callId, List<Long> peers) {}
    public record Event(UUID callId, long conversationId, long from, String type, JsonNode data) {}
}
