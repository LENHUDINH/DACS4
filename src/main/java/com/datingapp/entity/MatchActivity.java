package com.datingapp.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "match_activities")
public class MatchActivity extends CreatedEntity {
    public enum Kind { UNMATCHED, RESTORED, BLOCKED, UNDO_REVOKED }
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private Match match;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "actor_id", nullable = false)
    private User actor;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16)
    private Kind kind;
    protected MatchActivity() { }
    public MatchActivity(Match match, User actor, Kind kind, Instant at) {
        this.match = match; this.actor = actor; this.kind = kind; setCreatedAt(at);
    }
    public Long getId() { return id; }
    public User getActor() { return actor; }
    public Kind getKind() { return kind; }
}
