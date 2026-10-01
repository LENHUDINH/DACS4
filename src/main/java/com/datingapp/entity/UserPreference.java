package com.datingapp.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "user_preferences")
public class UserPreference extends UpdatedEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "min_age", nullable = false)
    private Short minAge = 18;

    @Column(name = "max_age", nullable = false)
    private Short maxAge = 99;

    @Column(name = "max_distance_km")
    private Short maxDistanceKm;

    @Column(name = "city_filter", length = 120)
    private String cityFilter;

    @Column(name = "gender_filter", length = 10)
    private String genderFilter;

    @Column(name = "only_with_photo", nullable = false)
    private Boolean onlyWithPhoto = Boolean.FALSE;

    @Column(name = "hide_online_status", nullable = false)
    private Boolean hideOnlineStatus = Boolean.FALSE;

    @Column(name = "hide_distance", nullable = false)
    private Boolean hideDistance = Boolean.FALSE;

    @Column(name = "allow_stranger_messages", nullable = false)
    private Boolean allowStrangerMessages = Boolean.TRUE;

    @Column(name = "notify_likes", nullable = false)
    private Boolean notifyLikes = Boolean.TRUE;

    @Column(name = "notify_matches", nullable = false)
    private Boolean notifyMatches = Boolean.TRUE;

    @Column(name = "notify_messages", nullable = false)
    private Boolean notifyMessages = Boolean.TRUE;

    @Column(name = "notify_calls", nullable = false)
    private Boolean notifyCalls = Boolean.TRUE;

    @Column(name = "profile_paused", nullable = false)
    private Boolean profilePaused = Boolean.FALSE;

    @Column(name = "blocked_keywords", length = 1000)
    private String blockedKeywords;

    public String getBlockedKeywords() { return blockedKeywords; }
    public void setBlockedKeywords(String blockedKeywords) { this.blockedKeywords = blockedKeywords; }

    @Version
    @Column(nullable = false)
    private Long version;

    protected UserPreference() {
    }

    public UserPreference(User user) {
        setUser(user);
    }

    public Long getUserId() {
        return userId;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
        this.userId = user == null ? null : user.getId();
    }

    public Short getMinAge() {
        return minAge;
    }

    public void setMinAge(Short minAge) {
        this.minAge = minAge;
    }

    public Short getMaxAge() {
        return maxAge;
    }

    public void setMaxAge(Short maxAge) {
        this.maxAge = maxAge;
    }

    public Short getMaxDistanceKm() {
        return maxDistanceKm;
    }

    public void setMaxDistanceKm(Short maxDistanceKm) {
        this.maxDistanceKm = maxDistanceKm;
    }

    public String getCityFilter() {
        return cityFilter;
    }

    public void setCityFilter(String cityFilter) {
        this.cityFilter = cityFilter;
    }

    public String getGenderFilter() {
        return genderFilter;
    }

    public void setGenderFilter(String genderFilter) {
        this.genderFilter = genderFilter;
    }

    public Boolean getOnlyWithPhoto() {
        return onlyWithPhoto;
    }

    public void setOnlyWithPhoto(Boolean onlyWithPhoto) {
        this.onlyWithPhoto = onlyWithPhoto;
    }

    public Boolean getHideOnlineStatus() {
        return hideOnlineStatus;
    }

    public void setHideOnlineStatus(Boolean hideOnlineStatus) {
        this.hideOnlineStatus = hideOnlineStatus;
    }

    public Boolean getHideDistance() {
        return hideDistance;
    }

    public void setHideDistance(Boolean hideDistance) {
        this.hideDistance = hideDistance;
    }

    public Boolean getAllowStrangerMessages() {
        return allowStrangerMessages;
    }

    public void setAllowStrangerMessages(Boolean allowStrangerMessages) {
        this.allowStrangerMessages = allowStrangerMessages;
    }

    public Boolean getNotifyLikes() {
        return notifyLikes;
    }

    public void setNotifyLikes(Boolean notifyLikes) {
        this.notifyLikes = notifyLikes;
    }

    public Boolean getNotifyMatches() {
        return notifyMatches;
    }

    public void setNotifyMatches(Boolean notifyMatches) {
        this.notifyMatches = notifyMatches;
    }

    public Boolean getNotifyMessages() {
        return notifyMessages;
    }

    public void setNotifyMessages(Boolean notifyMessages) {
        this.notifyMessages = notifyMessages;
    }

    public Boolean getNotifyCalls() {
        return notifyCalls;
    }

    public void setNotifyCalls(Boolean notifyCalls) {
        this.notifyCalls = notifyCalls;
    }

    public Boolean getProfilePaused() {
        return profilePaused;
    }

    public void setProfilePaused(Boolean profilePaused) {
        this.profilePaused = profilePaused;
    }

    public Long getVersion() {
        return version;
    }
}
