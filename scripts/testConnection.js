
const { connectDB, closeDB } = require('../config/db')

async function testConnection() {
  try {
    const db = await connectDB()

    console.log(`Database name: ${db.databaseName}`)
    console.log('Database connection test passed')
  } catch (error) {
    console.error('Connection failed:', error.message)
    process.exitCode = 1
  } finally {
    await closeDB()
  }
}

testConnection()
