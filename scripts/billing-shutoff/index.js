const functions = require('@google-cloud/functions-framework');

const { handleBudgetMessage } = require('./shutoff');

functions.cloudEvent('billingShutoff', (event) =>
  handleBudgetMessage(event.data?.message?.data, { project: process.env.SHUTOFF_PROJECT }),
);
