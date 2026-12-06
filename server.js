
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB } = require("./config/db");

const app = express();
const PORT = process.env.PORT || 3000;

let db;

// Logger middleware
app.use((req, res, next) => {
    console.log(`${req.method} ${req.originalUrl}`);
    next();
});

// Middleware
app.use(cors());
app.use(express.json());

app.use("/images", express.static(
    require("path").join(__dirname, "public", "images")
));

app.use("/images", (req, res) => {
    res.status(404).json({
        message: "Image not found"
    });
});

// Home route
app.get("/", (req, res) => {
    res.json({
        message: "AfterSchool Hub API is running!"
    });
});

 

app.get("/lessons", async (req, res) => {
    try {
        const search = String(req.query.search || "")
            .trim()
            .toLowerCase();

        const filter = {};
        let cart = [];

        if (req.query.teacherId) {
            const teacherId = Number(req.query.teacherId);

            if (!Number.isInteger(teacherId) || teacherId < 1) {
                return res.status(400).json({
                    message: "Invalid teacher ID"
                });
            }

            filter.teacherId = teacherId;
        }

        if (req.query.cart) {
            try {
                cart = JSON.parse(req.query.cart);

                if (!Array.isArray(cart) || !cart.every(item =>
                    item &&
                    Number.isInteger(item.lessonId) &&
                    Number.isInteger(item.quantity) &&
                    item.quantity > 0
                )) {
                    throw new Error("Invalid cart");
                }
            } catch {
                return res.status(400).json({
                    message: "Invalid cart information"
                });
            }
        }

        let lessons = await db
            .collection("lesson")
            .find(filter)
            .toArray();

        if (search) {
            lessons = lessons.filter(lesson => {
                const item = cart.find(
                    item => item.lessonId === lesson.id
                );

                const space = Math.max(
                    0,
                    lesson.space - (item ? item.quantity : 0)
                );

                return [
                    lesson.topic,
                    lesson.location,
                    lesson.price,
                    space
                ].some(value =>
                    String(value).toLowerCase().includes(search)
                );
            });
        }

        res.json(lessons);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to retrieve lessons"
        });
    }
});


app.get("/teachers", async (req, res) => {
    try {
        const teachers = await db
            .collection("teacher")
            .find({})
            .sort({ firstName: 1 })
            .toArray();

        res.json(teachers);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to retrieve teachers"
        });
    }
});

app.post("/orders", async (req, res) => {
    try {
        const { name, phone, lessons, total } = req.body;

        if (
            typeof name !== "string" ||
            !/^[A-Za-z]+$/.test(name) ||
            typeof phone !== "string" ||
            !/^[0-9]+$/.test(phone) ||
            !Array.isArray(lessons) ||
            lessons.length === 0 ||
            !lessons.every(item =>
                Number.isInteger(item.lessonId) &&
                Number.isInteger(item.quantity) &&
                item.quantity > 0
            )
        ) {
            return res.status(400).json({
                message: "Invalid order information"
            });
        }

        const order = {
            name,
            phone,
            lessons,
            total,
            createdAt: new Date()
        };

        const result = await db
            .collection("order")
            .insertOne(order);

        res.status(201).json({
            message: "Order submitted successfully",
            orderId: result.insertedId
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to submit order"
        });
    }
});

// PUT update a lesson
app.put("/lessons/:id", async (req, res) => {
    try {
        const lessonId = Number(req.params.id);

        if (!Number.isInteger(lessonId)) {
            return res.status(400).json({
                message: "Invalid lesson ID"
            });
        }

        const allowedFields = [
            "topic",
            "location",
            "price",
            "space",
            "icon",
            "teacherId"
        ];

        const updates = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "No valid fields to update"
            });
        }

        if (
            updates.space !== undefined &&
            (!Number.isInteger(updates.space) ||
            updates.space < 0)
        ) {
            return res.status(400).json({
                message: "Invalid lesson space"
            });
        }

        const result = await db
            .collection("lesson")
            .updateOne(
                { id: lessonId },
                { $set: updates }
            );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                message: "Lesson not found"
            });
        }

        res.status(200).json({
            message: "Lesson updated successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to update lesson"
        });
    }
});

// Connect to MongoDB and start server
async function startServer() {
    try {
        db = await connectDB();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {
        console.error(
            "Server startup failed:",
            error.message
        );

        process.exit(1);
    }
}

startServer();
