package com.example.chat.entity;

import jakarta.persistence.*;
import java.time.Instant;
import org.hibernate.annotations.Generated;

@Entity
@Table(name = "messages")
public class Message {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "conversation_id", nullable = false) private Long conversationId;
    @Column(name = "sender_id", nullable = false) private Long senderId;
    @Column(nullable = false, columnDefinition = "text") private String content;
    @Column(name = "file_name", length = 255) private String fileName;
    @Column(name = "file_size") private Long fileSize;
    @Column(name = "recalled_at") private Instant recalledAt;
    @Column(name = "edit_version", nullable = false) private long editVersion;
    @Generated
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;

    public Long getId() { return id; }
    public Long getConversationId() { return conversationId; }
    public void setConversationId(Long v) { this.conversationId = v; }
    public Long getSenderId() { return senderId; }
    public void setSenderId(Long v) { this.senderId = v; }
    public String getContent() { return content; }
    public void setContent(String v) { this.content = v; }
    public String getFileName() { return fileName; }
    public Long getFileSize() { return fileSize; }
    public void setFile(String name, long size) { fileName = name; fileSize = size; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getRecalledAt() { return recalledAt; }
    public long getEditVersion() { return editVersion; }
    public void recordEdit() { editVersion++; }

    public void recall(Instant at) {
        recalledAt = at;
        content = "";
        fileName = null;
        fileSize = null;
        recordEdit();
    }
}
