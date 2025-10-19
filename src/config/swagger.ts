import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import path from 'path';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'QuizQuest API',
      version: '1.0.0',
      description: 'RESTful API for QuizQuest trivia application',
      contact: {
        name: 'QuizQuest Team',
        email: 'support@quizquest.com'
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT'
      }
    },
    servers: [
      {
        url: process.env.API_BASE_URL || 'http://localhost:5000',
        description: 'Development server'
      }
    ],
    components: {
      securitySchemes: {
        DeviceId: {
          type: 'apiKey',
          in: 'header',
          name: 'x-device-id',
          description: 'Device identifier for user recognition'
        }
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            deviceId: {
              type: 'string',
              description: 'Unique device identifier',
              example: 'abc123def456'
            },
            points: {
              type: 'integer',
              description: 'User points',
              example: 1500
            },
            dailyStreak: {
              type: 'integer',
              description: 'Current daily challenge streak',
              example: 5
            },
            lastDailyCompleted: {
              type: 'string',
              format: 'date-time',
              description: 'Last daily challenge completion date',
              example: '2023-12-01T10:30:00Z'
            },
            adsRemoved: {
              type: 'boolean',
              description: 'Whether user has removed ads',
              example: false
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
              description: 'User creation date',
              example: '2023-11-01T15:20:00Z'
            },
            streakStatus: {
              type: 'string',
              enum: ['none', 'completed', 'available', 'expired', 'pending'],
              description: 'Current streak status'
            }
          }
        },
        Question: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Question ID',
              example: '60d21b4667d0d8992e610c85'
            },
            category: {
              type: 'string',
              description: 'Question category',
              example: 'Science: Computers'
            },
            categoryId: {
              type: 'integer',
              description: 'Category ID',
              example: 18
            },
            type: {
              type: 'string',
              enum: ['multiple', 'boolean'],
              description: 'Question type'
            },
            difficulty: {
              type: 'string',
              enum: ['easy', 'medium', 'hard'],
              description: 'Question difficulty'
            },
            question: {
              type: 'string',
              description: 'Question text',
              example: 'What does CPU stand for?'
            },
            correctAnswer: {
              type: 'string',
              description: 'Correct answer',
              example: 'Central Processing Unit'
            },
            incorrectAnswers: {
              type: 'array',
              items: {
                type: 'string'
              },
              description: 'Incorrect answer options',
              example: ['Central Process Unit', 'Computer Personal Unit', 'Central Processor Unit']
            },
            allAnswers: {
              type: 'array',
              items: {
                type: 'string'
              },
              description: 'All possible answers (shuffled)',
              example: ['Central Processing Unit', 'Central Process Unit', 'Computer Personal Unit', 'Central Processor Unit']
            }
          }
        },
        Category: {
          type: 'object',
          properties: {
            id: {
              type: 'integer',
              description: 'Category ID',
              example: 18
            },
            name: {
              type: 'string',
              description: 'Category name',
              example: 'Science: Computers'
            },
            questionCount: {
              type: 'integer',
              description: 'Number of questions in this category',
              example: 150
            },
            isActive: {
              type: 'boolean',
              description: 'Whether category is active',
              example: true
            }
          }
        },
        QuizSession: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Session ID',
              example: '60d21b4667d0d8992e610c86'
            },
            userId: {
              type: 'string',
              description: 'User ID',
              example: '60d21b4667d0d8992e610c85'
            },
            title: {
              type: 'string',
              description: 'Session title',
              example: 'General Knowledge Quiz'
            },
            category: {
              type: 'string',
              description: 'Quiz category',
              example: 'General Knowledge'
            },
            difficulty: {
              type: 'string',
              enum: ['easy', 'medium', 'hard'],
              description: 'Quiz difficulty'
            },
            questions: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Question'
              },
              description: 'Quiz questions'
            },
            score: {
              type: 'integer',
              description: 'Current score',
              example: 7
            },
            maxScore: {
              type: 'integer',
              description: 'Maximum possible score',
              example: 10
            },
            status: {
              type: 'string',
              enum: ['created', 'in-progress', 'completed', 'abandoned'],
              description: 'Session status'
            },
            isDailyChallenge: {
              type: 'boolean',
              description: 'Whether this is a daily challenge',
              example: false
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
              description: 'Session creation date',
              example: '2023-12-01T10:00:00Z'
            }
          }
        },
        QuizStatistics: {
          type: 'object',
          properties: {
            totalQuizzes: {
              type: 'integer',
              description: 'Total number of quizzes taken',
              example: 25
            },
            completedQuizzes: {
              type: 'integer',
              description: 'Number of completed quizzes',
              example: 20
            },
            averageScore: {
              type: 'number',
              format: 'float',
              description: 'Average score percentage',
              example: 75.5
            },
            bestScore: {
              type: 'number',
              format: 'float',
              description: 'Best score achieved',
              example: 95.0
            },
            totalQuestions: {
              type: 'integer',
              description: 'Total questions answered',
              example: 200
            },
            correctAnswers: {
              type: 'integer',
              description: 'Total correct answers',
              example: 150
            },
            averageTimePerQuestion: {
              type: 'number',
              format: 'float',
              description: 'Average time per question in seconds',
              example: 12.5
            },
            favoriteCategory: {
              $ref: '#/components/schemas/Category'
            },
            improvementStreak: {
              type: 'integer',
              description: 'Current improvement streak',
              example: 3
            }
          }
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false
            },
            error: {
              type: 'object',
              properties: {
                code: {
                  type: 'string',
                  description: 'Error code',
                  example: 'DEVICE_ID_REQUIRED'
                },
                message: {
                  type: 'string',
                  description: 'Error message',
                  example: 'Device ID is required'
                },
                details: {
                  type: 'object',
                  description: 'Additional error details'
                }
              },
              required: ['code', 'message']
            }
          }
        },
        SuccessResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true
            },
            data: {
              type: 'object',
              description: 'Response data'
            },
            meta: {
              type: 'object',
              properties: {
                total: {
                  type: 'integer',
                  description: 'Total items'
                },
                page: {
                  type: 'integer',
                  description: 'Current page'
                },
                limit: {
                  type: 'integer',
                  description: 'Items per page'
                },
                hasMore: {
                  type: 'boolean',
                  description: 'Whether more items are available'
                }
              }
            }
          }
        }
      }
    },
    tags: [
      {
        name: 'Quiz',
        description: 'Quiz operations'
      },
      {
        name: 'User',
        description: 'User management and statistics'
      },
      {
        name: 'Daily Challenge',
        description: 'Daily challenge operations'
      }
    ]
  },
  apis: [
    path.join(__dirname, '../routes/*.ts'),
    path.join(__dirname, '../controllers/*.ts'),
    path.join(__dirname, '../server.ts')
  ]
};

const specs = swaggerJsdoc(options);

export { swaggerUi, specs };