# QuizQuest API

A robust Node.js and Express backend API for the QuizQuest trivia application, providing comprehensive question management, user sessions, daily challenges, and category-based quiz functionality with MongoDB data persistence.

## 🚀 Features

- **Question Management**: Fetch trivia questions with advanced filtering (amount, category, difficulty)
- **Daily Challenges**: Intelligent caching system for daily quiz challenges
- **User Sessions**: Complete quiz session tracking and result management
- **Device Identification**: Anonymous user identification via device fingerprinting
- **Category Management**: Comprehensive quiz categories and question filtering
- **Leaderboards**: User ranking and competitive features
- **API Documentation**: Auto-generated Swagger/OpenAPI documentation
- **Security**: Rate limiting, CORS, and security headers

## 🛠 Technology Stack

### Core Framework
- **Node.js** - JavaScript runtime environment
- **Express** 4.18.2 - Web application framework
- **TypeScript** 5.3.2 - Type-safe JavaScript development

### Database & ODM
- **MongoDB** - NoSQL document database
- **Mongoose** 8.19.1 - MongoDB object modeling for Node.js

### API Documentation & Security
- **Swagger/OpenAPI** - API documentation with swagger-ui-express
- **Helmet** - Security header middleware
- **CORS** - Cross-Origin Resource Sharing
- **Express Rate Limiting** - API rate limiting protection

### External Services
- **Trivia API Integration** - External trivia question service
- **Multiple AI Provider Support** - Configurable AI services for enhanced features

### Development & Testing
- **Jest** - Testing framework
- **Supertest** - HTTP assertion testing for Express
- **ESLint** - Code linting and style checking
- **Prettier** - Code formatting
- **Docker** - Containerization support

## 📋 Prerequisites

### Development Environment Requirements
- **Node.js** >= 18.0.0
- **MongoDB** instance (local or cloud)
- **npm** >= 8.0.0

### Environment Variables
Create a `.env` file from `.env.example`:

```bash
# Database
MONGODB_URI="mongodb://localhost:27017/quizquest"
MONGODB_TEST_URI="mongodb://localhost:27017/quizquest_test"

# API Keys (choose at least one)
ANTHROPIC_API_KEY="your_anthropic_api_key_here"
PERPLEXITY_API_KEY="your_perplexity_api_key_here"
OPENAI_API_KEY="your_openai_api_key_here"
GOOGLE_API_KEY="your_google_api_key_here"
XAI_API_KEY="your_xai_api_key_here"
OPENROUTER_API_KEY="your_openrouter_api_key_here"
MISTRAL_API_KEY="your_mistral_api_key_here"
```

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/agonyx/quizquestapi.git
cd quizquestapi
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Setup

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your configuration
# Add your MongoDB URI and API keys
```

### 4. Start Development Server

```bash
# Development with hot reload
npm run dev

# Production build
npm run build
npm start
```

The API will be available at `http://localhost:3000`

### 5. Access API Documentation

Once the server is running, visit:
- **Swagger UI**: `http://localhost:3000/api-docs`
- **Health Check**: `http://localhost:3000/health`

## 📱 Available Scripts

```bash
# Development
npm run dev                 # Start development server with hot reload
npm start                   # Start production server
npm run build              # Build TypeScript to JavaScript

# Testing
npm test                   # Run tests once
npm run test:watch        # Run tests in watch mode
npm run test:coverage     # Generate coverage report
npm run test:ci           # CI testing (no watch)

# Linting
npm run lint              # Check code style
npm run lint:fix          # Fix auto-fixable lint issues
```

## 🏗 Project Structure

```
quizquest-api/
├── src/
│   ├── config/                 # Configuration files
│   │   └── swagger.ts          # Swagger/OpenAPI documentation setup
│   ├── controllers/            # Request handlers
│   │   ├── QuizController.ts   # Quiz-related endpoints
│   │   └── UserController.ts   # User-related endpoints
│   ├── database/               # Database configuration and models
│   │   ├── connection.ts       # MongoDB connection setup
│   │   ├── index.ts            # Database exports
│   │   └── models/             # Mongoose data models
│   │       ├── User.ts         # User schema and model
│   │       ├── Question.ts     # Question schema and model
│   │       ├── Category.ts     # Category schema and model
│   │       └── QuizSession.ts  # Quiz session schema and model
│   ├── middleware/             # Express middleware
│   │   └── deviceIdentification.ts # Device fingerprinting
│   ├── routes/                 # API route definitions
│   │   ├── quiz.ts             # Quiz-related routes
│   │   └── user.ts             # User-related routes
│   ├── services/               # Business logic services
│   │   ├── TriviaService.ts    # External trivia API integration
│   │   └── DailyChallengeCache.ts # Daily challenge caching
│   ├── types/                  # TypeScript type definitions
│   │   └── quiz.ts             # Quiz-related types
│   ├── tests/                  # Test files
│   │   ├── controllers/        # Controller tests
│   │   └── services/           # Service tests
│   └── server.ts               # Express app entry point
├── tests/                      # Additional test files
│   ├── database/               # Database-related tests
│   └── setup.ts                # Test setup utilities
├── docker-compose.yml          # Docker configuration
├── package.json                # Dependencies and scripts
├── tsconfig.json              # TypeScript configuration
└── README.md                  # This file
```

## 🎮 API Endpoints

### Quiz Management

#### Get Questions
```http
GET /api/quiz/questions?amount=10&category=9&difficulty=easy
```

#### Get Daily Challenge
```http
GET /api/quiz/daily
```

#### Submit Quiz Session
```http
POST /api/quiz/session
Content-Type: application/json

{
  "sessionId": "uuid",
  "answers": [1, 2, 3, 4],
  "timeSpent": 120,
  "category": "science"
}
```

### User Management

#### Get User Profile
```http
GET /api/user/profile/:userId
```

#### Update User Stats
```http
PUT /api/user/stats/:userId
Content-Type: application/json

{
  "quizScore": 85,
  "timeSpent": 120,
  "category": "science"
}
```

### Categories

#### Get Categories
```http
GET /api/quiz/categories
```

### Leaderboard

#### Get Leaderboard
```http
GET /api/quiz/leaderboard?category=science&limit=10
```

## 🔧 Database Schema

### User Model
```typescript
interface User {
  _id: ObjectId;
  deviceId: string;
  username?: string;
  email?: string;
  statistics: {
    totalQuizzes: number;
    averageScore: number;
    totalTimeSpent: number;
    categoryScores: Map<string, number>;
  };
  achievements: string[];
  createdAt: Date;
  updatedAt: Date;
}
```

### Question Model
```typescript
interface Question {
  _id: ObjectId;
  question: string;
  correctAnswer: string;
  incorrectAnswers: string[];
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  type: 'multiple' | 'boolean';
  externalId?: string;
  source: 'trivia-api' | 'custom';
}
```

### QuizSession Model
```typescript
interface QuizSession {
  _id: ObjectId;
  userId: ObjectId;
  questions: ObjectId[];
  answers: number[];
  score: number;
  totalQuestions: number;
  timeSpent: number;
  category?: string;
  difficulty?: string;
  completedAt: Date;
  isDailyChallenge: boolean;
}
```

## 🧪 Testing

### Test Structure
```
src/
├── tests/
│   ├── controllers/           # Controller unit tests
│   │   ├── QuizController.test.ts
│   │   ├── QuizDaily.test.ts
│   │   └── UserController.test.ts
│   └── services/              # Service unit tests
│       ├── DailyChallengeCache.test.ts
│       └── TriviaService.test.ts
├── tests/
│   ├── database/              # Database integration tests
│   │   ├── connection.test.ts
│   │   └── user.test.ts
│   └── setup.ts               # Test configuration
```

### Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage

# Run tests for CI
npm run test:ci
```

### Test Coverage
- **Unit Tests**: Individual controller and service testing
- **Integration Tests**: API endpoint testing with Supertest
- **Database Tests**: Model validation and database operations
- **Coverage Goal**: Minimum 80% for critical code paths

## 🔒 Security Features

### Implemented Security Measures
- **Rate Limiting**: Prevent API abuse and DDoS attacks
- **CORS Configuration**: Cross-origin request protection
- **Security Headers**: Helmet middleware for secure headers
- **Input Validation**: Request payload validation
- **Device Fingerprinting**: Anonymous user identification

### Environment Security
- **Environment Variables**: Sensitive data in `.env` file
- **API Key Management**: Support for multiple AI service providers
- **Database Security**: Connection string management

## 📊 Performance Features

### Caching Strategy
- **Daily Challenge Cache**: Redis-like caching for daily quizzes
- **Question Caching**: Temporary caching for frequently accessed questions
- **Session Management**: Efficient session data handling

### Database Optimization
- **MongoDB Indexing**: Optimized queries for common operations
- **Connection Pooling**: Efficient database connection management
- **Schema Design**: Optimized for quiz application patterns

## 🐳 Docker Support

### Docker Compose
```bash
# Start with MongoDB
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Docker Configuration
- **Multi-stage build** for optimized production images
- **MongoDB container** for development database
- **Environment variables** through Docker secrets

## 🚀 Deployment

### Production Setup
1. **Environment Variables**: Configure production `.env` file
2. **Database**: Set up MongoDB Atlas or hosted MongoDB
3. **Build**: Run `npm run build`
4. **Start**: Use `npm start` for production server

### Recommended Hosting
- **AWS EC2**: Linux server with PM2 process manager
- **Heroku**: Easy deployment with PostgreSQL/MongoDB add-ons
- **DigitalOcean**: App Platform or Droplet with Docker
- **Azure**: Container Instances or App Service

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Add tests for new functionality
4. Ensure all tests pass (`npm test`)
5. Commit your changes (`git commit -m 'Add some amazing feature'`)
6. Push to the branch (`git push origin feature/amazing-feature`)
7. Open a Pull Request

### Development Guidelines
- Follow TypeScript strict mode conventions
- Add comprehensive tests for new features
- Update API documentation for new endpoints
- Ensure code coverage remains above 80%
- Follow ESLint and Prettier configurations

## 📄 API Documentation

### Swagger/OpenAPI
- **Interactive Documentation**: Available at `/api-docs`
- **Schema Definitions**: Complete API schema documentation
- **Testing Interface**: Built-in API testing capabilities

### API Standards
- **RESTful Design**: Follow REST conventions
- **Consistent Responses**: Standardized response format
- **Error Handling**: Comprehensive error response structure
- **HTTP Status Codes**: Proper status code usage

## 🔗 Related Repositories

- **[QuizQuest Mobile](https://github.com/agonyx/quizquestmobile)** - React Native mobile application
- **[QuizQuest Web](https://github.com/agonyx/quizquestweb)** - Web application (if available)

## 📞 Support

For support, questions, or feature requests:
- Open an issue on the GitHub repository
- Check the API documentation at `/api-docs`
- Review the test files for usage examples

## 🗺 Roadmap

- [ ] GraphQL API alternative
- [ ] Real-time quiz functionality with WebSockets
- [ ] Advanced analytics and reporting
- [ ] Multi-language support
- [ ] Custom quiz creation API
- [ ] Social features and multiplayer support
- [ ] Advanced caching with Redis
- [ ] Microservices architecture migration

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

Built with ❤️ using Node.js, Express, and TypeScript