-- Optional deterministic catalog data for local demo only.
-- This file does not create users or contain personal data.

USE dating_app;

INSERT INTO interests (name)
VALUES
    ('Âm nhạc'),
    ('Du lịch'),
    ('Thể thao'),
    ('Đọc sách'),
    ('Nấu ăn'),
    ('Nhiếp ảnh'),
    ('Phim ảnh'),
    ('Cà phê'),
    ('Công nghệ'),
    ('Nghệ thuật')
ON DUPLICATE KEY UPDATE name = VALUES(name);
