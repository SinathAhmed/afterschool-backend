
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB } = require("./config/db");

const app = express();
app.disable("x-powered-by");
const PORT = process.env.PORT || 3000;

let db;


app.use((req, res, next) => {
    console.log(`${req.method} ${req.originalUrl}`);
    next();
});


const allowedOrigins = (
    process.env.CORS_ORIGINS ||
    "http://localhost:5173,http://127.0.0.1:5173"
)
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT"],
    allowedHeaders: ["Content-Type"]
}));

app.use(express.json());

app.use("/images", express.static(
    require("path").join(__dirname, "public", "images")
));

app.use("/images", (req, res) => {
    res.status(404).json({
        message: "Image not found"
    });
});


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
        const { name, phone, lessons, total } = req.body || {};

        if (
            typeof name !== "string" ||
            !/^[A-Za-z]+$/.test(name) ||
            typeof phone !== "string" ||
            !/^[0-9]+$/.test(phone) ||
            !Array.isArray(lessons) ||
            lessons.length === 0 ||
            !lessons.every(item =>
                item &&
                Number.isSafeInteger(item.lessonId) &&
                item.lessonId > 0 &&
                Number.isSafeInteger(item.quantity) &&
                item.quantity > 0
            ) ||
            typeof total !== "number" ||
            !Number.isFinite(total) ||
            total < 0
        ) {
            return res.status(400).json({
                message: "Invalid order information"
            });
        }

        const lessonIds = lessons.map(item => item.lessonId);

        if (new Set(lessonIds).size !== lessonIds.length) {
            return res.status(400).json({
                message: "Duplicate lesson IDs are not allowed"
            });
        }

        const storedLessons = await db
            .collection("lesson")
            .find({ id: { $in: lessonIds } })
            .toArray();

        let expectedTotal = 0;

        for (const item of lessons) {
            const lesson = storedLessons.find(
                lesson => lesson.id === item.lessonId
            );

            if (!lesson) {
                return res.status(404).json({
                    message: "Lesson not found"
                });
            }

            if (lesson.space < item.quantity) {
                return res.status(409).json({
                    message: "Not enough spaces for " + lesson.topic
                });
            }

            expectedTotal += lesson.price * item.quantity;
        }

        if (!Number.isFinite(expectedTotal) ||
            Math.abs(total - expectedTotal) > 0.000001) {
            return res.status(400).json({
                message: "Invalid order total"
            });
        }

        const order = {
            name,
            phone,
            lessons: lessons.map(item => ({
                lessonId: item.lessonId,
                quantity: item.quantity
            })),
            total: expectedTotal,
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




app.put("/lessons/:id", async (req, res) => {
    try {
        const lessonId = Number(req.params.id);

        if (!Number.isSafeInteger(lessonId) || lessonId < 1) {
            return res.status(400).json({
                message: "Invalid lesson ID"
            });
        }

        const body = req.body;

        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return res.status(400).json({
                message: "Invalid update information"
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

        const fields = Object.keys(body);

        if (fields.length === 0) {
            return res.status(400).json({
                message: "No valid fields to update"
            });
        }

        if (fields.some(field => !allowedFields.includes(field))) {
            return res.status(400).json({
                message: "Invalid update field"
            });
        }

        const updates = {};

        for (const field of fields) {
            updates[field] = body[field];
        }

        for (const field of ["topic", "location"]) {
            if (
                fields.includes(field) &&
                (
                    typeof updates[field] !== "string" ||
                    updates[field].trim().length === 0 ||
                    updates[field].trim().length > 100
                )
            ) {
                return res.status(400).json({
                    message: "Invalid lesson " + field
                });
            }

            if (fields.includes(field)) {
                updates[field] = updates[field].trim();
            }
        }

        if (
            fields.includes("price") &&
            (
                typeof updates.price !== "number" ||
                !Number.isFinite(updates.price) ||
                updates.price < 0
            )
        ) {
            return res.status(400).json({
                message: "Invalid lesson price"
            });
        }

        if (
            fields.includes("space") &&
            (
                !Number.isSafeInteger(updates.space) ||
                updates.space < 0
            )
        ) {
            return res.status(400).json({
                message: "Invalid lesson space"
            });
        }

        if (
            fields.includes("icon") &&
            (
                typeof updates.icon !== "string" ||
                !/^fa-[a-z0-9-]+$/.test(updates.icon) ||
                updates.icon.length > 100
            )
        ) {
            return res.status(400).json({
                message: "Invalid lesson icon"
            });
        }

        if (fields.includes("teacherId")) {
            if (
                !Number.isSafeInteger(updates.teacherId) ||
                updates.teacherId < 1
            ) {
                return res.status(400).json({
                    message: "Invalid teacher ID"
                });
            }

            const teacher = await db
                .collection("teacher")
                .findOne({ id: updates.teacherId });

            if (!teacher) {
                return res.status(404).json({
                    message: "Teacher not found"
                });
            }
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



app.get("/enrolment/:lessonid", async (req, res) => {
    try {
        const lessonId = Number(req.params.lessonid);

        if (!Number.isInteger(lessonId) || lessonId < 1) {
            return res.status(400).json({
                message: "Invalid lesson ID"
            });
        }

        const lesson = await db
            .collection("lesson")
            .findOne({ id: lessonId });

        if (!lesson) {
            return res.status(404).json({
                message: "Lesson not found"
            });
        }

        const result = await db
            .collection("order")
            .aggregate([
                {
                    $unwind: "$lessons"
                },
                {
                    $match: {
                        "lessons.lessonId": lessonId
                    }
                },
                {
                    $group: {
                        _id: null,
                        enrolment: {
                            $sum: "$lessons.quantity"
                        }
                    }
                }
            ])
            .toArray();

        res.json({
            lessonId,
            topic: lesson.topic,
            enrolment: result.length > 0
                ? result[0].enrolment
                : 0
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to retrieve enrolment"
        });
    }
});


async function startServer() {
    try {
        db = await connectDB();

        app.listen(PORT, "0.0.0.0", () => {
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
