package com.datingapp.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "profile_prompt_answers", uniqueConstraints = @UniqueConstraint(name = "uq_profile_prompt", columnNames = {"user_id", "question_key"}))
public class ProfilePromptAnswer extends AuditedEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private Profile profile;
    @Column(name = "question_key", nullable = false, length = 40)
    private String questionKey;
    @Column(nullable = false, length = 180)
    private String answer;
    @Column(name = "sort_order", nullable = false)
    private short sortOrder;
    protected ProfilePromptAnswer() {}
    public ProfilePromptAnswer(Profile profile, String questionKey, String answer, short sortOrder) {
        this.profile = profile; this.questionKey = questionKey; this.answer = answer; this.sortOrder = sortOrder;
    }
    public String getQuestionKey() { return questionKey; }
    public String getAnswer() { return answer; }
}
