// record.js uses the system Google Chrome (resolved in record.js via
// executablePath), so puppeteer does not need to download its own ~150 MB
// browser. This makes `npm install` fast and avoids the flaky download.
module.exports = { skipDownload: true };
