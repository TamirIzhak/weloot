// The app tour: tour.js guest|account OUTPUT_DIR. Screenshots and texts of each step go to OUTPUT_DIR.
const { finish } = require('./phone');

const TOURS = { guest: './guest', account: './account' };

require(TOURS[process.argv[2]])().then(finish);
