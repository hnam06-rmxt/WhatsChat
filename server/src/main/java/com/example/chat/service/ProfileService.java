package com.example.chat.service;

import com.example.chat.dto.Dtos.UserDto;
import com.example.chat.entity.User;
import com.example.chat.repository.UserRepository;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ProfileService {
    private static final int AVATAR_SIZE = 256;
    private static final long MAX_IMAGE_PIXELS = 24_000_000;

    private final UserRepository users;
    private final JdbcTemplate jdbc;

    public ProfileService(UserRepository users, JdbcTemplate jdbc) {
        this.users = users;
        this.jdbc = jdbc;
    }

    public UserDto me(Long id) {
        return users.findById(id).map(AuthService::toDto)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    public List<UserDto> list(String query, int page, int limit) {
        var request = PageRequest.of(Math.max(page, 0), Math.min(Math.max(limit, 1), 100), Sort.by("username"));
        return users.findByUsernameContainingIgnoreCaseOrDisplayNameContainingIgnoreCase(query, query, request)
                .stream().map(AuthService::toDto).toList();
    }

    @Transactional
    public UserDto updateAvatar(Long userId, MultipartFile file) {
        if (file.getSize() > 5 * 1024 * 1024) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Ảnh đại diện tối đa 5 MB");
        }
        byte[] thumbnail = prepareAvatar(file);
        User user = users.findLockedById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        jdbc.update("""
                INSERT INTO user_avatars (user_id, content) VALUES (?, ?)
                ON CONFLICT (user_id) DO UPDATE SET content = EXCLUDED.content
                """, userId, thumbnail);
        user.setAvatarVersion(UUID.randomUUID().toString());
        return AuthService.toDto(user);
    }

    public byte[] avatar(Long userId) {
        return jdbc.query("SELECT content FROM user_avatars WHERE user_id = ?",
                (rs, row) -> rs.getBytes(1), userId)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private static byte[] prepareAvatar(MultipartFile file) {
        try (InputStream upload = file.getInputStream(); var input = new MemoryCacheImageInputStream(upload)) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalidAvatar();
            ImageReader reader = readers.next();
            try {
                reader.setInput(input);
                String format = reader.getFormatName();
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if ((!format.equalsIgnoreCase("png") && !format.equalsIgnoreCase("jpeg"))
                        || (long) width * height > MAX_IMAGE_PIXELS) {
                    throw invalidAvatar();
                }

                var readParams = reader.getDefaultReadParam();
                int sample = Math.max(1, Math.max(width, height) / (AVATAR_SIZE * 2));
                readParams.setSourceSubsampling(sample, sample, 0, 0);
                return resize(reader.read(0, readParams));
            } finally {
                reader.dispose();
            }
        } catch (IOException | IllegalArgumentException exception) {
            throw invalidAvatar();
        }
    }

    private static byte[] resize(BufferedImage source) throws IOException {
        double scale = Math.min(1.0, (double) AVATAR_SIZE / Math.max(source.getWidth(), source.getHeight()));
        int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
        var image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = image.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.drawImage(source, 0, 0, width, height, null);
        } finally {
            graphics.dispose();
        }
        var result = new ByteArrayOutputStream();
        ImageIO.write(image, "png", result);
        return result.toByteArray();
    }

    private static ResponseStatusException invalidAvatar() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hãy chọn ảnh PNG hoặc JPEG hợp lệ, tối đa 24 megapixel");
    }
}
