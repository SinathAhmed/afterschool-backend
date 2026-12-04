
require('dotenv').config()

const { MongoClient } = require('mongodb')

let client
let database

async function connectDB() {
  if (database) {
    return database
  }

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing')
  }

  client = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000
  })

  await client.connect()

  database = client.db(process.env.DB_NAME || 'afterschool_hub')

  await database.command({ ping: 1 })

  console.log('MongoDB Atlas connected successfully')

  return database
}

async function closeDB() {
  if (client) {
    await client.close()
    client = null
    database = null
  }
}

module.exports = { connectDB, closeDB }
