package com.datingapp.repository;

import com.datingapp.entity.Like;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.Collection;
import java.util.List;

public interface LikeRepository extends JpaRepository<Like, Long> {

    boolean existsByLiker_IdAndLiked_Id(Long likerId, Long likedId);

    Optional<Like> findByLiker_IdAndLiked_Id(Long likerId, Long likedId);

    List<Like> findAllByLiker_IdAndLiked_IdIn(Long likerId, Collection<Long> likedIds);

    /** Likes received by a user, newest first. */
    List<Like> findAllByLiked_IdOrderByIdDesc(Long likedId);
}
