package com.gymio.common.cache;

import java.time.Duration;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.transaction.TransactionAwareCacheManagerProxy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.GenericJackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;
import org.springframework.data.redis.serializer.StringRedisSerializer;

/**
 * Redis-backed cache for read-heavy, rarely-changing catalog data - "amoindrir les requetes" on
 * the DB for screens hit on nearly every app open (muscle list, exercise detail, muscle-selection
 * search). Each cache gets its own TTL below instead of one blanket duration, since how stale is
 * acceptable differs a lot between the muscle list (near-static reference data) and a
 * muscle-selection search (depends on exercises the user themselves just created).
 *
 * <p>Wrapped in {@link TransactionAwareCacheManagerProxy} so a {@code @CacheEvict} triggered from
 * inside a {@code @Transactional} write (see {@code ExerciseService#createCustomExercise}) only
 * clears the cache after that transaction commits - otherwise a read racing the write could
 * repopulate the cache with pre-commit data right before the commit lands, leaving stale data
 * cached until the TTL expires.
 */
@Configuration
@EnableCaching
public class CacheConfig {

    public static final String MUSCLES = "muscles";
    public static final String EXERCISE_DETAIL = "exerciseDetail";
    public static final String EXERCISE_MUSCLE_SEARCH = "exerciseMuscleSearch";

    @Bean
    public CacheManager cacheManager(RedisConnectionFactory connectionFactory) {
        RedisCacheConfiguration base = RedisCacheConfiguration.defaultCacheConfig()
                .serializeKeysWith(RedisSerializationContext.SerializationPair.fromSerializer(new StringRedisSerializer()))
                .serializeValuesWith(
                        RedisSerializationContext.SerializationPair.fromSerializer(new GenericJackson2JsonRedisSerializer()))
                .disableCachingNullValues();

        RedisCacheManager redisCacheManager = RedisCacheManager.builder(connectionFactory)
                .cacheDefaults(base.entryTtl(Duration.ofMinutes(10)))
                .withCacheConfiguration(MUSCLES, base.entryTtl(Duration.ofHours(24)))
                .withCacheConfiguration(EXERCISE_DETAIL, base.entryTtl(Duration.ofHours(1)))
                .withCacheConfiguration(EXERCISE_MUSCLE_SEARCH, base.entryTtl(Duration.ofMinutes(5)))
                .build();

        return new TransactionAwareCacheManagerProxy(redisCacheManager);
    }
}
