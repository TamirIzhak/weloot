// The app tour: tour.js guest|account|swap OUTPUT_DIR. Screenshots and texts of each step go to OUTPUT_DIR.
const { finish } = require('./phone');

const TOURS = { guest: './guest', account: './account', swap: './swap' };

require(TOURS[process.argv[2]])()
  .catch((error) => {
    console.log(error.message);
    process.exitCode = 1;
  })
  .then(finish);
