package com.datingapp.entity;

import com.datingapp.entity.enums.MatchSource;
import com.datingapp.entity.enums.MatchStatus;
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
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

@Entity
@Table(name = "matches")
public class Match extends AuditedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_low_id", nullable = false)
    private User userLow;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_high_id", nullable = false)
    private User userHigh;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private MatchSource source;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private MatchStatus status = MatchStatus.ACTIVE;

    @Column(name = "ended_at")
    private Instant endedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ended_by")
    private User endedBy;

    @Version
    @Column(nullable = false)
    private Long version;

    protected Match() {
    }

    public Match(User userLow, User userHigh, MatchSource source) {
        this.userLow = userLow;
        this.userHigh = userHigh;
        this.source = source;
        this.status = MatchStatus.ACTIVE;
    }

    public Long getId() {
        return id;
    }

    public User getUserLow() {
        return userLow;
    }

    public void setUserLow(User userLow) {
        this.userLow = userLow;
    }

    public User getUserHigh() {
        return userHigh;
    }

    public void setUserHigh(User userHigh) {
        this.userHigh = userHigh;
    }

    public MatchSource getSource() {
        return source;
    }

    public void setSource(MatchSource source) {
        this.source = source;
    }

    public MatchStatus getStatus() {
        return status;
    }

    public void setStatus(MatchStatus status) {
        this.status = status;
    }

    public Instant getEndedAt() {
        return endedAt;
    }

    public void setEndedAt(Instant endedAt) {
        this.endedAt = endedAt;
    }

    public User getEndedBy() {
        return endedBy;
    }

    public void setEndedBy(User endedBy) {
        this.endedBy = endedBy;
    }

    public Long getVersion() {
        return version;
    }
}
