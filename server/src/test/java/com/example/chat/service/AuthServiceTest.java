package com.example.chat.service;

import com.example.chat.dto.Dtos.FirstPasswordRequest;
import com.example.chat.dto.Dtos.LoginRequest;
import com.example.chat.dto.Dtos.RegisterRequest;
import com.example.chat.entity.User;
import com.example.chat.repository.UserRepository;
import com.example.chat.security.JwtService;
import io.jsonwebtoken.JwtException;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AuthServiceTest {
    private static final RegisterRequest REGISTRATION =
            new RegisterRequest("alice", "Alice", "alice@example.test");

    private final UserRepository users = mock(UserRepository.class);
    private final JavaMailSender mail = mock(JavaMailSender.class);
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final JwtService jwt = new JwtService("a-local-key-used-only-by-the-auth-tests", 1);
    private final AuthService auth = new AuthService(users, encoder, jwt, mail, "chat@example.test");

    @Test
    void temporaryPasswordMustBeChangedBeforeAnySessionTokenIsIssued() {
        auth.register(REGISTRATION);
        var account = ArgumentCaptor.forClass(User.class);
        verify(users).saveAndFlush(account.capture());
        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail).send(sent.capture());
        assertArrayEquals(new String[]{"alice@example.test"}, sent.getValue().getTo());

        Matcher match = Pattern.compile("Mật khẩu tạm thời: (\\S+)").matcher(sent.getValue().getText());
        assertTrue(match.find());
        String temporaryPassword = match.group(1);
        assertTrue(temporaryPassword.matches("(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[\\p{Punct}]).{16}"));
        User user = account.getValue();
        assertTrue(encoder.matches(temporaryPassword, user.getPasswordHash()));
        when(users.findByUsername("alice")).thenReturn(Optional.of(user));
        when(users.findByEmail("alice@example.test")).thenReturn(Optional.of(user));
        ReflectionTestUtils.setField(user, "id", 42L);
        when(users.findLockedById(42L)).thenReturn(Optional.of(user));

        var firstLogin = auth.login(new LoginRequest(" ALICE@EXAMPLE.TEST ", temporaryPassword));
        assertTrue(firstLogin.mustChangePassword());
        assertNull(firstLogin.token());
        String changeToken = firstLogin.changePasswordToken();
        assertNotNull(changeToken);
        assertThrows(JwtException.class, () -> jwt.parseUserId(changeToken));
        assertStatus(HttpStatus.UNAUTHORIZED,
                new FirstPasswordRequest(jwt.generate(42L, "alice"), temporaryPassword, "ĐổiMậtKhẩu8!", "ĐổiMậtKhẩu8!"));
        assertStatus(HttpStatus.BAD_REQUEST,
                new FirstPasswordRequest(changeToken, temporaryPassword, "ĐổiMậtKhẩu8!", "Different9!"));
        assertStatus(HttpStatus.BAD_REQUEST, new FirstPasswordRequest(changeToken, temporaryPassword, "NoSymbol8", "NoSymbol8"));
        assertStatus(HttpStatus.BAD_REQUEST, new FirstPasswordRequest(changeToken, temporaryPassword, temporaryPassword, temporaryPassword));

        assertStatus(HttpStatus.BAD_REQUEST,
                new FirstPasswordRequest(changeToken, temporaryPassword + "x", "ĐổiMậtKhẩu8!", "ĐổiMậtKhẩu8!"));

        var change = new FirstPasswordRequest(changeToken, temporaryPassword, "ĐổiMậtKhẩu8!", "ĐổiMậtKhẩu8!");
        var session = auth.changePassword(change);
        assertEquals(42L, jwt.parseUserId(session.token()));
        assertNull(session.changePasswordToken());
        assertFalse(session.mustChangePassword());
        assertStatus(HttpStatus.UNAUTHORIZED, change);
        assertThrows(ResponseStatusException.class, () -> auth.login(new LoginRequest("alice", temporaryPassword)));
        assertNotNull(auth.login(new LoginRequest("alice", change.newPassword())).token());
        assertNotNull(auth.login(new LoginRequest("alice@example.test", change.newPassword())).token());
    }

    @Test
    void reportsMailFailureAsServiceUnavailable() {
        doThrow(new MailSendException("offline")).when(mail).send(any(SimpleMailMessage.class));

        var error = assertThrows(ResponseStatusException.class, () -> auth.register(REGISTRATION));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
    }

    private void assertStatus(HttpStatus status, FirstPasswordRequest request) {
        var error = assertThrows(ResponseStatusException.class, () -> auth.changePassword(request));
        assertEquals(status, error.getStatusCode());
    }
}
