// Cucumber.js configuration of the end-to-end scenarios (npm run e2e): features in e2e/features, steps and the
// Screenplay layer in TypeScript, run through tsx (NODE_OPTIONS=--import tsx, set by the npm script).
// Feature files given on the command line (npm run e2e -- e2e/features/login.feature) are added to the configured
// ones: the configured ones apply only when none is given.
const featuresGiven = process.argv.some((arg) => /\.feature(:\d+)*$/.test(arg));

export default {
  paths: featuresGiven ? [] : ['e2e/features/**/*.feature'],
  import: ['e2e/support/**/*.ts', 'e2e/steps/**/*.ts'],
  format: ['@serenity-js/cucumber', 'html:target/cucumber/frontend.html'],
  formatOptions: { snippetInterface: 'async-await' },
};
