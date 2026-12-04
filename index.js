import express from "express"
import cors from "cors"
import "dotenv/config"
import { MongoClient, ObjectId} from "mongodb"

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware \\
app.use(cors());
app.use(express.json());

// MongoDB Connection \\
const client = new MongoClient(process.env.MongoDB_URI);

export async function connectToMongoDB(){
    try{
        await client.connect();
        return client; 
        console.log("Connected to MongoDB");
    } catch (error) {
        console.error("Error connecting to MongoDB:", error);
    }
}

const connectedClient = await connectToMongoDB();
const db = connectedClient.db("StudioSpace");
const studios = db.collection("studios");

app.get("/", (req, res)=>{
    res.send("Hello World")
})
// Get all studios \\
app.get("/studios", async (req, res)=>{
    const cursor = await studios.find({});
    const results = await cursor.toArray();
    res.json(results);
})
// POST a new studio \\
app.post("/studios", async (req, res)=>{
    const newStudio = req.body;
    const result = await studios.insertOne(newStudio);
    res.send(result);
})
// Get a studio by ID \\
app.get("/studios/:id", async(req, res)=>{
    const {id} = req.params;
    const result = await studios.findOne({_id: new ObjectId(id)})
    res.json(result);
})

// App listen \\
app.listen(PORT, ()=>{
    console.log(`Server is running on port ${PORT}`)
})