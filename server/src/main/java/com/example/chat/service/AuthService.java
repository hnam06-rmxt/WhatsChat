package com.example.chat.service;

import com.example.chat.dto.Dtos.*;
import com.example.chat.entity.User;
import com.example.chat.repository.UserRepository;
import com.example.chat.security.JwtService;
import io.jsonwebtoken.JwtException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final String UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final String LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
    private static final String DIGITS = "0123456789";
    private static final String SYMBOLS = "!@#$%&*+-=?_";
    private static final String PASSWORD_CHARACTERS = UPPERCASE + LOWERCASE + DIGITS + SYMBOLS;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pattern STRONG_PASSWORD = Pattern.compile(
            "(?s)(?=.*\\p{Lu})(?=.*\\p{Ll})(?=.*\\p{Nd})(?=.*[\\p{P}\\p{S}]).{8,}");

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final JavaMailSender mailSender;
    private final String mailFrom;

    public AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwt,
                       JavaMailSender mailSender, @Value("${app.mail-from}") String mailFrom) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
        this.mailSender = mailSender;
        this.mailFrom = mailFrom;
    }

    @Transactional
    public UserDto register(RegisterRequest request) {
        String username = normalize(request.username());
        String email = normalize(request.email());
        if (users.existsByUsername(username)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tên đăng nhập đã tồn tại");
        }
        if (users.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email đã được sử dụng");
        }

        String temporaryPassword = generateTemporaryPassword();
        User user = new User();
        user.setUsername(username);
        user.setDisplayName(request.displayName().trim());
        user.setEmail(email);
        user.setPasswordHash(encoder.encode(temporaryPassword));
        user.setMustChangePassword(true);
        users.saveAndFlush(user);
        sendTemporaryPassword(email, username, temporaryPassword);
        return toDto(user);
    }

    public AuthResponse login(LoginRequest request) {
        String login = normalize(request.username());
        var account = login.contains("@") ? users.findByEmail(login) : users.findByUsername(login);
        User user = account
                .filter(candidate -> encoder.matches(request.password(), candidate.getPasswordHash()))
                .orElseThrow(AuthService::invalidCredentials);
        if (user.mustChangePassword()) {
            return new AuthResponse(null, null, true, jwt.generatePasswordChangeToken(user.getId()));
        }
        return toAuth(user);
    }

    @Transactional
    public AuthResponse changePassword(FirstPasswordRequest request) {
        Long userId = passwordChangeUserId(request.changePasswordToken());
        String password = request.newPassword();
        validateNewPassword(password, request.confirmPassword());
        User user = users.findLockedById(userId)
                .filter(User::mustChangePassword)
                .orElseThrow(AuthService::invalidPasswordChangeToken);
        String temporaryPassword = request.temporaryPassword();
        if (temporaryPassword.getBytes(StandardCharsets.UTF_8).length > 72
                || !encoder.matches(temporaryPassword, user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu trước đó không đúng");
        }
        if (encoder.matches(password, user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu trước đó");
        }

        user.setPasswordHash(encoder.encode(password));
        user.setMustChangePassword(false);
        return toAuth(user);
    }


    @Transactional
    public void changeProfilePassword(Long id, ProfilePasswordRequest request) {
        validateNewPassword(request.newPassword(), request.confirmPassword());
        User user = users.findLockedById(id)
                .filter(candidate -> !candidate.mustChangePassword())
                .orElseThrow(AuthService::invalidCredentials);
        if (request.currentPassword().getBytes(StandardCharsets.UTF_8).length > 72
                || !encoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu trước đó không đúng");
        }
        if (encoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu trước đó");
        }
        user.setPasswordHash(encoder.encode(request.newPassword()));
    }

    private static void validateNewPassword(String password, String confirmation) {
        if (!password.equals(confirmation)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu nhập lại không khớp");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > 72 || !STRONG_PASSWORD.matcher(password).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte, gồm chữ hoa, chữ thường, số và ký tự đặc biệt");
        }
    }

    private void sendTemporaryPassword(String email, String username, String password) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(email);
        message.setSubject("Mật khẩu tạm thời WhatsChat");
        message.setText("Tên đăng nhập: %s%nMật khẩu tạm thời: %s%n%nBạn cần đổi mật khẩu ở lần đăng nhập đầu tiên."
                .formatted(username, password));
        try {
            mailSender.send(message);
        } catch (MailException exception) {
            log.warn("Gui email dang ky toi {} that bai: {}", email, exception.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Không gửi được email đăng ký");
        }
    }

    private static String generateTemporaryPassword() {
        String password;
        do {
            StringBuilder candidate = new StringBuilder(16);
            for (int i = 0; i < 16; i++) {
                candidate.append(PASSWORD_CHARACTERS.charAt(RANDOM.nextInt(PASSWORD_CHARACTERS.length())));
            }
            password = candidate.toString();
        } while (!STRONG_PASSWORD.matcher(password).matches());
        return password;
    }

    private static String normalize(String value) {
        return value.trim().toLowerCase(Locale.ROOT);
    }

    private static ResponseStatusException invalidCredentials() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sai tài khoản hoặc mật khẩu");
    }

    private Long passwordChangeUserId(String token) {
        try {
            return jwt.parsePasswordChangeUserId(token);
        } catch (JwtException | IllegalArgumentException exception) {
            throw invalidPasswordChangeToken();
        }
    }

    private static ResponseStatusException invalidPasswordChangeToken() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token đổi mật khẩu không còn hiệu lực. Vui lòng đăng nhập lại.");
    }

    private AuthResponse toAuth(User user) {
        return new AuthResponse(jwt.generate(user.getId(), user.getUsername()), toDto(user), false, null);
    }

    static UserDto toDto(User user) {
        return new UserDto(user.getId(), user.getUsername(), user.getDisplayName(), user.getAvatarVersion());
    }
}
