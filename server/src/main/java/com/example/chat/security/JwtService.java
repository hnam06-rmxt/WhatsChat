package com.example.chat.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
    private static final String PASSWORD_CHANGE_PURPOSE = "first-password-change";

    private final SecretKey key;
    private final long expirationHours;

    public JwtService(@Value("${app.jwt.secret}") String secret,
                      @Value("${app.jwt.expiration-hours}") long expirationHours) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationHours = expirationHours;
    }

    public String generate(Long userId, String username) {
        Date now = new Date();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("username", username)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + Duration.ofHours(expirationHours).toMillis()))
                .signWith(key)
                .compact();
    }

    public String generatePasswordChangeToken(Long userId) {
        Date now = new Date();
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("purpose", PASSWORD_CHANGE_PURPOSE)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + Duration.ofMinutes(10).toMillis()))
                .signWith(key)
                .compact();
    }

    public Long parseUserId(String token) {
        Claims claims = parseClaims(token);
        if (claims.containsKey("purpose")) {
            throw new JwtException("Expected a session token");
        }
        return Long.valueOf(claims.getSubject());
    }

    public Long parsePasswordChangeUserId(String token) {
        Claims claims = parseClaims(token);
        if (!PASSWORD_CHANGE_PURPOSE.equals(claims.get("purpose"))) {
            throw new JwtException("Expected a first password change token");
        }
        return Long.valueOf(claims.getSubject());
    }

    private Claims parseClaims(String token) {
        return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
    }
}
