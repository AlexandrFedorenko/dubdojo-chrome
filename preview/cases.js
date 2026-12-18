(function (root) {
  const cases = [
    'Run npm run build, then check the output directory.',
    'Do not deploy the CDK stack until both tests pass.',
    'The S3 bucket expires objects after 30 days, not 13.',
    'In React, useEffect runs after the component renders.',
    'Set API_TIMEOUT_MS to 2500 and leave the default region unchanged.',
    'Use `aria-label` for the icon button and keep the focus ring visible.',
    'Send a GET request to `/api/health` and expect HTTP 200.',
    'If the API returns HTTP 429, wait 10 seconds before retrying.',
    'Create an index on `user_id` before running the migration.',
    'Roll back the transaction if either update fails.',
    'Keep the service on 127.0.0.1:11434.',
    'In GitHub Actions, run `npm test` before building the release.',
    'Use the staging environment and leave production unchanged.',
    'The median latency fell from 120 milliseconds to 85 milliseconds.',
    'Split the dataset into 80 percent training and 20 percent validation.',
    'Use a read-only token and rotate it every 90 days.',
  ];
  root.DubDojoCases = cases;
  if (typeof module !== 'undefined') module.exports = cases;
})(globalThis);
