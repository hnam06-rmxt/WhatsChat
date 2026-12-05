package com.example.chat.repository;

import com.example.chat.entity.Message;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MessageRepository extends JpaRepository<Message, Long> {
    Optional<Message> findByIdAndConversationId(Long id, Long conversationId);

    String VISIBLE = """
            m.conversation_id = :cid AND m.id > :cutoff
            AND NOT EXISTS (SELECT 1 FROM hidden_messages h WHERE h.user_id = :uid AND h.message_id = m.id)
            """;

    @Query(value = "SELECT m.* FROM messages m WHERE " + VISIBLE
            + " AND m.id < :beforeId ORDER BY m.id DESC LIMIT :size", nativeQuery = true)
    List<Message> page(@Param("cid") Long cid, @Param("uid") Long uid, @Param("cutoff") long cutoff,
                       @Param("beforeId") long beforeId, @Param("size") int size);

    @Query(value = "SELECT m.* FROM messages m WHERE " + VISIBLE + " AND m.id = :messageId", nativeQuery = true)
    Optional<Message> visible(@Param("cid") Long cid, @Param("uid") Long uid, @Param("cutoff") long cutoff,
                              @Param("messageId") Long messageId);

    @Query(value = "SELECT m.* FROM messages m WHERE " + VISIBLE + """
        AND m.id < :beforeId AND recalled_at IS NULL AND
          CASE :kind
            WHEN 'SEARCH' THEN strpos(lower(content), lower(:query)) > 0
                OR strpos(lower(coalesce(file_name, '')), lower(:query)) > 0
            WHEN 'IMAGES' THEN file_name ~* '[.](png|jpe?g|gif|webp|avif|bmp|ico|heic)$'
            WHEN 'FILES' THEN file_name IS NOT NULL AND file_name !~* '[.](png|jpe?g|gif|webp|avif|bmp|ico|heic)$'
            WHEN 'LINKS' THEN content ~* 'https?://[^[:space:]<>]+'
            ELSE FALSE
          END
        ORDER BY m.id DESC LIMIT :size
        """, nativeQuery = true)
    List<Message> browse(@Param("cid") Long cid, @Param("uid") Long uid, @Param("cutoff") long cutoff,
                         @Param("beforeId") long beforeId, @Param("kind") String kind,
                         @Param("query") String query, @Param("size") int size);

    @Query(value = "SELECT COUNT(*) FROM messages m WHERE " + VISIBLE
            + " AND m.sender_id <> :uid AND m.recalled_at IS NULL", nativeQuery = true)
    long countUnread(@Param("cid") Long cid, @Param("uid") Long uid, @Param("cutoff") long cutoff);
}
