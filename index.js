import express from "express"
import cors from "cors"
import "dotenv/config"
import { MongoClient, ObjectId } from "mongodb"
import { createRemoteJWKSet, jwtVerify } from "jose";

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware \\
app.use(cors());
app.use(express.json());
const verifyToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if(!authHeader){
        return res.status(401).send({message: "Unauthorized Access!"})
    }
    const token = authHeader.split(" ")[1];
    if(!token){
        return res.status(401).send({message: "Unauthorized Access!"})
    }
    const JWKS = createRemoteJWKSet(new URL("https://studio-space-bd.vercel.app/api/auth/jwks"))

    try{
        const {payload} = await jwtVerify(token, JWKS)
        next()
    }
    catch(error){
        res.status(401).send({message: "Unauthorized Access!"})
    }
}

// MongoDB Connection \\
const client = new MongoClient(process.env.MongoDB_URI);

export async function connectToMongoDB() {
    try {
        await client.connect();
        return client;
    } catch (error) {
        console.error("Error connecting to MongoDB:", error);
        throw error;
    }
}

const connectedClient = await connectToMongoDB();
const db = connectedClient.db("StudioSpace");
const studios = db.collection("studios");
const bookings = db.collection("bookings");

await bookings.createIndex(
    {
        "booker.email": 1,
        studioId: 1,
    },
    {
        unique: true,
    }
);

app.get("/", (req, res) => {
    res.send("Hello World")
})
// Get all studios \\
app.get("/studios", async (req, res) => {
    try {
        const { category } = req.query;

        const filter = category
            ? { category: category }
            : {};

        const allStudios = await studios.find(filter).toArray();

        res.send(allStudios)

    } catch (error) {
        res.send(error.message)
    }
});
// POST a new studio \\
app.post("/studios", verifyToken, async (req, res) => {
    const newStudio = req.body;
    const result = await studios.insertOne(newStudio);
    res.send(result);
})


// Get bookings by user email \\
app.get("/bookings/my-bookings", verifyToken, async (req, res) => {
    try {
        const { email } = req.query;

        const result = await bookings
            .find({ "booker.email": email })
            .sort({ createdAt: -1 })
            .toArray();

        res.send(result);

    } catch (error) {
        console.error("Fetch Bookings Error:", error);

        res.send({ message: "Failed to fetch bookings." });
    }
});

// Get user listed studios
app.get("/studios/my-studios", verifyToken, async (req, res) => {
    try {
        const { email } = req.query;

        console.log("Logged-in user email:", email);


        if (!email) {
            return res.status(400).send({
                message: "User email is required."
            });
        }

        const result = await studios
            .find({ "owner.email": email })
            .sort({ _id: -1 })
            .toArray();

        res.status(200).send(result);

    } catch (error) {
        console.error("Fetch My Studios Error:", error);

        res.status(500).send({
            message: "Failed to fetch your studio listings."
        });
    }
});

// Get a studio by ID \\
app.get("/studios/:id", verifyToken, async (req, res) => {
    const { id } = req.params;
    const result = await studios.findOne({ _id: new ObjectId(id) })
    res.json(result);
})

// Update a studio \\
app.patch("/studios/:id", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { email } = req.body;

        if (!ObjectId.isValid(id)) {
            return res.status(400).send({
                message: "Invalid studio ID."
            });
        }

        const updatedData = {
            title: req.body.title,
            category: req.body.category,
            hourlyRate: req.body.hourlyRate,
            securityDeposit: req.body.securityDeposit,
            maxCapacity: req.body.maxCapacity,
            location: req.body.location,
            address: req.body.address,
            imageUrl: req.body.imageUrl,
            amenities: req.body.amenities,
            overview: req.body.overview
        };

        const result = await studios.updateOne(
            {
                _id: new ObjectId(id),
                "owner.email": email
            },
            {
                $set: updatedData
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).send({
                message: "Studio not found or you are not the owner."
            });
        }

        res.send(result);

    } catch (error) {
        console.error("Update Studio Error:", error);

        res.status(500).send({
            message: "Failed to update studio."
        });
    }
});

// Delete A Studio
app.delete("/studios/:id", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { email } = req.body;

        const result = await studios.deleteOne({
            _id: new ObjectId(id),
            "owner.email": email,
        });

        if (result.deletedCount === 0) {
            return res.status(404).send({
                message: "Unable to delete the Studio.",
            });
        }

        res.send(result);

    } catch (error) {
        console.error("Delete Studio Error:", error);

        res.status(500).send({
            message: "Failed to delete studio.",
        });
    }
});

// Book A Studio \\
app.post("/bookings", verifyToken, async (req, res) => {
    try {
        const { newBookingStudio } = req.body;

        const { studioId, booker } = newBookingStudio;

        // Check whether this user has already booked this studio
        const existingBooking = await bookings.findOne({
            studioId: new ObjectId(studioId),
            "booker.email": booker?.email
        });

        if (existingBooking) {
            return res.status(409).send({
                message: "You have already booked this studio!"
            });
        }

        const newBooking = {
            ...newBookingStudio,
            studioId: new ObjectId(studioId),
            status: "Pending",
        };

        const result = await bookings.insertOne(newBooking);

        res.status(201).send({
            success: true,
            message: "Studio booked successfully!",
            insertedId: result.insertedId
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).send({
                message: "You have already booked this studio!"
            });
        }

        console.error("Booking Error:", error);

        res.status(500).send({
            message: "Failed to create booking."
        });
    }
});

// Cancel a Booking \\
app.patch("/bookings/:id/cancel", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { email } = req.body;

        const result = await bookings.updateOne(
            {
                _id: new ObjectId(id),
                "booker.email": email,
                status: "Pending"
            },
            {
                $set: {
                    status: "Cancelled",
                    cancelledAt: new Date()
                }
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).send({
                message: "Booking not found or cannot be cancelled."
            });
        }

        res.status(200).send({
            success: true,
            message: "Booking cancelled successfully."
        });

    } catch (error) {
        console.error("Cancel Booking Error:", error);

        res.status(500).send({
            message: "Failed to cancel booking."
        });
    }
});


export default app;
