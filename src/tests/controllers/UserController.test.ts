import request from 'supertest';
import app from '../../server';
import { User } from '../../database/models/User';
import QuizSession from '../../database/models/QuizSession';
import { database } from '../../database';

describe('UserController', () => {
  let testDeviceId: string;
  let testUserId: string;

  beforeAll(async () => {
    // Connect to test database
    await database.connect();
  });

  afterAll(async () => {
    // Disconnect from test database
    await database.disconnect();
  });

  beforeEach(async () => {
    // Clean up before each test
    await User.deleteMany({});
    await QuizSession.deleteMany({});

    // Create test device ID
    testDeviceId = `test-device-${Date.now()}`;

    // Create test user
    const testUser = new User({
      deviceId: testDeviceId,
      points: 100,
      dailyStreak: 3,
      adsRemoved: false
    });
    await testUser.save();
    testUserId = testUser._id.toString();
  });

  describe('GET /api/user/profile', () => {
    it('should return user profile with device ID from header', async () => {
      const response = await request(app)
        .get('/api/user/profile')
        .set('x-device-id', testDeviceId)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.deviceId).toBe(testDeviceId);
      expect(response.body.data.points).toBe(100);
      expect(response.body.data.dailyStreak).toBe(3);
      expect(response.body.data.adsRemoved).toBe(false);
      expect(response.body.data.statistics).toBeDefined();
    });

    it('should return user profile with device ID from query parameter', async () => {
      const response = await request(app)
        .get('/api/user/profile')
        .query({ deviceId: testDeviceId })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.deviceId).toBe(testDeviceId);
    });

    it('should create new user if not found', async () => {
      const newDeviceId = `new-device-${Date.now()}`;

      const response = await request(app)
        .get('/api/user/profile')
        .set('x-device-id', newDeviceId)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.deviceId).toBe(newDeviceId);
      expect(response.body.data.points).toBe(0);
      expect(response.body.data.dailyStreak).toBe(0);

      // Verify user was created in database
      const createdUser = await User.findByDeviceId(newDeviceId);
      expect(createdUser).toBeTruthy();
      expect(createdUser?.deviceId).toBe(newDeviceId);
    });

    it('should return 400 if no device ID provided', async () => {
      const response = await request(app)
        .get('/api/user/profile')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('DEVICE_ID_REQUIRED');
    });
  });

  describe('GET /api/user/stats', () => {
    it('should return user statistics', async () => {
      // Create some quiz sessions for the user
      const quizSession = new QuizSession({
        userId: testUserId,
        title: 'Test Quiz',
        questions: [], // Simplified for test
        answers: [],
        score: 8,
        maxScore: 10,
        status: 'completed',
        isDailyChallenge: false,
        isTimedChallenge: false
      });
      await quizSession.save();

      const response = await request(app)
        .get('/api/user/stats')
        .set('x-device-id', testDeviceId)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalQuizzes).toBeGreaterThanOrEqual(1);
      expect(response.body.data.completedQuizzes).toBeGreaterThanOrEqual(1);
      expect(response.body.data.averageScore).toBeDefined();
      expect(response.body.data.totalQuestions).toBeDefined();
      expect(response.body.data.correctAnswers).toBeDefined();
      expect(response.body.data.averageTimePerQuestion).toBeDefined();
      expect(response.body.data.favoriteCategory).toBeDefined();
      expect(response.body.data.improvementStreak).toBeDefined();
    });

    it('should return 400 if no device ID provided', async () => {
      const response = await request(app)
        .get('/api/user/stats')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('DEVICE_ID_REQUIRED');
    });

    it('should return 404 if user not found', async () => {
      const response = await request(app)
        .get('/api/user/stats')
        .set('x-device-id', 'nonexistent-device')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('USER_NOT_FOUND');
    });
  });

  describe('POST /api/user/stats', () => {
    it('should update user statistics successfully', async () => {
      // Create a quiz session
      const quizSession = new QuizSession({
        userId: testUserId,
        title: 'Test Quiz',
        questions: [],
        answers: [],
        score: 9,
        maxScore: 10,
        status: 'completed',
        isDailyChallenge: false,
        isTimedChallenge: false
      });
      await quizSession.save();

      const response = await request(app)
        .post('/api/user/stats')
        .set('x-device-id', testDeviceId)
        .send({
          sessionId: (quizSession._id as any).toString(),
          pointsEarned: 50,
          isDailyChallenge: false
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.points).toBe(150); // 100 + 50
      expect(response.body.data.dailyStreak).toBe(3); // Unchanged
      expect(response.body.data.statistics).toBeDefined();

      // Verify user was updated in database
      const updatedUser = await User.findByDeviceId(testDeviceId);
      expect(updatedUser?.points).toBe(150);
    });

    it('should update daily streak for daily challenge', async () => {
      // Create a daily challenge session
      const dailySession = new QuizSession({
        userId: testUserId,
        title: 'Daily Challenge',
        questions: [],
        answers: [],
        score: 10,
        maxScore: 10,
        status: 'completed',
        isDailyChallenge: true,
        isTimedChallenge: false
      });
      await dailySession.save();

      const response = await request(app)
        .post('/api/user/stats')
        .set('x-device-id', testDeviceId)
        .send({
          sessionId: (dailySession._id as any).toString(),
          pointsEarned: 100,
          isDailyChallenge: true
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.points).toBe(200); // 100 + 100
      expect(response.body.data.dailyStreak).toBe(4); // 3 + 1
      expect(response.body.data.lastDailyCompleted).toBeDefined();

      // Verify user was updated in database
      const updatedUser = await User.findByDeviceId(testDeviceId);
      expect(updatedUser?.points).toBe(200);
      expect(updatedUser?.dailyStreak).toBe(4);
      expect(updatedUser?.lastDailyCompleted).toBeDefined();
    });

    it('should return 400 if no session ID provided', async () => {
      const response = await request(app)
        .post('/api/user/stats')
        .set('x-device-id', testDeviceId)
        .send({
          pointsEarned: 50,
          isDailyChallenge: false
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.message).toContain('Session ID is required');
    });

    it('should return 400 if no device ID provided', async () => {
      const response = await request(app)
        .post('/api/user/stats')
        .send({
          sessionId: 'test-session-id',
          pointsEarned: 50,
          isDailyChallenge: false
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('DEVICE_ID_REQUIRED');
    });

    it('should return 404 if user not found', async () => {
      const response = await request(app)
        .post('/api/user/stats')
        .set('x-device-id', 'nonexistent-device')
        .send({
          sessionId: 'test-session-id',
          pointsEarned: 50,
          isDailyChallenge: false
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('USER_NOT_FOUND');
    });

    it('should return 404 if quiz session not found', async () => {
      const response = await request(app)
        .post('/api/user/stats')
        .set('x-device-id', testDeviceId)
        .send({
          sessionId: 'nonexistent-session-id',
          pointsEarned: 50,
          isDailyChallenge: false
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('SESSION_NOT_FOUND');
    });

    it('should return 404 if quiz session does not belong to user', async () => {
      // Create session for different user
      const otherUser = new User({ deviceId: 'other-device' });
      await otherUser.save();

      const otherSession = new QuizSession({
        userId: otherUser._id.toString(),
        title: 'Other User Quiz',
        questions: [],
        answers: [],
        score: 5,
        maxScore: 10,
        status: 'completed',
        isDailyChallenge: false,
        isTimedChallenge: false
      });
      await otherSession.save();

      const response = await request(app)
        .post('/api/user/stats')
        .set('x-device-id', testDeviceId)
        .send({
          sessionId: (otherSession._id as any).toString(),
          pointsEarned: 50,
          isDailyChallenge: false
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('GET /api/user/leaderboard', () => {
    it('should return user leaderboard position', async () => {
      // Create additional users for leaderboard testing
      const user1 = new User({ deviceId: 'user1', points: 200 });
      const user2 = new User({ deviceId: 'user2', points: 150 });
      const user3 = new User({ deviceId: 'user3', points: 120 });
      await user1.save();
      await user2.save();
      await user3.save();

      const response = await request(app)
        .get('/api/user/leaderboard')
        .set('x-device-id', testDeviceId)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.points).toBe(100);
      expect(response.body.data.dailyStreak).toBe(3);
      expect(response.body.data.leaderboards).toBeDefined();
      expect(response.body.data.leaderboards.pointsRank).toBeGreaterThanOrEqual(1);
      expect(response.body.data.leaderboards.totalUsers).toBeGreaterThanOrEqual(4);
    });

    it('should return 400 if no device ID provided', async () => {
      const response = await request(app)
        .get('/api/user/leaderboard')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('DEVICE_ID_REQUIRED');
    });

    it('should return 404 if user not found', async () => {
      const response = await request(app)
        .get('/api/user/leaderboard')
        .set('x-device-id', 'nonexistent-device')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('USER_NOT_FOUND');
    });
  });

  describe('Device identification middleware', () => {
    it('should create user automatically on first request', async () => {
      const newDeviceId = `auto-create-${Date.now()}`;

      const response = await request(app)
        .get('/api/user/profile')
        .set('x-device-id', newDeviceId)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.deviceId).toBe(newDeviceId);
      expect(response.headers['x-device-id']).toBe(newDeviceId);
    });

    it('should handle different device ID sources', async () => {
      // Test header takes precedence
      const response = await request(app)
        .get('/api/user/profile')
        .set('x-device-id', testDeviceId)
        .query({ deviceId: 'query-device-id' })
        .send({ deviceId: 'body-device-id' })
        .expect(200);

      expect(response.body.data.deviceId).toBe(testDeviceId);
    });
  });
});