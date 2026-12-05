package com.example.chat.entity;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;

@Entity
@Table(name = "conversation_members")
@IdClass(ConversationMember.Key.class)
public class ConversationMember {
    public enum Role {
        OWNER, ADMIN, MEMBER;

        public boolean canManage() { return this == OWNER || this == ADMIN; }
    }

    public record Key(Long conversationId, Long userId) implements Serializable {
        public Key() { this(null, null); }
    }

    @Id @Column(name = "conversation_id") private Long conversationId;
    @Id @Column(name = "user_id") private Long userId;
    @Column(name = "last_read_message_id") private Long lastReadMessageId;
    @Column(name = "last_delivered_message_id") private Long lastDeliveredMessageId;
    @Column(name = "peer_nickname", length = 100) private String peerNickname;
    @Column(nullable = false) private boolean muted;
    @Column(name = "pinned_at") private Instant pinnedAt;
    @Column(name = "cleared_through_message_id", nullable = false) private long clearedThroughMessageId;
    @Column(name = "chat_hidden", nullable = false) private boolean chatHidden;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 10) private Role role = Role.MEMBER;

    public ConversationMember() {}
    public ConversationMember(Long conversationId, Long userId) {
        this.conversationId = conversationId;
        this.userId = userId;
    }

    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }

    public Long getConversationId() { return conversationId; }
    public Long getUserId() { return userId; }
    public Long getLastReadMessageId() { return lastReadMessageId; }
    public void setLastReadMessageId(Long v) { this.lastReadMessageId = v; }
    public Long getLastDeliveredMessageId() { return lastDeliveredMessageId; }
    public void setLastDeliveredMessageId(Long id) { this.lastDeliveredMessageId = id; }
    public String getPeerNickname() { return peerNickname; }
    public void setPeerNickname(String nickname) { this.peerNickname = nickname; }
    public boolean isMuted() { return muted; }
    public void setMuted(boolean muted) { this.muted = muted; }
    public Instant getPinnedAt() { return pinnedAt; }
    public void setPinnedAt(Instant value) { this.pinnedAt = value; }
    public long getClearedThroughMessageId() { return clearedThroughMessageId; }
    public void clearThrough(long messageId) { this.clearedThroughMessageId = messageId; }
    public boolean isChatHidden() { return chatHidden; }
    public void setChatHidden(boolean value) { this.chatHidden = value; }
}
