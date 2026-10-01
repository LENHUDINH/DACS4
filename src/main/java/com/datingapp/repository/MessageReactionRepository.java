package com.datingapp.repository;

import com.datingapp.entity.MessageReaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface MessageReactionRepository extends JpaRepository<MessageReaction, Long> {

    List<MessageReaction> findByMessage_IdIn(Collection<Long> messageIds);

    Optional<MessageReaction> findByMessage_IdAndUser_Id(Long messageId, Long userId);
}
