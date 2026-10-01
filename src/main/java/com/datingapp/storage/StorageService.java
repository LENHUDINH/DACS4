package com.datingapp.storage;

import org.apache.tika.Tika;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class StorageService {

    public static final long MAX_PROFILE_IMAGE_BYTES = 10L * 1024L * 1024L;
    public static final long MAX_CHAT_IMAGE_BYTES = 10L * 1024L * 1024L;
    public static final long MAX_VOICE_BYTES = 15L * 1024L * 1024L;

    private static final Set<String> PROFILE_IMAGE_TYPES = Set.of(
            "image/jpeg", "image/png", "image/gif");

    private final Path root;
    private final Tika tika = new Tika();

    public StorageService(@Value("${app.storage.root}") String root) {
        this.root = Path.of(root).toAbsolutePath().normalize();
        initialize();
    }

    public StoredUpload storeProfileImage(Long ownerId, MultipartFile multipartFile) {
        return storeImage(ownerId, multipartFile, "profiles", MAX_PROFILE_IMAGE_BYTES);
    }

    public StoredUpload storeChatImage(Long ownerId, MultipartFile multipartFile) {
        return storeImage(ownerId, multipartFile, "messages", MAX_CHAT_IMAGE_BYTES);
    }

    public StoredUpload storeVoice(Long ownerId, MultipartFile multipartFile) {
        return storeAudio(ownerId, multipartFile, "voices", MAX_VOICE_BYTES);
    }

    public Resource load(String storageKey) {
        Path file = safeResolve(Path.of(storageKey));
        try {
            if (!Files.isRegularFile(file)) {
                throw new StorageException("File không tồn tại.");
            }
            return new ByteArrayResource(Files.readAllBytes(file));
        } catch (IOException exception) {
            throw new StorageException("Không thể đọc file.", exception);
        }
    }

    public void delete(String storageKey) {
        Path file = safeResolve(Path.of(storageKey));
        try {
            Files.deleteIfExists(file);
        } catch (IOException exception) {
            throw new StorageException("Không thể xóa file.", exception);
        }
    }

    public Path resolveForInternalUse(String storageKey) {
        return safeResolve(Path.of(storageKey));
    }

    private void initialize() {
        try {
            Files.createDirectories(root.resolve("profiles"));
            Files.createDirectories(root.resolve("messages"));
            Files.createDirectories(root.resolve("voices"));
        } catch (IOException exception) {
            throw new StorageException("Không thể khởi tạo thư mục upload.", exception);
        }
    }

    private StoredUpload storeImage(Long ownerId, MultipartFile multipartFile, String folder, long maxBytes) {
        byte[] bytes = readBytes(multipartFile, maxBytes, "Ảnh tải lên không được để trống.");
        String detectedType = tika.detect(bytes, multipartFile.getOriginalFilename());
        if (!PROFILE_IMAGE_TYPES.contains(detectedType)) {
            throw new StorageException("Chỉ chấp nhận ảnh JPEG, PNG hoặc GIF hợp lệ.");
        }
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
            if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0
                    || image.getWidth() > 8000 || image.getHeight() > 8000) {
                throw new StorageException("Nội dung ảnh không hợp lệ hoặc kích thước quá lớn.");
            }
            UUID id = UUID.randomUUID();
            Path relative = Path.of(folder, ownerId.toString(), id + extensionFor(detectedType));
            Path target = safeResolve(relative);
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
            return new StoredUpload(id, relative.toString().replace('\\', '/'), detectedType,
                    bytes.length, safeOriginalName(multipartFile.getOriginalFilename()));
        } catch (StorageException exception) {
            throw exception;
        } catch (IOException exception) {
            throw new StorageException("Không thể lưu file upload.", exception);
        }
    }

    private StoredUpload storeAudio(Long ownerId, MultipartFile multipartFile, String folder, long maxBytes) {
        byte[] bytes = readBytes(multipartFile, maxBytes, "Voice message không được để trống.");
        String detectedType = tika.detect(bytes, multipartFile.getOriginalFilename());
        Set<String> allowed = Set.of("audio/webm", "video/webm", "audio/ogg", "application/ogg",
                "audio/mpeg", "audio/wav", "audio/x-wav", "audio/vnd.wave", "audio/mp4", "audio/x-m4a");
        if (!allowed.contains(detectedType)) {
            throw new StorageException("Định dạng voice không được hỗ trợ.");
        }
        try {
            UUID id = UUID.randomUUID();
            String extension = switch (detectedType) {
                case "audio/webm" -> ".webm";
                case "video/webm" -> ".webm";
                case "audio/ogg", "application/ogg" -> ".ogg";
                case "audio/mpeg" -> ".mp3";
                case "audio/wav", "audio/x-wav", "audio/vnd.wave" -> ".wav";
                case "audio/mp4", "audio/x-m4a" -> ".m4a";
                default -> throw new StorageException("Định dạng voice không được hỗ trợ.");
            };
            Path relative = Path.of(folder, ownerId.toString(), id + extension);
            Path target = safeResolve(relative);
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
            return new StoredUpload(id, relative.toString().replace('\\', '/'), detectedType,
                    bytes.length, safeOriginalName(multipartFile.getOriginalFilename()));
        } catch (IOException exception) {
            throw new StorageException("Không thể lưu voice message.", exception);
        }
    }

    private byte[] readBytes(MultipartFile multipartFile, long maxBytes, String emptyMessage) {
        if (multipartFile == null || multipartFile.isEmpty()) {
            throw new StorageException(emptyMessage);
        }
        if (multipartFile.getSize() > maxBytes) {
            throw new StorageException("File vượt quá giới hạn cho phép.");
        }
        try {
            return multipartFile.getBytes();
        } catch (IOException exception) {
            throw new StorageException("Không thể đọc file upload.", exception);
        }
    }

    private Path safeResolve(Path relative) {
        if (relative.isAbsolute()) {
            throw new StorageException("Storage key không hợp lệ.");
        }
        Path resolved = root.resolve(relative).normalize();
        if (!resolved.startsWith(root)) {
            throw new StorageException("Storage key không hợp lệ.");
        }
        return resolved;
    }

    private String extensionFor(String mimeType) {
        return switch (mimeType.toLowerCase(Locale.ROOT)) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/gif" -> ".gif";
            default -> throw new StorageException("Loại file không được hỗ trợ.");
        };
    }

    private String safeOriginalName(String originalName) {
        if (originalName == null || originalName.isBlank()) {
            return null;
        }
        String name = Path.of(originalName).getFileName().toString();
        return name.length() > 255 ? name.substring(0, 255) : name;
    }
}
