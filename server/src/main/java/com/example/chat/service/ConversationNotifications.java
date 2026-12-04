package com.example.chat.service;

import com.example.chat.dto.Dtos.ConversationUpdate;
import com.example.chat.entity.ConversationMember;
import com.example.chat.repository.ConversationMemberRepository;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;

@Service
public class ConversationNotifications {
    public static final String SUBSCRIPTION = "/user/queue/conversation-changes";
    private static final String QUEUE = "/queue/conversation-changes";

    private final ConversationMemberRepository members;
    private final ApplicationEventPublisher events;
    private final SimpMessagingTemplate broker;

    public ConversationNotifications(ConversationMemberRepository members, ApplicationEventPublisher events,
                                     SimpMessagingTemplate broker) {
        this.members = members;
        this.events = events;
        this.broker = broker;
    }

    public void changed(Long conversationId) {
        events.publishEvent(new Update(conversationId, false, memberIds(conversationId)));
    }

    public void closed(Long conversationId, List<Long> recipients) {
        events.publishEvent(new Update(conversationId, true, recipients));
    }

    public List<Long> memberIds(Long conversationId) {
        return members.findByConversationId(conversationId).stream().map(ConversationMember::getUserId).toList();
    }

    @TransactionalEventListener
    public void deliver(Update update) {
        var body = new ConversationUpdate(update.conversationId(), update.closed());
        for (Long userId : update.recipients()) {
            broker.convertAndSendToUser(userId.toString(), QUEUE, body);
        }
    }

    public record Update(Long conversationId, boolean closed, List<Long> recipients) {}
}
