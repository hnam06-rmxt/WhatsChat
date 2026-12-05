package com.example.chat.dto;

import com.example.chat.entity.ConversationMember.Role;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class Dtos {
    private Dtos() {}

    public record RegisterRequest(
            @NotBlank(message = "Tên đăng nhập không được để trống")
            @Size(min = 3, max = 50, message = "Tên đăng nhập từ 3 đến 50 ký tự")
            @Pattern(regexp = "^[a-zA-Z0-9_.]+$", message = "Tên đăng nhập chỉ gồm chữ, số, dấu _ và .")
            String username,
            @NotBlank(message = "Tên hiển thị không được để trống")
            @Size(max = 100, message = "Tên hiển thị tối đa 100 ký tự")
            String displayName,
            @NotBlank(message = "Email không được để trống")
            @Email(message = "Email không hợp lệ")
            @Size(max = 254, message = "Email tối đa 254 ký tự")
            String email) {}
    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}
    public record FirstPasswordRequest(
            @NotBlank(message = "Thiếu token đổi mật khẩu") String changePasswordToken,
            @NotBlank(message = "Vui lòng nhập mật khẩu trước đó") String temporaryPassword,
            @NotBlank(message = "Mật khẩu mới không được để trống") String newPassword,
            @NotBlank(message = "Vui lòng nhập lại mật khẩu mới") String confirmPassword) {}
    public record ProfilePasswordRequest(
            @NotBlank(message = "Vui lòng nhập mật khẩu trước đó") String currentPassword,
            @NotBlank(message = "Mật khẩu mới không được để trống") String newPassword,
            @NotBlank(message = "Vui lòng nhập lại mật khẩu mới") String confirmPassword) {}
    public record UserDto(Long id, String username, String displayName, String avatarVersion) {}
    public record PresenceDto(long revision, List<Long> onlineUserIds) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record AuthResponse(String token, UserDto user, boolean mustChangePassword, String changePasswordToken) {}

    public record DirectRequest(@NotNull Long userId) {}
    public record GroupRequest(@NotBlank @Size(max = 100) String name,
                               @NotEmpty @Size(max = 100) List<@NotNull Long> memberIds) {}
    public record GroupNameRequest(
            @NotBlank(message = "Vui lòng nhập tên nhóm")
            @Size(max = 100, message = "Tên nhóm tối đa 100 ký tự") String name) {}
    public record NicknameRequest(
            @NotNull(message = "Thiếu trường biệt danh")
            @Size(max = 100, message = "Biệt danh tối đa 100 ký tự") String nickname) {}
    public record RoleRequest(@NotNull Role role) {}
    public record ReviewMemberRequest(@NotNull Boolean approve) {}
    public record PinRequest(@NotNull Long messageId) {}
    public record SendRequest(@NotBlank @Size(max = 5000) String content) {}
    public record SocketSend(@NotNull Long conversationId, @NotBlank @Size(max = 5000) String content) {}
    public record ReadRequest(@NotNull Long messageId) {}
    public record MuteRequest(@NotNull Boolean muted) {}
    public record ChatPinRequest(@NotNull Boolean pinned) {}
    public enum ReactionKind { LIKE, LOVE, LAUGH, WOW, SAD, ANGRY }
    public record ReactionRequest(@NotNull ReactionKind emoji) {}
    public record ReactionDto(ReactionKind emoji, long count, boolean mine) {}
    public record ContactDto(UserDto user, String status) {}

    public record MessageDto(Long id, Long conversationId, Long senderId, String senderName,
                             String content, Instant createdAt, String fileName, Long fileSize,
                             Instant recalledAt, long editVersion, List<ReactionDto> reactions) {}
    public record ConversationDto(Long id, String type, String name, MessageDto lastMessage, long unread,
                                  Long peerId, Long lastDeliveredMessageId, String peerNickname, boolean muted,
                                  String contactStatus, Instant pinnedAt, boolean hidden, Role role) {}
    public record MemberDto(UserDto user, Role role, Long lastReadMessageId, Long lastDeliveredMessageId) {}
    public record MemberRequestDto(UserDto user, Long requestedBy) {}
    public record ConversationState(List<MemberDto> members, MessageDto pinnedMessage,
                                    List<MemberRequestDto> requests) {}
    public enum MessageAction { REACTION, RECALL, HIDE }
    public record ConversationUpdate(Long conversationId, boolean closed, Long messageId, MessageAction messageAction) {}
}
