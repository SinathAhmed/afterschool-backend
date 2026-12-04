
const { connectDB, closeDB } = require('../config/db')
const lessons = require('../data/lessons')
const teachers = require('../data/teachers')

async function seedDatabase() {
  try {
    const db = await connectDB()

    const lessonCollection = db.collection('lesson')
    const teacherCollection = db.collection('teacher')
    const orderCollection = db.collection('order')

    await lessonCollection.createIndex(
      { id: 1 },
      { unique: true }
    )

    await teacherCollection.createIndex(
      { id: 1 },
      { unique: true }
    )

    await lessonCollection.createIndex(
      { teacherId: 1 }
    )

    await orderCollection.createIndex(
      { 'lessons.lessonId': 1 }
    )

    for (const teacher of teachers) {
      await teacherCollection.updateOne(
        { id: teacher.id },
        { $setOnInsert: teacher },
        { upsert: true }
      )
    }

    for (const lesson of lessons) {
      await lessonCollection.updateOne(
        { id: lesson.id },
        { $setOnInsert: lesson },
        { upsert: true }
      )
    }

    const lessonCount = await lessonCollection.countDocuments()
    const teacherCount = await teacherCollection.countDocuments()
    const orderCount = await orderCollection.countDocuments()

    console.log('Database seeded successfully')
    console.log(`Lessons: ${lessonCount}`)
    console.log(`Teachers: ${teacherCount}`)
    console.log(`Orders: ${orderCount}`)
  } catch (error) {
    console.error('Database seeding failed:', error.message)
    process.exitCode = 1
  } finally {
    await closeDB()
  }
}

seedDatabase()
