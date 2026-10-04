package com.datingapp.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "onboarding_progress")
public class OnboardingProgress extends AuditedEntity {
    @Id @Column(name = "user_id")
    private Long userId;
    @OneToOne(fetch = FetchType.LAZY, optional = false) @MapsId
    @JoinColumn(name = "user_id", nullable = false)
    private User user;
    @Column(name = "current_step", nullable = false)
    private short currentStep = 1;
    @Column(nullable = false)
    private boolean completed;
    protected OnboardingProgress() {}
    // Leave the ID null until persist: @MapsId assigns it from the user. An
    // eagerly assigned ID would make Spring Data merge a row that does not exist.
    public OnboardingProgress(User user) { this.user = user; }
    public short getCurrentStep() { return currentStep; }
    public void setCurrentStep(short value) { currentStep = value; }
    public boolean isCompleted() { return completed; }
    public void setCompleted(boolean value) { completed = value; }
}
