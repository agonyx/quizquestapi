import { Router } from 'express';
import { UserController } from '../controllers/UserController';

const router = Router();
const userController = new UserController();

/**
 * @swagger
 * /api/user/profile:
 *   get:
 *     summary: Get user profile
 *     description: Retrieve user profile information including statistics
 *     tags: [User]
 *     security:
 *       - DeviceId: []
 *     responses:
 *       200:
 *         description: User profile retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Device ID required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/profile', userController.getUserProfile.bind(userController));

/**
 * @swagger
 * /api/user/stats:
 *   get:
 *     summary: Get user statistics
 *     description: Retrieve detailed user statistics and performance metrics
 *     tags: [User]
 *     security:
 *       - DeviceId: []
 *     responses:
 *       200:
 *         description: User statistics retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/QuizStatistics'
 *       400:
 *         description: Device ID required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/stats', userController.getUserStatistics.bind(userController));

/**
 * @swagger
 * /api/user/stats:
 *   post:
 *     summary: Update user statistics
 *     description: Update user statistics after completing a quiz
 *     tags: [User]
 *     security:
 *       - DeviceId: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - sessionId
 *             properties:
 *               sessionId:
 *                 type: string
 *                 description: Quiz session ID
 *                 example: '60d21b4667d0d8992e610c86'
 *               pointsEarned:
 *                 type: integer
 *                 description: Points earned from the quiz
 *                 example: 100
 *               isDailyChallenge:
 *                 type: boolean
 *                 description: Whether this was a daily challenge
 *                 example: false
 *     responses:
 *       200:
 *         description: User statistics updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     points:
 *                       type: integer
 *                       example: 1600
 *                     dailyStreak:
 *                       type: integer
 *                       example: 6
 *                     lastDailyCompleted:
 *                       type: string
 *                       format: date-time
 *                     streakStatus:
 *                       type: string
 *                       enum: ['none', 'completed', 'available', 'expired', 'pending']
 *                     statistics:
 *                       $ref: '#/components/schemas/QuizStatistics'
 *       400:
 *         description: Validation error or device ID required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: User or session not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/stats', userController.updateUserStatistics.bind(userController));

/**
 * @swagger
 * /api/user/leaderboard:
 *   get:
 *     summary: Get user leaderboard position
 *     description: Retrieve user's position on global leaderboards
 *     tags: [User]
 *     security:
 *       - DeviceId: []
 *     responses:
 *       200:
 *         description: Leaderboard position retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     points:
 *                       type: integer
 *                       example: 1500
 *                     dailyStreak:
 *                       type: integer
 *                       example: 5
 *                     leaderboards:
 *                       type: object
 *                       properties:
 *                         pointsRank:
 *                           type: integer
 *                           nullable: true
 *                           description: User's rank in points leaderboard
 *                           example: 25
 *                         streakRank:
 *                           type: integer
 *                           nullable: true
 *                           description: User's rank in streak leaderboard
 *                           example: 10
 *                         totalUsers:
 *                           type: integer
 *                           description: Total number of users in the system
 *                           example: 1000
 *       400:
 *         description: Device ID required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/leaderboard', userController.getUserLeaderboardPosition.bind(userController));

export default router;