const mongoose = require('mongoose');

module.exports = function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mern_analyzer';
  mongoose.connect(uri)
    .then(() => {
        console.log("Connected to mongodb");
    })
    .catch(err => console.log(`Failed to connect to database ${err}`));
};
