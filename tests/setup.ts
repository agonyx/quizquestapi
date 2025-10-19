import dotenv from 'dotenv';

// Load environment variables for testing
dotenv.config({ path: '.env.test' });

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/quizquest_test';

// Increase timeout for database operations
jest.setTimeout(30000);

// Global test setup
beforeAll(() => {
  // Suppress console logs during tests unless in verbose mode
  if (!process.env.TEST_VERBOSE) {
    console.log = jest.fn();
    console.info = jest.fn();
    console.warn = jest.fn();
  }
});

// Global test cleanup
afterAll(() => {
  // Restore console methods
  if (!process.env.TEST_VERBOSE) {
    jest.restoreAllMocks();
  }
});