const webpush = require('web-push');
const k = webpush.generateVAPIDKeys();
console.log(JSON.stringify(k));
