import { Question, DailyChallenge } from '../types/quiz';

export interface CacheEntry<T> {
  data: T;
  expiresAt: Date;
  createdAt: Date;
  timezone: string;
}

export interface CacheStats {
  hits: number;
  misses: number;
  errors: number;
  size: number;
  keys: string[];
}

export interface DailyChallengeCacheOptions {
  ttl?: number; // Time to live in milliseconds (default: 24 hours)
  maxSize?: number; // Maximum cache size
  enableLogging?: boolean;
  fallbackEnabled?: boolean;
}

export interface CacheLogEntry {
  timestamp: Date;
  operation: 'get' | 'set' | 'delete' | 'clear' | 'cleanup' | 'has';
  key: string;
  hit?: boolean;
  error?: string;
  timezone?: string;
}

/**
 * Daily Challenge Cache Service
 *
 * Provides 24-hour caching for daily challenge questions with:
 * - Timezone-aware daily reset
 * - Atomic operations
 * - Fallback mechanism
 * - Comprehensive logging
 * - Automatic cleanup
 */
export class DailyChallengeCache {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private logs: CacheLogEntry[] = [];
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    errors: 0,
    size: 0,
    keys: []
  };
  private options: Required<DailyChallengeCacheOptions>;

  constructor(options: DailyChallengeCacheOptions = {}) {
    this.options = {
      ttl: options.ttl || 24 * 60 * 60 * 1000, // 24 hours default
      maxSize: options.maxSize || 100,
      enableLogging: options.enableLogging !== false,
      fallbackEnabled: options.fallbackEnabled !== false
    };

    // Set up automatic cleanup every hour
    setInterval(() => this.cleanup(), 60 * 60 * 1000);
  }

  /**
   * Validate timezone string
   * @param timezone Timezone string to validate
   * @returns Validated timezone or fallback to 'UTC'
   */
  private validateTimezone(timezone: string): string {
    try {
      // Try to use the timezone with a test date conversion
      const testDate = new Date();
      testDate.toLocaleString('en-US', { timeZone: timezone });
      return timezone;
    } catch (error) {
      console.warn(`[DailyChallengeCache] Invalid timezone "${timezone}", falling back to UTC`);
      return 'UTC';
    }
  }

  /**
   * Get cache key for daily challenge based on date and timezone
   */
  private getCacheKey(date: Date, timezone: string = 'UTC'): string {
    const validTimezone = this.validateTimezone(timezone);
    const localDate = new Date(date.toLocaleString('en-US', { timeZone: validTimezone }));
    const dateString = localDate.toISOString().split('T')[0]; // YYYY-MM-DD format
    return `daily_challenge:${validTimezone}:${dateString}`;
  }

  /**
   * Get time until next daily reset for given timezone
   */
  private getTimeUntilReset(timezone: string = 'UTC'): number {
    const validTimezone = this.validateTimezone(timezone);
    const now = new Date();
    const localNow = new Date(now.toLocaleString('en-US', { timeZone: validTimezone }));

    // Set to midnight of next day
    const tomorrow = new Date(localNow);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const localTomorrow = new Date(tomorrow.toLocaleString('en-US', { timeZone: validTimezone }));
    const utcTomorrow = new Date(localTomorrow.toISOString());

    return utcTomorrow.getTime() - now.getTime();
  }

  /**
   * Log cache operation
   */
  private log(operation: CacheLogEntry['operation'], key: string, hit?: boolean, error?: string, timezone?: string): void {
    if (!this.options.enableLogging) return;

    const logEntry: CacheLogEntry = {
      timestamp: new Date(),
      operation,
      key,
      ...(hit !== undefined && { hit }),
      ...(error && { error }),
      ...(timezone && { timezone })
    };

    this.logs.push(logEntry);

    // Keep only last 1000 log entries
    if (this.logs.length > 1000) {
      this.logs = this.logs.slice(-1000);
    }

    // Console logging for debugging
    if (error) {
      console.error(`[DailyChallengeCache] ${operation.toUpperCase()} Error:`, { key, error, timezone });
    } else {
      console.log(`[DailyChallengeCache] ${operation.toUpperCase()}:`, {
        key,
        hit: hit !== undefined ? hit : 'N/A',
        timezone
      });
    }
  }

  /**
   * Update cache statistics
   */
  private updateStats(hit?: boolean, error?: boolean): void {
    this.stats.size = this.cache.size;
    this.stats.keys = Array.from(this.cache.keys());

    if (hit === true) {
      this.stats.hits++;
    } else if (hit === false) {
      this.stats.misses++;
    }

    if (error) {
      this.stats.errors++;
    }
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = new Date();
    let cleanedCount = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
        cleanedCount++;
        this.log('delete', key, undefined, undefined, entry.timezone);
      }
    }

    if (cleanedCount > 0) {
      this.log('cleanup', 'batch', undefined, undefined);
      this.updateStats();
    }
  }

  /**
   * Get daily challenge from cache
   */
  get(date: Date = new Date(), timezone: string = 'UTC'): DailyChallenge | null {
    try {
      const key = this.getCacheKey(date, timezone);
      const entry = this.cache.get(key);

      if (!entry) {
        this.log('get', key, false, undefined, timezone);
        this.updateStats(false);
        return null;
      }

      // Check if expired
      if (Date.now() > entry.expiresAt.getTime()) {
        this.cache.delete(key);
        this.log('delete', key, undefined, 'Entry expired', timezone);
        this.updateStats(false);
        return null;
      }

      this.log('get', key, true, undefined, timezone);
      this.updateStats(true);
      return entry.data;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.log('get', 'unknown', undefined, errorMessage, timezone);
      this.updateStats(undefined, true);
      return null;
    }
  }

  /**
   * Set daily challenge in cache with 24-hour TTL
   */
  set(data: DailyChallenge, date: Date = new Date(), timezone: string = 'UTC'): boolean {
    try {
      // Check cache size limit
      if (this.cache.size >= this.options.maxSize) {
        this.cleanup();
        if (this.cache.size >= this.options.maxSize) {
          // Remove oldest entry
          const firstKey = this.cache.keys().next().value;
          if (firstKey) {
            this.cache.delete(firstKey);
            this.log('delete', firstKey, undefined, 'Cache size limit reached', timezone);
          }
        }
      }

      const key = this.getCacheKey(date, timezone);
      const timeUntilReset = this.getTimeUntilReset(timezone);
      const ttl = Math.min(this.options.ttl, timeUntilReset); // Use minimum of default TTL and time until reset

      const entry: CacheEntry<DailyChallenge> = {
        data,
        expiresAt: new Date(Date.now() + ttl),
        createdAt: new Date(),
        timezone
      };

      // Atomic operation
      this.cache.set(key, entry);

      this.log('set', key, undefined, undefined, timezone);
      this.updateStats();
      return true;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.log('set', 'unknown', undefined, errorMessage, timezone);
      this.updateStats(undefined, true);
      return false;
    }
  }

  /**
   * Check if daily challenge exists in cache
   */
  has(date: Date = new Date(), timezone: string = 'UTC'): boolean {
    try {
      const key = this.getCacheKey(date, timezone);
      const entry = this.cache.get(key);

      if (!entry) {
        return false;
      }

      // Check if expired
      if (Date.now() > entry.expiresAt.getTime()) {
        this.cache.delete(key);
        this.log('delete', key, undefined, 'Entry expired during has check', timezone);
        return false;
      }

      return true;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.log('has', 'unknown', undefined, errorMessage, timezone);
      this.updateStats(undefined, true);
      return false;
    }
  }

  /**
   * Delete specific daily challenge from cache
   */
  delete(date: Date, timezone: string = 'UTC'): boolean {
    try {
      const key = this.getCacheKey(date, timezone);
      const deleted = this.cache.delete(key);

      if (deleted) {
        this.log('delete', key, undefined, undefined, timezone);
        this.updateStats();
      }

      return deleted;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.log('delete', 'unknown', undefined, errorMessage, timezone);
      this.updateStats(undefined, true);
      return false;
    }
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    const size = this.cache.size;
    this.cache.clear();
    this.log('clear', 'all', undefined, undefined);
    this.updateStats();
    console.log(`[DailyChallengeCache] Cleared ${size} entries`);
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    this.updateStats();
    return { ...this.stats };
  }

  /**
   * Get recent log entries
   */
  getLogs(limit: number = 100): CacheLogEntry[] {
    return this.logs.slice(-limit);
  }

  /**
   * Get cache performance metrics
   */
  getPerformanceMetrics(): {
    hitRate: number;
    errorRate: number;
    totalOperations: number;
    averageAge: number; // Average age of cache entries in milliseconds
  } {
    const totalOperations = this.stats.hits + this.stats.misses;
    const hitRate = totalOperations > 0 ? (this.stats.hits / totalOperations) * 100 : 0;
    const errorRate = totalOperations > 0 ? (this.stats.errors / totalOperations) * 100 : 0;

    // Calculate average age of cache entries
    const now = Date.now();
    let totalAge = 0;
    let entryCount = 0;

    for (const entry of this.cache.values()) {
      totalAge += now - entry.createdAt.getTime();
      entryCount++;
    }

    const averageAge = entryCount > 0 ? totalAge / entryCount : 0;

    return {
      hitRate: Math.round(hitRate * 100) / 100,
      errorRate: Math.round(errorRate * 100) / 100,
      totalOperations,
      averageAge: Math.round(averageAge)
    };
  }

  /**
   * Force cleanup of expired entries
   */
  forceCleanup(): number {
    const beforeSize = this.cache.size;
    this.cleanup();
    return beforeSize - this.cache.size;
  }
}

// Export singleton instance
export const dailyChallengeCache = new DailyChallengeCache({
  ttl: 24 * 60 * 60 * 1000, // 24 hours
  maxSize: 50, // Keep 50 daily challenges
  enableLogging: true,
  fallbackEnabled: true
});

export default DailyChallengeCache;