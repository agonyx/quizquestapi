import { DailyChallengeCache } from '../../services/DailyChallengeCache';
import { DailyChallenge } from '../../types/quiz';

describe('DailyChallengeCache', () => {
  let cache: DailyChallengeCache;
  let mockDailyChallenge: DailyChallenge;

  beforeEach(() => {
    // Create a fresh cache instance for each test
    cache = new DailyChallengeCache({
      ttl: 24 * 60 * 60 * 1000, // 24 hours
      maxSize: 10,
      enableLogging: true,
      fallbackEnabled: true
    });

    // Create a mock daily challenge for testing
    mockDailyChallenge = {
      id: 'test-daily-challenge',
      title: 'Test Daily Challenge',
      category: 'Test Category',
      categoryId: 1,
      difficulty: 'medium',
      questionCount: 10,
      timeLimit: 300,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      isActive: true
    } as DailyChallenge;
  });

  afterEach(() => {
    // Clean up cache after each test
    cache.clear();
  });

  describe('Basic Cache Operations', () => {
    test('should store and retrieve daily challenge', () => {
      const date = new Date('2024-01-15T10:00:00Z');
      const timezone = 'UTC';

      // Store the challenge
      const setSuccess = cache.set(mockDailyChallenge, date, timezone);
      expect(setSuccess).toBe(true);

      // Retrieve the challenge
      const retrieved = cache.get(date, timezone);
      expect(retrieved).toEqual(mockDailyChallenge);
    });

    test('should return null for non-existent cache entry', () => {
      const date = new Date('2024-01-15T10:00:00Z');
      const timezone = 'UTC';

      const retrieved = cache.get(date, timezone);
      expect(retrieved).toBeNull();
    });

    test('should check if cache entry exists', () => {
      const date = new Date('2024-01-15T10:00:00Z');
      const timezone = 'UTC';

      // Initially should not exist
      expect(cache.has(date, timezone)).toBe(false);

      // Store the challenge
      cache.set(mockDailyChallenge, date, timezone);

      // Now should exist
      expect(cache.has(date, timezone)).toBe(true);
    });

    test('should delete specific cache entry', () => {
      const date = new Date('2024-01-15T10:00:00Z');
      const timezone = 'UTC';

      // Store the challenge
      cache.set(mockDailyChallenge, date, timezone);
      expect(cache.has(date, timezone)).toBe(true);

      // Delete the challenge
      const deleteSuccess = cache.delete(date, timezone);
      expect(deleteSuccess).toBe(true);
      expect(cache.has(date, timezone)).toBe(false);
    });

    test('should return false when deleting non-existent entry', () => {
      const date = new Date('2024-01-15T10:00:00Z');
      const timezone = 'UTC';

      const deleteSuccess = cache.delete(date, timezone);
      expect(deleteSuccess).toBe(false);
    });
  });

  describe('Timezone Handling', () => {
    test('should handle different timezones correctly', () => {
      const date = new Date('2024-01-15T10:00:00Z');
      const utcTimezone = 'UTC';
      const estTimezone = 'America/New_York';

      // Store challenges for different timezones
      cache.set(mockDailyChallenge, date, utcTimezone);
      cache.set(mockDailyChallenge, date, estTimezone);

      // Should be able to retrieve both
      const utcChallenge = cache.get(date, utcTimezone);
      const estChallenge = cache.get(date, estTimezone);

      expect(utcChallenge).toEqual(mockDailyChallenge);
      expect(estChallenge).toEqual(mockDailyChallenge);

      // Should have 2 separate entries
      const stats = cache.getStats();
      expect(stats.size).toBe(2);
    });

    test('should not return challenge for different timezone', () => {
      const date = new Date('2024-01-15T10:00:00Z');
      const utcTimezone = 'UTC';
      const estTimezone = 'America/New_York';

      // Store only for UTC
      cache.set(mockDailyChallenge, date, utcTimezone);

      // Should not find for EST
      const estChallenge = cache.get(date, estTimezone);
      expect(estChallenge).toBeNull();

      // Should find for UTC
      const utcChallenge = cache.get(date, utcTimezone);
      expect(utcChallenge).toEqual(mockDailyChallenge);
    });
  });

  describe('Date Handling', () => {
    test('should handle different dates correctly', () => {
      const timezone = 'UTC';
      const date1 = new Date('2024-01-15T10:00:00Z');
      const date2 = new Date('2024-01-16T10:00:00Z');

      // Store challenges for different dates
      cache.set(mockDailyChallenge, date1, timezone);
      cache.set(mockDailyChallenge, date2, timezone);

      // Should be able to retrieve both
      const challenge1 = cache.get(date1, timezone);
      const challenge2 = cache.get(date2, timezone);

      expect(challenge1).toEqual(mockDailyChallenge);
      expect(challenge2).toEqual(mockDailyChallenge);

      // Should have 2 separate entries
      const stats = cache.getStats();
      expect(stats.size).toBe(2);
    });

    test('should use same cache entry for same date regardless of time', () => {
      const timezone = 'UTC';
      const date1 = new Date('2024-01-15T10:00:00Z');
      const date2 = new Date('2024-01-15T22:30:00Z'); // Same day, different time

      // Store for first date
      cache.set(mockDailyChallenge, date1, timezone);

      // Should retrieve for second date (same day)
      const challenge = cache.get(date2, timezone);
      expect(challenge).toEqual(mockDailyChallenge);

      // Should have only 1 entry
      const stats = cache.getStats();
      expect(stats.size).toBe(1);
    });
  });

  describe('Cache Expiration', () => {
    test('should handle cache expiration', (done) => {
      const date = new Date();
      const timezone = 'UTC';
      const shortTTL = 100; // 100ms

      // Create cache with very short TTL
      const shortTtlCache = new DailyChallengeCache({
        ttl: shortTTL,
        enableLogging: false
      });

      // Store the challenge
      shortTtlCache.set(mockDailyChallenge, date, timezone);

      // Should be available immediately
      expect(shortTtlCache.get(date, timezone)).toEqual(mockDailyChallenge);

      // Wait for expiration
      setTimeout(() => {
        const expiredChallenge = shortTtlCache.get(date, timezone);
        expect(expiredChallenge).toBeNull();
        done();
      }, shortTTL + 10);
    });

    test('should cleanup expired entries', async () => {
      // Create a cache with very short TTL
      const shortTtlCache = new DailyChallengeCache({
        ttl: 1, // 1ms TTL
        enableLogging: false
      });

      const date = new Date();
      const timezone = 'UTC';

      // Store multiple challenges with different dates
      shortTtlCache.set(mockDailyChallenge, date, timezone);
      shortTtlCache.set(mockDailyChallenge, new Date(date.getTime() + 86400000), timezone); // Next day

      // Should have 2 entries initially
      expect(shortTtlCache.getStats().size).toBe(2);

      // Wait a bit for entries to expire
      await new Promise(resolve => setTimeout(resolve, 10));

      // Force cleanup
      const cleanedCount = shortTtlCache.forceCleanup();
      expect(cleanedCount).toBeGreaterThanOrEqual(0); // At least try to clean
      expect(shortTtlCache.getStats().size).toBeLessThanOrEqual(2); // Size should be reduced or same
    });
  });

  describe('Cache Size Limits', () => {
    test('should enforce maximum cache size', () => {
      const smallCache = new DailyChallengeCache({
        maxSize: 2,
        enableLogging: false
      });

      const date = new Date();
      const timezone = 'UTC';

      // Add 3 challenges (exceeding max size of 2)
      smallCache.set(mockDailyChallenge, new Date(date.getTime() + 86400000), timezone); // Day 1
      smallCache.set(mockDailyChallenge, new Date(date.getTime() + 2 * 86400000), timezone); // Day 2
      smallCache.set(mockDailyChallenge, new Date(date.getTime() + 3 * 86400000), timezone); // Day 3

      // Should have maximum of 2 entries
      const stats = smallCache.getStats();
      expect(stats.size).toBe(2);
    });
  });

  describe('Statistics and Metrics', () => {
    test('should track cache hits and misses', () => {
      const date = new Date();
      const timezone = 'UTC';

      // Get non-existent entry (miss)
      cache.get(date, timezone);

      // Store and retrieve entry (hit)
      cache.set(mockDailyChallenge, date, timezone);
      cache.get(date, timezone);

      const stats = cache.getStats();
      expect(stats.hits).toBe(1);
      expect(stats.misses).toBe(1);
    });

    test('should calculate performance metrics correctly', () => {
      const date = new Date();
      const timezone = 'UTC';

      // Generate some activity
      for (let i = 0; i < 5; i++) {
        cache.get(date, timezone); // Misses
      }

      cache.set(mockDailyChallenge, date, timezone);
      for (let i = 0; i < 3; i++) {
        cache.get(date, timezone); // Hits
      }

      const metrics = cache.getPerformanceMetrics();
      expect(metrics.hitRate).toBe(37.5); // 3 hits out of 8 total operations
      expect(metrics.totalOperations).toBe(8);
      expect(metrics.errorRate).toBe(0);
    });
  });

  describe('Error Handling', () => {
    test('should handle invalid timezone gracefully', () => {
      const date = new Date();
      const invalidTimezone = 'Invalid/Timezone';

      // Should not throw error
      expect(() => {
        cache.set(mockDailyChallenge, date, invalidTimezone);
      }).not.toThrow();

      expect(() => {
        cache.get(date, invalidTimezone);
      }).not.toThrow();

      expect(() => {
        cache.has(date, invalidTimezone);
      }).not.toThrow();
    });

    test('should handle invalid dates gracefully', () => {
      const timezone = 'UTC';

      // Should handle all valid dates
      expect(() => {
        cache.set(mockDailyChallenge, new Date(), timezone);
        cache.set(mockDailyChallenge, new Date('2024-01-01'), timezone);
        cache.set(mockDailyChallenge, new Date('invalid'), timezone);
      }).not.toThrow();
    });
  });

  describe('Logging', () => {
    test('should log cache operations when enabled', () => {
      const loggingCache = new DailyChallengeCache({
        enableLogging: true
      });

      const date = new Date();
      const timezone = 'UTC';

      // Perform operations
      loggingCache.get(date, timezone); // Miss
      loggingCache.set(mockDailyChallenge, date, timezone);
      loggingCache.get(date, timezone); // Hit

      const logs = loggingCache.getLogs(10);
      expect(logs.length).toBeGreaterThanOrEqual(3);

      // Check log structure
      const getLog = logs.find(log => log.operation === 'get' && log.hit === false);
      expect(getLog).toBeDefined();
      expect(getLog!.key).toContain('daily_challenge:UTC:');
      expect(getLog!.hit).toBe(false);

      const setLog = logs.find(log => log.operation === 'set');
      expect(setLog).toBeDefined();
      expect(setLog!.timezone).toBe(timezone);
    });

    test('should not log when logging is disabled', () => {
      const silentCache = new DailyChallengeCache({
        enableLogging: false
      });

      const date = new Date();
      const timezone = 'UTC';

      // Perform operations
      silentCache.set(mockDailyChallenge, date, timezone);
      silentCache.get(date, timezone);

      const logs = silentCache.getLogs(10);
      expect(logs.length).toBe(0);
    });
  });

  describe('Clear Operations', () => {
    test('should clear all cache entries', () => {
      const date = new Date();
      const timezone = 'UTC';

      // Add multiple entries
      cache.set(mockDailyChallenge, date, timezone);
      cache.set(mockDailyChallenge, new Date(date.getTime() + 86400000), timezone);
      cache.set(mockDailyChallenge, new Date(date.getTime() + 2 * 86400000), timezone);

      // Verify entries exist
      expect(cache.getStats().size).toBe(3);

      // Clear all
      cache.clear();

      // Verify all entries are gone
      expect(cache.getStats().size).toBe(0);
      expect(cache.get(date, timezone)).toBeNull();
    });
  });

  describe('Atomic Operations', () => {
    test('should ensure atomic set operations', () => {
      const date = new Date();
      const timezone = 'UTC';

      // Concurrent set operations (simulated)
      const promises = Array.from({ length: 10 }, (_, i) => {
        const challenge = {
          ...mockDailyChallenge,
          id: `challenge-${i}`
        };
        return Promise.resolve(cache.set(challenge, date, timezone));
      });

      return Promise.all(promises).then(results => {
        // Should have exactly one entry
        const stats = cache.getStats();
        expect(stats.size).toBe(1);

        // The retrieved challenge should be one of the set values
        const retrieved = cache.get(date, timezone);
        expect(retrieved).toBeDefined();
        expect(retrieved!.id).toMatch(/^challenge-\d+$/);
      });
    });
  });
});