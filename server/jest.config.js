export default {
  testEnvironment: 'node',
  transform: {}, // native ES modules, no Babel
  setupFiles: ['<rootDir>/tests/helpers/setupEnv.js'],
  testTimeout: 60000, // generous: starting an in-memory MongoDB can be slow on a busy machine
};
