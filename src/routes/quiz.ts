import { Router } from 'express';
import QuizController from '../controllers/QuizController';

const router = Router();
const quizController = new QuizController();

// Question routes
router.get('/questions', quizController.getQuestions.bind(quizController));
router.get('/categories', quizController.getCategories.bind(quizController));
router.get('/categories/:id/questions', quizController.getCategoryQuestions.bind(quizController));

// Daily challenge routes
router.get('/daily-challenge', quizController.getDailyChallenge.bind(quizController));

/**
 * @swagger
 * /api/quiz/daily:
 *   get:
 *     summary: Get daily 10-question challenge
 *     description: Retrieve a simplified daily challenge with 10 questions
 *     tags: [Daily Challenge]
 *     parameters:
 *       - in: query
 *         name: timezone
 *         schema:
 *           type: string
 *           example: "America/New_York"
 *         description: User's timezone for date calculation (defaults to UTC)
 *       - in: query
 *         name: date
 *         schema:
 *           type: string
 *           format: date
 *           example: "2023-12-01"
 *         description: Specific date to get challenge for (defaults to today)
 *     responses:
 *       200:
 *         description: Daily challenge questions retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Question'
 *                 meta:
 *                   type: object
 *                   properties:
 *                     timezone:
 *                       type: string
 *                       example: "America/New_York"
 *                     date:
 *                       type: string
 *                       example: "2023-12-01"
 *                     title:
 *                       type: string
 *                       example: "Daily Challenge - Mixed Categories"
 *                     category:
 *                       type: string
 *                       example: "Mixed"
 *                     categoryId:
 *                       type: integer
 *                       example: 0
 *                     difficulty:
 *                       type: string
 *                       enum: ['easy', 'medium', 'hard']
 *                       example: "medium"
 *                     questionCount:
 *                       type: integer
 *                       example: 10
 *                     timeLimit:
 *                       type: integer
 *                       example: 300
 *       400:
 *         description: Invalid timezone format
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
router.get('/daily', quizController.getDailyQuestions.bind(quizController));

// Quiz session routes
router.get('/sessions', quizController.getUserQuizSessions.bind(quizController));
router.post('/sessions', quizController.createQuizSession.bind(quizController));
router.get('/sessions/:id', quizController.getQuizSession.bind(quizController));
router.post('/sessions/:id/start', quizController.startQuizSession.bind(quizController));
router.post('/sessions/:id/answer', quizController.submitAnswer.bind(quizController));
router.post('/sessions/:id/complete', quizController.completeQuizSession.bind(quizController));

// Leaderboard routes
router.get('/leaderboard', quizController.getLeaderboard.bind(quizController));

export default router;