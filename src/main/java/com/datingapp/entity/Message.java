package com.datingapp.entity;

import com.datingapp.entity.enums.MessageType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "messages")
public class Message extends CreatedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private Match match;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sender_id")
    private User sender;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "client_message_id", length = 36, columnDefinition = "char(36)")
    private UUID clientMessageId;

    @Enumerated(EnumType.STRING)
    @Column(name = "message_type", nullable = false, length = 16)
    private MessageType messageType;

    @Column(columnDefinition = "text")
    private String content;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "media_file_id", unique = true)
    private MediaFile mediaFile;

    @Column(precision = 9, scale = 6)
    private BigDecimal latitude;

    @Column(precision = 9, scale = 6)
    private BigDecimal longitude;

    @Column(name = "location_label", length = 120)
    private String locationLabel;

    @Column(name = "seen_at")
    private Instant seenAt;

    /** Set when moderation flagged the content; the UI blurs it until the reader opens it. */
    @Column(name = "is_sensitive", nullable = false)
    private Boolean sensitive = Boolean.FALSE;

    @Column(name = "moderation_note", length = 160)
    private String moderationNote;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reply_to_id")
    private Message replyTo;

    @Column(name = "recalled_at")
    private Instant recalledAt;

    @Column(name = "is_pinned", nullable = false)
    private boolean pinned;

    @jakarta.persistence.Version
    @Column(nullable = false)
    private Long version;

    public Message getReplyTo() { return replyTo; }
    public void setReplyTo(Message replyTo) { this.replyTo = replyTo; }
    public Instant getRecalledAt() { return recalledAt; }
    public void setRecalledAt(Instant recalledAt) { this.recalledAt = recalledAt; }
    public boolean isPinned() { return pinned; }
    public void setPinned(boolean pinned) { this.pinned = pinned; }
    public Long getVersion() { return version; }

    protected Message() {
    }

    public Message(Match match, User sender, UUID clientMessageId, MessageType messageType, String content) {
        this.match = match;
        this.sender = sender;
        this.clientMessageId = clientMessageId;
        this.messageType = messageType;
        this.content = content;
    }

    public Message(Match match, User sender, UUID clientMessageId, MessageType messageType, MediaFile mediaFile) {
        this.match = match;
        this.sender = sender;
        this.clientMessageId = clientMessageId;
        this.messageType = messageType;
        this.mediaFile = mediaFile;
    }

    public Long getId() {
        return id;
    }

    public Match getMatch() {
        return match;
    }

    public void setMatch(Match match) {
        this.match = match;
    }

    public User getSender() {
        return sender;
    }

    public void setSender(User sender) {
        this.sender = sender;
    }

    public UUID getClientMessageId() {
        return clientMessageId;
    }

    public void setClientMessageId(UUID clientMessageId) {
        this.clientMessageId = clientMessageId;
    }

    public MessageType getMessageType() {
        return messageType;
    }

    public void setMessageType(MessageType messageType) {
        this.messageType = messageType;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public MediaFile getMediaFile() {
        return mediaFile;
    }

    public void setMediaFile(MediaFile mediaFile) {
        this.mediaFile = mediaFile;
    }

    public BigDecimal getLatitude() {
        return latitude;
    }

    public void setLatitude(BigDecimal latitude) {
        this.latitude = latitude;
    }

    public BigDecimal getLongitude() {
        return longitude;
    }

    public void setLongitude(BigDecimal longitude) {
        this.longitude = longitude;
    }

    public String getLocationLabel() {
        return locationLabel;
    }

    public void setLocationLabel(String locationLabel) {
        this.locationLabel = locationLabel;
    }

    public Instant getSeenAt() {
        return seenAt;
    }

    public void setSeenAt(Instant seenAt) {
        this.seenAt = seenAt;
    }

    public Boolean getSensitive() {
        return sensitive;
    }

    public void setSensitive(Boolean sensitive) {
        this.sensitive = sensitive;
    }

    public String getModerationNote() {
        return moderationNote;
    }

    public void setModerationNote(String moderationNote) {
        this.moderationNote = moderationNote;
    }
}
