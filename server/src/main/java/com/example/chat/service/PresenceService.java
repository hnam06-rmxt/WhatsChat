package com.example.chat.service;

import com.example.chat.dto.Dtos.PresenceDto;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Service
public class PresenceService {
    public static final String TOPIC = "/topic/presence";

    private final SimpMessagingTemplate broker;
    private final Map<String, Long> sessions = new HashMap<>();
    private final Map<Long, Integer> sessionCounts = new HashMap<>();
    private long revision;

    public PresenceService(SimpMessagingTemplate broker) {
        this.broker = broker;
    }

    @EventListener
    public synchronized void connected(SessionConnectedEvent event) {
        String sessionId = SimpMessageHeaderAccessor.getSessionId(event.getMessage().getHeaders());
        if (sessionId == null || event.getUser() == null) return;
        Long userId = Long.valueOf(event.getUser().getName());
        if (sessions.putIfAbsent(sessionId, userId) == null
                && sessionCounts.merge(userId, 1, Integer::sum) == 1) {
            broadcast();
        }
    }

    @EventListener
    public synchronized void disconnected(SessionDisconnectEvent event) {
        Long userId = sessions.remove(event.getSessionId());
        if (userId != null && sessionCounts.computeIfPresent(userId,
                (id, count) -> count == 1 ? null : count - 1) == null) {
            broadcast();
        }
    }

    public synchronized Long userForSession(String sessionId) {
        return sessions.get(sessionId);
    }

    public synchronized PresenceDto snapshot() {
        return new PresenceDto(revision, List.copyOf(sessionCounts.keySet()));
    }

    private void broadcast() {
        revision++;
        broker.convertAndSend(TOPIC, snapshot());
    }
}
