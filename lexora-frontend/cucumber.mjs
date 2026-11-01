// Cucumber.js configuration of the end-to-end scenarios (npm run e2e): features in e2e/features, steps and the
// Screenplay layer in TypeScript, run through tsx (NODE_OPTIONS=--import tsx, set by the npm script).
export default {
  paths: ['e2e/features/**/*.feature'],
  import: ['e2e/support/**/*.ts', 'e2e/steps/**/*.ts'],
  format: ['@serenity-js/cucumber', 'html:target/cucumber/frontend.html'],
  formatOptions: { snippetInterface: 'async-await' },
};
