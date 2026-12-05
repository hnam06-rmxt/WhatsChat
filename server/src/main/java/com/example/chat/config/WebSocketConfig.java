package com.example.chat.config;

import com.example.chat.repository.ConversationMemberRepository;
import com.example.chat.security.JwtService;
import com.example.chat.service.ConversationNotifications;
import com.example.chat.service.PresenceService;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * STOMP over WebSocket.
 *  - client ket noi:   ws://localhost:8080/ws   (header CONNECT: Authorization: Bearer <jwt>)
 *  - client gui:       /app/chat.send
 *  - client subscribe: /topic/conversations.{id}   (chi thanh vien moi duoc subscribe)
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    private static final Pattern TOPIC = Pattern.compile("^/topic/conversations\\.(\\d+)$");

    private final JwtService jwt;
    private final ConversationMemberRepository members;
    private final String corsOrigin;
    private final PresenceService presence;

    @Autowired @Lazy @Qualifier("messageBrokerTaskScheduler")
    private TaskScheduler heartbeatScheduler;

    public WebSocketConfig(JwtService jwt, ConversationMemberRepository members,
                           @Lazy PresenceService presence, @Value("${app.cors-origin}") String corsOrigin) {
        this.jwt = jwt;
        this.members = members;
        this.corsOrigin = corsOrigin;
        this.presence = presence;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws").setAllowedOrigins(corsOrigin);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic", "/queue")
                .setTaskScheduler(heartbeatScheduler)
                .setHeartbeatValue(new long[]{10000, 10000});
        registry.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                String destination = SimpMessageHeaderAccessor.getDestination(message.getHeaders());
                if (destination == null) return message;
                Matcher topic = TOPIC.matcher(destination);
                if (!topic.matches()) return message;

                Long userId = presence.userForSession(SimpMessageHeaderAccessor.getSessionId(message.getHeaders()));
                // The subscription may predate a removal from the group.
                return userId != null && members.existsByConversationIdAndUserId(Long.valueOf(topic.group(1)), userId)
                        ? message : null;
            }
        });
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor acc = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (acc == null) return message;

                if (StompCommand.CONNECT.equals(acc.getCommand()) || StompCommand.STOMP.equals(acc.getCommand())) {
                    String h = acc.getFirstNativeHeader("Authorization");
                    if (h == null || !h.startsWith("Bearer ")) throw new MessagingException("Missing token");
                    try {
                        Long userId = jwt.parseUserId(h.substring(7));
                        acc.setUser(new UsernamePasswordAuthenticationToken(userId.toString(), null, List.of()));
                    } catch (Exception e) {
                        throw new MessagingException("Invalid token");
                    }
                } else if (StompCommand.SUBSCRIBE.equals(acc.getCommand())) {
                    if (acc.getUser() == null) throw new MessagingException("Unauthenticated");
                    if (PresenceService.TOPIC.equals(acc.getDestination())
                            || ConversationNotifications.SUBSCRIPTION.equals(acc.getDestination())) return message;
                    Matcher m = TOPIC.matcher(String.valueOf(acc.getDestination()));
                    if (!m.matches()) throw new MessagingException("Destination not allowed");
                    Long userId = Long.valueOf(acc.getUser().getName());
                    // Bo qua thay vi tra ERROR: client co the subscribe lai nhom vua roi khi reconnect,
                    // ERROR frame se lam mat ket noi ca cac subscription hop le.
                    if (!members.existsByConversationIdAndUserId(Long.valueOf(m.group(1)), userId)) return null;
                } else if (StompCommand.SEND.equals(acc.getCommand())) {
                    if (acc.getUser() == null || !"/app/chat.send".equals(acc.getDestination())) {
                        throw new MessagingException("Destination not allowed");
                    }
                }
                return message;
            }
        });
    }
}
