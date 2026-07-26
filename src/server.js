const app = require('./app');
const { initDb } = require('./db');
require('dotenv').config();

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    console.log('Initializing database schema...');
    await initDb();
    console.log('Database initialized successfully.');

    app.listen(PORT, () => {
      console.log(`ATS API Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
